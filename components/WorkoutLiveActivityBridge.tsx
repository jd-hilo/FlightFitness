import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { pushWorkoutLiveActivity } from '@/lib/workoutLiveActivity';
import { useActiveWorkoutStore } from '@/stores/activeWorkoutStore';
import { useWorkoutLiveStore } from '@/stores/workoutLiveStore';

export function WorkoutLiveActivityBridge() {
  const session = useActiveWorkoutStore((s) => s.session);
  const currentLabel = useWorkoutLiveStore((s) => s.currentLabel);
  const restEndsAtMs = useWorkoutLiveStore((s) => s.restEndsAtMs);
  const restNextLabel = useWorkoutLiveStore((s) => s.restNextLabel);
  const [hydrated, setHydrated] = useState(() =>
    useActiveWorkoutStore.persist.hasHydrated()
  );

  useEffect(() => {
    if (useActiveWorkoutStore.persist.hasHydrated()) setHydrated(true);
    return useActiveWorkoutStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    pushWorkoutLiveActivity();
  }, [hydrated, session, currentLabel, restEndsAtMs, restNextLabel]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && useActiveWorkoutStore.persist.hasHydrated()) {
        pushWorkoutLiveActivity();
      }
    });
    return () => sub.remove();
  }, []);

  return null;
}
