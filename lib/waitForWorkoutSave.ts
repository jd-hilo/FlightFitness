import { router } from 'expo-router';
import { Platform } from 'react-native';

import { trackingRemoteSaveSettled } from '@/lib/api/trackingPersistence';

const MIN_VISIBLE_MS = 900;
const MAX_WAIT_MS = 4500;

/** Leave the editor or session for the Train tab, even if back has nowhere to go. */
export function exitToTrain() {
  if (Platform.OS !== 'web') {
    try {
      if (router.canDismiss()) {
        router.dismissTo('/(tabs)/train');
        return;
      }
    } catch {
      // Web and some embedded hosts do not support canDismiss.
    }
  }
  router.replace('/(tabs)/train');
}

/**
 * Hold the saving modal until the queued remote save settles, and long enough
 * to read. A slow network does not keep the screen up past a few seconds.
 */
export async function waitForWorkoutSave(): Promise<void> {
  const started = Date.now();
  await Promise.race([
    trackingRemoteSaveSettled(),
    new Promise<void>((resolve) => setTimeout(resolve, MAX_WAIT_MS)),
  ]);
  const remaining = MIN_VISIBLE_MS - (Date.now() - started);
  if (remaining > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, remaining));
  }
}
