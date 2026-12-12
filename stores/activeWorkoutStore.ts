import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { track } from '@/lib/analytics';
import { ensureExerciseSetRows, newId, syncExerciseAggregateFromSetRows } from '@/lib/exerciseNormalize';
import { parseTargetReps } from '@/lib/repUtils';
import type { Exercise, ExerciseSetRow } from '@/types/plan';
import type { SavedWorkout } from '@/stores/workoutLibraryStore';

export type ActiveWorkoutSession = {
  sessionId: string;
  sourceWorkoutId: string;
  title: string;
  exercises: Exercise[];
  startedAt: string;
  pausedAt: string | null;
  accumulatedPauseMs: number;
  finishedAt: string | null;
};

type ActiveWorkoutState = {
  session: ActiveWorkoutSession | null;
  startSession: (workout: SavedWorkout) => void;
  finishSession: () => void;
  cancelSession: () => void;
  pauseSession: (at?: string) => void;
  resumeSession: (at?: string) => void;
  toggleSetComplete: (exerciseIndex: number, setRowIndex: number) => void;
  completeSetRow: (exerciseIndex: number, setRowIndex: number) => void;
  updateSetRow: (
    exerciseIndex: number,
    setRowIndex: number,
    patch: Partial<ExerciseSetRow>
  ) => void;
  addExercise: (exercise: Exercise) => void;
  updateExercise: (exerciseIndex: number, patch: Partial<Exercise>) => void;
  getElapsedSeconds: () => number;
};

export function cloneExerciseForSession(exercise: Exercise): Exercise {
  const base = ensureExerciseSetRows(exercise);
  return {
    ...base,
    id: newId('ex'),
    setRows: base.setRows?.map((row) => ({
      ...row,
      id: newId('set'),
      completed: false,
      actualReps: row.actualReps ?? String(parseTargetReps(row.targetReps)),
    })),
  };
}

function cloneExercisesForSession(exercises: Exercise[]): Exercise[] {
  return exercises.map(cloneExerciseForSession);
}

export const useActiveWorkoutStore = create<ActiveWorkoutState>()(
  persist(
    (set, get) => ({
      session: null,

      startSession: (workout) => {
        const exercises = cloneExercisesForSession(workout.exercises);
        const totalSets = exercises.reduce(
          (acc, ex) => acc + (ensureExerciseSetRows(ex).setRows?.length ?? 0),
          0
        );
        track('workout started', {
          source_workout_id: workout.id,
          title: workout.title,
          exercise_count: workout.exercises.length,
          total_sets: totalSets,
        });
        set({
          session: {
            sessionId: newId('session'),
            sourceWorkoutId: workout.id,
            title: workout.title,
            exercises,
            startedAt: new Date().toISOString(),
            pausedAt: null,
            accumulatedPauseMs: 0,
            finishedAt: null,
          },
        });
      },

      finishSession: () => {
        const s = get().session;
        if (!s) return;
        set({ session: { ...s, finishedAt: new Date().toISOString() } });
        set({ session: null });
      },

      cancelSession: () => set({ session: null }),

      pauseSession: (at) => {
        const s = get().session;
        if (!s || s.pausedAt || s.finishedAt) return;
        const start = new Date(s.startedAt).getTime();
        let when = at ? new Date(at).getTime() : Date.now();
        if (!Number.isFinite(when) || when < start || when > Date.now() + 5000) {
          when = Date.now();
        }
        set({ session: { ...s, pausedAt: new Date(when).toISOString() } });
      },

      resumeSession: (at) => {
        const s = get().session;
        if (!s?.pausedAt) return;
        const pausedAt = new Date(s.pausedAt).getTime();
        let end = at ? new Date(at).getTime() : Date.now();
        if (!Number.isFinite(end) || end < pausedAt || end > Date.now() + 5000) {
          end = Date.now();
        }
        set({
          session: {
            ...s,
            pausedAt: null,
            accumulatedPauseMs: s.accumulatedPauseMs + Math.max(0, end - pausedAt),
          },
        });
      },

      toggleSetComplete: (exerciseIndex, setRowIndex) => {
        set((state) => {
          const s = state.session;
          if (!s) return state;
          const exercises = s.exercises.map((ex, ei) => {
            if (ei !== exerciseIndex) return ex;
            const normalized = ensureExerciseSetRows(ex);
            const rows = (normalized.setRows ?? []).map((row, ri) =>
              ri === setRowIndex ? { ...row, completed: !row.completed } : row
            );
            return syncExerciseAggregateFromSetRows({ ...normalized, setRows: rows });
          });
          return { session: { ...s, exercises } };
        });
      },

      completeSetRow: (exerciseIndex, setRowIndex) => {
        set((state) => {
          const s = state.session;
          if (!s) return state;
          const exercises = s.exercises.map((ex, ei) => {
            if (ei !== exerciseIndex) return ex;
            const normalized = ensureExerciseSetRows(ex);
            const rows = (normalized.setRows ?? []).map((row, ri) => {
              if (ri !== setRowIndex) return row;
              const actualReps =
                row.actualReps?.trim() || String(parseTargetReps(row.targetReps));
              return { ...row, completed: true, actualReps };
            });
            return syncExerciseAggregateFromSetRows({ ...normalized, setRows: rows });
          });
          return { session: { ...s, exercises } };
        });
      },

      updateSetRow: (exerciseIndex, setRowIndex, patch) => {
        set((state) => {
          const s = state.session;
          if (!s) return state;
          const exercises = s.exercises.map((ex, ei) => {
            if (ei !== exerciseIndex) return ex;
            const normalized = ensureExerciseSetRows(ex);
            const rows = (normalized.setRows ?? []).map((row, ri) =>
              ri === setRowIndex ? { ...row, ...patch } : row
            );
            return syncExerciseAggregateFromSetRows({ ...normalized, setRows: rows });
          });
          return { session: { ...s, exercises } };
        });
      },

      addExercise: (exercise) => {
        set((state) => {
          const s = state.session;
          if (!s) return state;
          return {
            session: {
              ...s,
              exercises: [...s.exercises, cloneExerciseForSession(exercise)],
            },
          };
        });
      },

      updateExercise: (exerciseIndex, patch) => {
        set((state) => {
          const s = state.session;
          if (!s) return state;
          const exercises = s.exercises.map((ex, ei) => {
            if (ei !== exerciseIndex) return ex;
            const normalized = ensureExerciseSetRows(ex);
            const next: Exercise = { ...normalized, ...patch };
            if ('notes' in patch) {
              const trimmed = patch.notes?.trim();
              next.notes = trimmed ? trimmed : undefined;
            }
            return syncExerciseAggregateFromSetRows(next);
          });
          return { session: { ...s, exercises } };
        });
      },

      getElapsedSeconds: () => {
        const s = get().session;
        if (!s) return 0;
        const start = new Date(s.startedAt).getTime();
        const end = s.pausedAt ? new Date(s.pausedAt).getTime() : Date.now();
        const elapsedMs = end - start - s.accumulatedPauseMs;
        return Math.max(0, Math.floor(elapsedMs / 1000));
      },
    }),
    {
      name: 'flight-active-workout',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
