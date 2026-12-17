import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { applyWorkoutLiveAction } from '@/lib/workoutLiveActivity';
import { useActiveWorkoutStore } from '@/stores/activeWorkoutStore';

let lastApplyKey = '';
let lastApplyAt = 0;

export default function WorkoutActionScreen() {
  const params = useLocalSearchParams<{ action?: string | string[] }>();
  const raw = params.action;
  const action = Array.isArray(raw) ? raw[0] : raw;
  const scheduled = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      if (action) {
        const now = Date.now();
        if (lastApplyKey !== action || now - lastApplyAt > 800) {
          lastApplyKey = action;
          lastApplyAt = now;
          applyWorkoutLiveAction(action);
        }
      }
      if (scheduled.current) return;
      scheduled.current = true;
      if (router.canGoBack()) router.back();
      else router.replace('/workout-session');
    };

    if (useActiveWorkoutStore.persist.hasHydrated()) {
      run();
      return () => {
        cancelled = true;
      };
    }

    const unsub = useActiveWorkoutStore.persist.onFinishHydration(() => run());
    return () => {
      cancelled = true;
      unsub();
    };
  }, [action]);

  return <View style={{ flex: 1, backgroundColor: '#000' }} />;
}
