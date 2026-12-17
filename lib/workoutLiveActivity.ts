import { ensureExerciseSetRows } from '@/lib/exerciseNormalize';
import { findFirstIncompleteSet, supersetLetter, type SetFocus } from '@/lib/superset';
import type { ActiveWorkoutSession } from '@/stores/activeWorkoutStore';
import { useActiveWorkoutStore } from '@/stores/activeWorkoutStore';
import { useWorkoutLiveStore } from '@/stores/workoutLiveStore';
import type { Exercise } from '@/types/plan';
import {
  drainWorkoutCommands,
  endWorkoutActivity,
  syncWorkoutActivity,
} from 'workout-live-activity';
import { Platform } from 'react-native';

export type WorkoutLivePhase = 'active' | 'paused' | 'resting';

export type WorkoutLivePayload = {
  sessionId: string;
  title: string;
  detail: string;
  phase: WorkoutLivePhase;
  completedSets: number;
  totalSets: number;
  elapsedAnchorMs: number;
  pausedElapsedSec: number;
  restEndsAtMs: number;
};

const LIVE_ACTIONS = new Set(['pause', 'resume', 'skip-rest']);

export function currentSetLabel(exercises: Exercise[], focus: SetFocus | null): string {
  const resolved = focus ?? findFirstIncompleteSet(exercises);
  if (!resolved) return 'All sets complete';
  const exercise = exercises[resolved.exerciseIndex];
  if (!exercise) return 'All sets complete';
  const normalized = ensureExerciseSetRows(exercise);
  const letter = supersetLetter(exercises, resolved.exerciseIndex);
  const name = letter ? `${letter}. ${normalized.name}` : normalized.name;
  return `${name} · Set ${resolved.setRowIndex + 1}`;
}

export function buildWorkoutLivePayload(input: {
  session: ActiveWorkoutSession;
  currentLabel?: string | null;
  restEndsAtMs?: number | null;
  restNextLabel?: string | null;
  now?: number;
}): WorkoutLivePayload {
  const now = input.now ?? Date.now();
  const { session } = input;
  const start = new Date(session.startedAt).getTime();
  const pausedAt = session.pausedAt ? new Date(session.pausedAt).getTime() : null;
  const end = pausedAt ?? now;
  const elapsedMs = Math.max(0, end - start - session.accumulatedPauseMs);
  const restEndsAtMs = input.restEndsAtMs;
  const resting = restEndsAtMs != null && restEndsAtMs > 0 && pausedAt == null;
  const phase: WorkoutLivePhase = resting ? 'resting' : pausedAt != null ? 'paused' : 'active';
  const { completedSets, totalSets } = countSets(session.exercises);
  const detail =
    phase === 'resting'
      ? input.restNextLabel?.trim() || 'Rest'
      : input.currentLabel?.trim() || currentSetLabel(session.exercises, null);

  return {
    sessionId: session.sessionId,
    title: clip(session.title.trim() || 'Workout', 48),
    detail: clip(detail, 80),
    phase,
    completedSets,
    totalSets,
    elapsedAnchorMs: start + session.accumulatedPauseMs,
    pausedElapsedSec: Math.floor(elapsedMs / 1000),
    restEndsAtMs: resting ? restEndsAtMs : 0,
  };
}

export function applyWorkoutLiveAction(action: string, at?: string): void {
  if (!LIVE_ACTIONS.has(action)) return;
  if (action === 'pause') {
    useActiveWorkoutStore.getState().pauseSession(at);
    return;
  }
  if (action === 'resume') {
    useActiveWorkoutStore.getState().resumeSession(at);
    return;
  }
  useWorkoutLiveStore.getState().requestSkipRest();
}

let queue: Promise<void> = Promise.resolve();
let lastJson = '';
let started = false;
let warned = false;

export function pushWorkoutLiveActivity(): void {
  if (Platform.OS !== 'ios') return;
  queue = queue
    .then(async () => {
      applyDrainedCommands(drainWorkoutCommands());
      const session = useActiveWorkoutStore.getState().session;
      if (!session) {
        useWorkoutLiveStore.getState().reset();
        lastJson = '';
        if (!started) return;
        started = false;
        await endWorkoutActivity();
        return;
      }

      const live = useWorkoutLiveStore.getState();
      const payload = buildWorkoutLivePayload({
        session,
        currentLabel: live.currentLabel,
        restEndsAtMs: live.restEndsAtMs,
        restNextLabel: live.restNextLabel,
      });
      const json = JSON.stringify(payload);
      if (json === lastJson) return;
      const ok = await syncWorkoutActivity(json);
      if (!ok) {
        if (__DEV__ && !warned) {
          warned = true;
          console.warn(
            '[workout-live] Live Activity did not start. It needs an iOS 16.2+ dev client with Live Activities enabled.'
          );
        }
        return;
      }
      lastJson = json;
      started = true;
    })
    .catch(() => {});
}

function applyDrainedCommands(raw: string): void {
  if (!raw || raw === '[]') return;
  let commands: { action?: string; atMs?: number }[] = [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    commands = parsed as { action?: string; atMs?: number }[];
  } catch {
    return;
  }
  for (const command of commands) {
    if (!command.action) continue;
    const at =
      typeof command.atMs === 'number' && Number.isFinite(command.atMs)
        ? new Date(command.atMs).toISOString()
        : undefined;
    applyWorkoutLiveAction(command.action, at);
  }
}

function countSets(exercises: Exercise[]): { completedSets: number; totalSets: number } {
  return exercises.reduce(
    (acc, exercise) => {
      const rows = ensureExerciseSetRows(exercise).setRows ?? [];
      acc.totalSets += rows.length;
      acc.completedSets += rows.filter((row) => row.completed).length;
      return acc;
    },
    { completedSets: 0, totalSets: 0 }
  );
}

function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}
