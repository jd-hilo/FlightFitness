import { create } from 'zustand';

type WorkoutLiveContext = {
  currentLabel: string | null;
  restEndsAtMs: number | null;
  restNextLabel: string | null;
  skipRestToken: number;
  setContext: (ctx: {
    currentLabel: string | null;
    restEndsAtMs: number | null;
    restNextLabel: string | null;
  }) => void;
  clearRest: () => void;
  reset: () => void;
  requestSkipRest: () => void;
};

export const useWorkoutLiveStore = create<WorkoutLiveContext>((set) => ({
  currentLabel: null,
  restEndsAtMs: null,
  restNextLabel: null,
  skipRestToken: 0,

  setContext: (ctx) =>
    set((state) => {
      if (
        state.currentLabel === ctx.currentLabel &&
        state.restEndsAtMs === ctx.restEndsAtMs &&
        state.restNextLabel === ctx.restNextLabel
      ) {
        return state;
      }
      return ctx;
    }),

  clearRest: () =>
    set((state) => {
      if (state.restEndsAtMs == null && state.restNextLabel == null) return state;
      return { restEndsAtMs: null, restNextLabel: null };
    }),

  reset: () =>
    set((state) => {
      if (
        state.currentLabel == null &&
        state.restEndsAtMs == null &&
        state.restNextLabel == null &&
        state.skipRestToken === 0
      ) {
        return state;
      }
      return {
        currentLabel: null,
        restEndsAtMs: null,
        restNextLabel: null,
        skipRestToken: 0,
      };
    }),

  requestSkipRest: () =>
    set((state) => ({
      skipRestToken: state.skipRestToken + 1,
      restEndsAtMs: null,
      restNextLabel: null,
    })),
}));
