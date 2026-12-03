import { NextResponse } from "next/server";
import { getRepo } from "@/lib/db.ts";
import { checkRoutine } from "@/lib/routine.ts";
import { getUserId } from "@/lib/session.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Profile, routine (with alerts) and recent history for the side panel. */
export async function GET() {
  const userId = await getUserId();
  const repo = getRepo();
  const [profile, routine, history] = await Promise.all([
    repo.getProfile(userId),
    repo.listRoutine(userId),
    repo.listHistory(userId, 10),
  ]);
  return NextResponse.json({ profile, routine, history, alerts: checkRoutine(routine) });
}

/** Remove a routine step from the UI. */
export async function DELETE(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("step"));
  if (!Number.isInteger(id)) return NextResponse.json({ error: "step manquant" }, { status: 400 });
  const ok = await getRepo().removeRoutineStep(await getUserId(), id);
  return NextResponse.json({ ok });
}
