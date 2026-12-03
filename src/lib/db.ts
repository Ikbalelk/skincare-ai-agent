/** PostgreSQL repository (postgres.js). Works with Neon / Vercel Postgres / Supabase. */
import postgres from "postgres";
import { createMemoryRepo } from "./memory-repo.ts";
import { emptyProfile } from "./types.ts";
import type { Active, HistoryEntry, Profile, Repo, RoutineStep } from "./types.ts";

type Row = Record<string, unknown>;

const toProfile = (r: Row): Profile => ({
  userId: r.user_id as string,
  skinType: (r.skin_type as Profile["skinType"]) ?? null,
  hairType: (r.hair_type as Profile["hairType"]) ?? null,
  concerns: (r.concerns as string[]) ?? [],
  allergies: (r.allergies as string[]) ?? [],
  goals: (r.goals as string) ?? null,
  pregnant: Boolean(r.pregnant),
  updatedAt: r.updated_at ? new Date(r.updated_at as string).toISOString() : undefined,
});

const toStep = (r: Row): RoutineStep => ({
  id: r.id as number,
  period: r.period as RoutineStep["period"],
  position: r.position as number,
  product: r.product as string,
  category: r.category as string,
  ingredients: (r.ingredients as string) ?? null,
  actives: (r.actives as Active[]) ?? [],
});

const toHistory = (r: Row): HistoryEntry => ({
  id: r.id as number,
  product: r.product as string,
  verdict: r.verdict as HistoryEntry["verdict"],
  reaction: (r.reaction as string) ?? null,
  notes: (r.notes as string) ?? null,
  createdAt: new Date(r.created_at as string).toISOString(),
});

export function createPostgresRepo(url: string): Repo {
  const sql = postgres(url, { max: 5, idle_timeout: 20, prepare: false });

  async function getProfile(userId: string): Promise<Profile> {
    const rows = await sql`SELECT * FROM profiles WHERE user_id = ${userId}`;
    return rows[0] ? toProfile(rows[0]) : emptyProfile(userId);
  }

  return {
    getProfile,

    async updateProfile(userId, patch) {
      const cur = await getProfile(userId);
      const next = { ...cur, ...patch };
      const rows = await sql`
        INSERT INTO profiles (user_id, skin_type, hair_type, concerns, allergies, goals, pregnant, updated_at)
        VALUES (${userId}, ${next.skinType}, ${next.hairType}, ${sql.array(next.concerns)},
                ${sql.array(next.allergies)}, ${next.goals}, ${next.pregnant}, now())
        ON CONFLICT (user_id) DO UPDATE SET
          skin_type = EXCLUDED.skin_type, hair_type = EXCLUDED.hair_type,
          concerns = EXCLUDED.concerns, allergies = EXCLUDED.allergies,
          goals = EXCLUDED.goals, pregnant = EXCLUDED.pregnant, updated_at = now()
        RETURNING *`;
      return toProfile(rows[0]);
    },

    async listRoutine(userId) {
      const rows = await sql`SELECT * FROM routine_steps WHERE user_id = ${userId} ORDER BY period, position`;
      return rows.map(toStep);
    },

    async addRoutineStep(userId, step) {
      const rows = await sql`
        INSERT INTO routine_steps (user_id, period, position, product, category, ingredients, actives)
        VALUES (
          ${userId}, ${step.period},
          COALESCE(${step.position ?? null}::int,
                   (SELECT COALESCE(MAX(position), 0) + 1 FROM routine_steps WHERE user_id = ${userId} AND period = ${step.period})),
          ${step.product}, ${step.category}, ${step.ingredients}, ${sql.array(step.actives)}
        )
        RETURNING *`;
      return toStep(rows[0]);
    },

    async removeRoutineStep(userId, id) {
      const rows = await sql`DELETE FROM routine_steps WHERE user_id = ${userId} AND id = ${id} RETURNING id`;
      return rows.length > 0;
    },

    async addHistory(userId, entry) {
      const rows = await sql`
        INSERT INTO product_history (user_id, product, verdict, reaction, notes)
        VALUES (${userId}, ${entry.product}, ${entry.verdict}, ${entry.reaction}, ${entry.notes})
        RETURNING *`;
      return toHistory(rows[0]);
    },

    async listHistory(userId, limit = 20) {
      const rows = await sql`
        SELECT * FROM product_history WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT ${limit}`;
      return rows.map(toHistory);
    },
  };
}

// One repository per server instance (reused across requests).
const globalForRepo = globalThis as unknown as { __repo?: Repo };

export function getRepo(): Repo {
  if (!globalForRepo.__repo) {
    const url = process.env.DATABASE_URL;
    if (!url) console.warn("[glow] DATABASE_URL not set: using in-memory storage (data is lost on restart).");
    globalForRepo.__repo = url ? createPostgresRepo(url) : createMemoryRepo();
  }
  return globalForRepo.__repo;
}
