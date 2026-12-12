import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

export type PingResult = "ok" | "error" | "not configured";

/** The database this deployment uses. */
export async function pingOwnDatabase(): Promise<PingResult> {
  const admin = createAdminClient();
  if (!admin) return "not configured";
  const { error } = await admin.from("app_settings").select("environment").single();
  if (error) console.error("keep-awake: own database:", error.message);
  return error ? "error" : "ok";
}

/**
 * The dev database, from production. Uses only its public key, which can call
 * ping() and read nothing, so production never holds a dev secret.
 */
export async function pingDevDatabase(): Promise<PingResult> {
  const url = process.env.KEEP_AWAKE_DEV_URL;
  const key = process.env.KEEP_AWAKE_DEV_PUBLISHABLE_KEY;
  if (!url || !key) return "not configured";
  try {
    const dev = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await dev.rpc("ping");
    if (error) console.error("keep-awake: dev database:", error.message);
    return error ? "error" : "ok";
  } catch (err) {
    console.error("keep-awake: dev database:", err); // e.g. a mistyped URL
    return "error";
  }
}
