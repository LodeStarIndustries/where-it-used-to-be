import { connection } from "next/server";
import { pingDevDatabase, pingOwnDatabase } from "@/lib/keep-awake";

// Called by the schedule in vercel.json. Supabase pauses free projects after a
// week with little activity; a few queries a day keep both databases awake.
// Public, like /api/health: it runs two tiny reads and returns no data.
export async function GET() {
  await connection(); // always run at request time
  const [database, devDatabase] = await Promise.all([pingOwnDatabase(), pingDevDatabase()]);
  const ok = database === "ok" && devDatabase !== "error";
  return Response.json({ ok, database, devDatabase }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
