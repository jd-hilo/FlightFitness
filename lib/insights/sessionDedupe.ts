export type DedupableSession = {
  id: string;
  title: string;
  sourceWorkoutId: string;
  dateKey: string;
  finishedAt: string;
  durationSec: number;
  volumeLb?: number;
  updatedAt?: string;
};

const DUPLICATE_SESSION_WINDOW_MS = 90_000;

function sessionRecencyMs(session: DedupableSession): number {
  const stamp = session.updatedAt || session.finishedAt;
  const ms = new Date(stamp).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/** Collapse near-duplicate logs of the same workout, keeping the latest edit. */
export function dedupeNearDuplicateSessions<T extends DedupableSession>(
  sessions: T[]
): T[] {
  const sorted = [...sessions].sort(
    (a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime()
  );
  const out: T[] = [];
  for (const session of sorted) {
    const matchIdx = out.findIndex((existing) => {
      if (existing.sourceWorkoutId !== session.sourceWorkoutId) return false;
      return (
        Math.abs(
          new Date(existing.finishedAt).getTime() -
            new Date(session.finishedAt).getTime()
        ) < DUPLICATE_SESSION_WINDOW_MS
      );
    });
    if (matchIdx < 0) {
      out.push(session);
      continue;
    }
    const existing = out[matchIdx]!;
    const sessionRecency = sessionRecencyMs(session);
    const existingRecency = sessionRecencyMs(existing);
    const preferSession =
      sessionRecency > existingRecency ||
      (sessionRecency === existingRecency &&
        ((session.durationSec > 0 && existing.durationSec <= 0) ||
          (session.durationSec === existing.durationSec &&
            !!session.title &&
            !existing.title)));
    const preferred = preferSession ? session : existing;
    const other = preferSession ? existing : session;
    out[matchIdx] = {
      ...preferred,
      title: preferred.title || other.title,
      durationSec:
        preferred.durationSec > 0 ? preferred.durationSec : other.durationSec,
      volumeLb:
        (preferred.volumeLb ?? 0) > 0 ? preferred.volumeLb : other.volumeLb,
      updatedAt: preferred.updatedAt ?? other.updatedAt,
    } as T;
  }
  return out;
}

export { DUPLICATE_SESSION_WINDOW_MS };
