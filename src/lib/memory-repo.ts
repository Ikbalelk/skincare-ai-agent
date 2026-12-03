/** In-memory repository: used by tests, and in local dev when DATABASE_URL is not set. */
import { emptyProfile } from "./types.ts";
import type { HistoryEntry, Profile, Repo, RoutineStep } from "./types.ts";

export function createMemoryRepo(): Repo {
  const profiles = new Map<string, Profile>();
  const routines = new Map<string, RoutineStep[]>();
  const history = new Map<string, HistoryEntry[]>();
  let seq = 1;

  return {
    async getProfile(userId) {
      return profiles.get(userId) ?? emptyProfile(userId);
    },
    async updateProfile(userId, patch) {
      const next: Profile = { ...(profiles.get(userId) ?? emptyProfile(userId)), ...patch, userId, updatedAt: new Date().toISOString() };
      profiles.set(userId, next);
      return next;
    },
    async listRoutine(userId) {
      return [...(routines.get(userId) ?? [])].sort((a, b) => a.period.localeCompare(b.period) || a.position - b.position);
    },
    async addRoutineStep(userId, step) {
      const list = routines.get(userId) ?? [];
      const samePeriod = list.filter((s) => s.period === step.period);
      const created: RoutineStep = {
        ...step, id: seq++,
        position: step.position ?? (samePeriod.length ? Math.max(...samePeriod.map((s) => s.position)) + 1 : 1),
      };
      routines.set(userId, [...list, created]);
      return created;
    },
    async removeRoutineStep(userId, id) {
      const list = routines.get(userId) ?? [];
      const next = list.filter((s) => s.id !== id);
      routines.set(userId, next);
      return next.length !== list.length;
    },
    async addHistory(userId, entry) {
      const created: HistoryEntry = { ...entry, id: seq++, createdAt: new Date().toISOString() };
      history.set(userId, [created, ...(history.get(userId) ?? [])]);
      return created;
    },
    async listHistory(userId, limit = 20) {
      return (history.get(userId) ?? []).slice(0, limit);
    },
  };
}
