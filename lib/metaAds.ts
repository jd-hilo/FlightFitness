import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
  getTrackingPermissionsAsync,
  PermissionStatus,
  requestTrackingPermissionsAsync,
} from 'expo-tracking-transparency';
import { Platform } from 'react-native';
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';

import { registerSuperProps, track } from '@/lib/analytics';

/**
 * Meta (Facebook) SDK glue: App Tracking Transparency, advertiser-tracking flag,
 * and standard app events (CompletedRegistration / StartTrial / Subscribe / Purchase).
 *
 * The native SDK is only linked with real IDs when META_FACEBOOK_APP_ID and
 * META_FACEBOOK_CLIENT_TOKEN are set at build time (see app.config.js). When they are
 * not, `metaAdsEnabled` is false and every function here is a safe no-op.
 */

type FbSdk = typeof import('react-native-fbsdk-next');

const extra = Constants.expoConfig?.extra as
  | { metaAds?: { enabled?: boolean } }
  | undefined;

export const metaAdsEnabled = Platform.OS === 'ios' && extra?.metaAds?.enabled === true;

/**
 * Turn off in-app purchase events if RevenueCat's server-side Meta integration is
 * enabled for the same events, otherwise Meta would count each conversion twice.
 */
const revenueEventsEnabled =
  (process.env.EXPO_PUBLIC_META_SDK_REVENUE_EVENTS ?? 'true').toLowerCase() !== 'false';

const DEFERRED_LINK_CHECKED_KEY = 'meta_deferred_link_checked_v1';

export type TrackingStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

let sdk: FbSdk | null | undefined;

function getSdk(): FbSdk | null {
  if (!metaAdsEnabled) return null;
  if (sdk !== undefined) return sdk;
  try {
    // Lazy require so builds / dev clients without the native module don't crash on import.
    sdk = require('react-native-fbsdk-next') as FbSdk;
  } catch (error) {
    if (__DEV__) console.warn('[meta] react-native-fbsdk-next unavailable:', error);
    sdk = null;
  }
  return sdk;
}

function toTrackingStatus(status: PermissionStatus): TrackingStatus {
  switch (status) {
    case PermissionStatus.GRANTED:
      return 'granted';
    case PermissionStatus.DENIED:
      return 'denied';
    default:
      return 'undetermined';
  }
}

async function applyTrackingStatus(status: TrackingStatus): Promise<void> {
  registerSuperProps({ att_status: status });
  const fb = getSdk();
  if (!fb) return;
  try {
    // Tells the SDK whether it may use the IDFA. Without consent Meta falls back to
    // SKAdNetwork + Aggregated Event Measurement (AEM), which the SDK handles itself.
    await fb.Settings.setAdvertiserTrackingEnabled(status === 'granted');
    fb.Settings.setAdvertiserIDCollectionEnabled(status === 'granted');
  } catch (error) {
    if (__DEV__) console.warn('[meta] applyTrackingStatus failed:', error);
  }
}

async function readTrackingStatus(): Promise<TrackingStatus> {
  try {
    const res = await getTrackingPermissionsAsync();
    return toTrackingStatus(res.status);
  } catch {
    return 'unavailable';
  }
}

/**
 * Shows the ATT system prompt once (only while status is undetermined) and syncs the
 * result to Meta. Safe to call repeatedly; later calls just re-sync the stored status.
 * Call it at a moment the user has context (we use the onboarding "Continue" tap),
 * and only while the app is active — iOS silently drops the prompt otherwise.
 */
export async function requestMetaTrackingPermission(): Promise<TrackingStatus> {
  if (!metaAdsEnabled) return 'unavailable';
  try {
    const current = await getTrackingPermissionsAsync();
    if (current.status !== PermissionStatus.UNDETERMINED) {
      const status = toTrackingStatus(current.status);
      await applyTrackingStatus(status);
      return status;
    }
    const result = await requestTrackingPermissionsAsync();
    const status = toTrackingStatus(result.status);
    track('att prompt answered', { status });
    await applyTrackingStatus(status);
    return status;
  } catch (error) {
    if (__DEV__) console.warn('[meta] ATT request failed:', error);
    return 'unavailable';
  }
}

function parseQuery(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const queryStart = url.indexOf('?');
  if (queryStart < 0) return out;
  const query = url.slice(queryStart + 1).split('#')[0] ?? '';
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const [rawKey, rawValue = ''] = pair.split('=');
    try {
      out[decodeURIComponent(rawKey)] = decodeURIComponent(rawValue.replace(/\+/g, ' '));
    } catch {
      // Ignore malformed pairs.
    }
  }
  return out;
}

/** First launch only: pick up a Meta deferred deep link (when the ad used one) for PostHog. */
async function captureDeferredLinkOnce(fb: FbSdk): Promise<void> {
  try {
    if (await AsyncStorage.getItem(DEFERRED_LINK_CHECKED_KEY)) return;
    await AsyncStorage.setItem(DEFERRED_LINK_CHECKED_KEY, '1');
    const url = await fb.AppLink.fetchDeferredAppLink();
    if (!url) return;
    const params = parseQuery(url);
    const props: Record<string, string> = {
      install_source: 'meta_deferred_link',
      install_link: url.slice(0, 500),
    };
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      if (params[key]) props[key] = params[key];
    }
    registerSuperProps(props);
    track('meta deferred link received', props);
  } catch (error) {
    if (__DEV__) console.warn('[meta] deferred link fetch failed:', error);
  }
}

/**
 * Call once at app start. The native SDK auto-initialises and auto-logs app activation
 * (FacebookAutoInitEnabled / FacebookAutoLogAppEventsEnabled in Info.plist); this only
 * syncs the current ATT status (never prompts) and captures a deferred link.
 */
export async function initMetaAds(): Promise<void> {
  const fb = getSdk();
  if (!fb) return;
  await applyTrackingStatus(await readTrackingStatus());
  await captureDeferredLinkOnce(fb);
}

function logEvent(
  name: string,
  valueToSum: number | undefined,
  params: Record<string, string | number>
): void {
  const fb = getSdk();
  if (!fb) return;
  try {
    if (valueToSum == null) {
      fb.AppEventsLogger.logEvent(name, params);
    } else {
      fb.AppEventsLogger.logEvent(name, valueToSum, params);
    }
  } catch (error) {
    if (__DEV__) console.warn(`[meta] logEvent ${name} failed:`, error);
  }
}

/** Onboarding finished (any exit). Maps to Meta's standard CompletedRegistration event. */
export function logMetaCompletedRegistration(method = 'onboarding'): void {
  logEvent('fb_mobile_complete_registration', undefined, {
    fb_registration_method: method,
  });
}

export type MetaPurchaseKind = 'trial' | 'subscription' | 'lifetime';

/** Whether this purchase started a free trial, from the RevenueCat result. */
export function detectMetaPurchaseKind(
  customerInfo: CustomerInfo | null | undefined,
  pkg: PurchasesPackage | null | undefined
): MetaPurchaseKind {
  if (pkg?.packageType === 'LIFETIME' || /lifetime/i.test(pkg?.product.identifier ?? '')) {
    return 'lifetime';
  }
  const productId = pkg?.product.identifier;
  const entitlements = Object.values(customerInfo?.entitlements.active ?? {});
  const entitlement = entitlements.find((e) => e.productIdentifier === productId);
  if (entitlement?.periodType === 'TRIAL') return 'trial';
  if (!entitlement && pkg?.product.introPrice?.price === 0) return 'trial';
  return 'subscription';
}

/**
 * StartTrial (free trial), Subscribe (paid recurring) or Purchase (lifetime), with the
 * price + ISO currency from the RevenueCat package. Trial -> paid conversions happen
 * while the app is closed, so those come from RevenueCat's server-side integration.
 */
export function logMetaPurchaseEvent(
  customerInfo: CustomerInfo | null | undefined,
  pkg: PurchasesPackage | null | undefined
): void {
  if (!metaAdsEnabled || !revenueEventsEnabled || !pkg) return;
  const kind = detectMetaPurchaseKind(customerInfo, pkg);
  const value = pkg.product.price;
  const currency = pkg.product.currencyCode ?? 'USD';
  const params: Record<string, string | number> = {
    fb_currency: currency,
    fb_content_type: 'product',
    fb_content_id: pkg.product.identifier,
  };

  if (kind === 'lifetime') {
    const fb = getSdk();
    try {
      fb?.AppEventsLogger.logPurchase(value, currency, params);
    } catch (error) {
      if (__DEV__) console.warn('[meta] logPurchase failed:', error);
    }
    return;
  }
  logEvent(kind === 'trial' ? 'StartTrial' : 'Subscribe', value, params);
}
