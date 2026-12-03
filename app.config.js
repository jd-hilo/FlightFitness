/**
 * Dynamic Expo config. Everything static lives in app.json; this file layers on the
 * Meta (Facebook) SDK + App Tracking Transparency config from build-time env vars.
 *
 * Set these in `.env` locally and as EAS environment variables for cloud builds
 * (see .env.example). They are baked into Info.plist at prebuild / EAS build time.
 *
 *   META_FACEBOOK_APP_ID        -> Info.plist FacebookAppID + fb<APPID> URL scheme
 *   META_FACEBOOK_CLIENT_TOKEN  -> Info.plist FacebookClientToken
 *   META_FACEBOOK_DISPLAY_NAME  -> Info.plist FacebookDisplayName (defaults to app name)
 *
 * If APP_ID or CLIENT_TOKEN is missing the Meta SDK stays fully dormant: no Meta
 * plugins are applied, the SDK is told not to auto-initialise, and the JS layer
 * (lib/metaAds.ts) no-ops. Builds therefore keep working before the IDs exist.
 */
const ATT_USAGE_DESCRIPTION =
  'Allow tracking so we can measure which ads brought you to the app and show you more relevant ads. You can change this anytime in Settings.';

module.exports = ({ config }) => {
  const appId = (process.env.META_FACEBOOK_APP_ID ?? '').trim();
  const clientToken = (process.env.META_FACEBOOK_CLIENT_TOKEN ?? '').trim();
  const displayName =
    (process.env.META_FACEBOOK_DISPLAY_NAME ?? '').trim() || config.name;
  const isPlaceholder = (v) => !v || v.startsWith('REPLACE_WITH');
  const metaEnabled =
    /^\d{10,20}$/.test(appId) && !isPlaceholder(clientToken);

  if (!metaEnabled && (!isPlaceholder(appId) || !isPlaceholder(clientToken))) {
    console.warn(
      '[meta] META_FACEBOOK_APP_ID (numeric) and META_FACEBOOK_CLIENT_TOKEN must both be set; Meta SDK disabled for this build.'
    );
  }

  const ios = {
    ...config.ios,
    infoPlist: {
      ...config.ios?.infoPlist,
      ...(metaEnabled
        ? {}
        : {
            // The native FBSDK AppDelegate hook is always linked; keep it inert without IDs.
            FacebookAutoInitEnabled: false,
            FacebookAutoLogAppEventsEnabled: false,
          }),
    },
  };

  const plugins = [...(config.plugins ?? [])];
  if (metaEnabled) {
    plugins.push(
      [
        'react-native-fbsdk-next',
        {
          appID: appId,
          clientToken,
          displayName,
          scheme: `fb${appId}`,
          // Initialise natively at launch; FacebookAutoLogAppEventsEnabled makes the SDK
          // log fb_mobile_activate_app (app activation) automatically.
          isAutoInitEnabled: true,
          autoLogAppEventsEnabled: true,
          // IDFA is only ever read when the user grants ATT; with ATT denied Meta
          // falls back to SKAdNetwork + Aggregated Event Measurement (AEM).
          advertiserIDCollectionEnabled: true,
          iosUserTrackingPermission: ATT_USAGE_DESCRIPTION,
        },
      ],
      [
        'expo-tracking-transparency',
        { userTrackingPermission: ATT_USAGE_DESCRIPTION },
      ]
    );
  }

  return {
    ...config,
    ios,
    plugins,
    extra: {
      ...config.extra,
      metaAds: { enabled: metaEnabled },
    },
  };
};
