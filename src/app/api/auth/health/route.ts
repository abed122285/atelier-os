import { NextResponse } from "next/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Boolean-only authentication & database readiness probe.
 * Never returns secrets, URLs, project refs, stack traces, or raw error messages.
 */
export async function GET() {
  const supabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim());
  const supabaseAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
  const serviceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  const envReady = supabaseUrl && supabaseAnonKey && serviceRoleKey;

  let dbReachable = false;
  let profilesReadable = false;

  if (envReady) {
    try {
      const admin = createSupabaseServiceRoleClient();
      const { error } = await admin.from("profiles").select("id").limit(1);
      dbReachable = !error;
      profilesReadable = !error;
    } catch {
      dbReachable = false;
      profilesReadable = false;
    }
  }

  const ok = envReady && dbReachable && profilesReadable;

  return NextResponse.json(
    {
      ok,
      envReady,
      dbReachable,
      checks: {
        supabaseUrl,
        supabaseAnonKey,
        serviceRoleKey,
        profilesReadable,
      },
    },
    { status: ok ? 200 : 503 }
  );
}
