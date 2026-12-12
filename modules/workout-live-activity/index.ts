import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

type WorkoutLiveNative = {
  sync: (json: string) => Promise<boolean>;
  end: () => Promise<void>;
  drainCommands: () => string;
};

const native: WorkoutLiveNative | null =
  Platform.OS === 'ios'
    ? requireOptionalNativeModule<WorkoutLiveNative>('WorkoutLiveActivity')
    : null;

export async function syncWorkoutActivity(json: string): Promise<boolean> {
  if (!native) return false;
  try {
    return Boolean(await native.sync(json));
  } catch {
    return false;
  }
}

export async function endWorkoutActivity(): Promise<void> {
  if (!native) return;
  try {
    await native.end();
  } catch {
    // The activity is already gone, or this binary has no Live Activity target.
  }
}

export function drainWorkoutCommands(): string {
  if (!native) return '[]';
  try {
    return native.drainCommands() || '[]';
  } catch {
    return '[]';
  }
}
