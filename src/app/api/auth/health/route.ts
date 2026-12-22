import { NextResponse } from "next/server";
import { createSupabaseServiceRoleClient, inspectSupabaseEnv } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type HealthReason =
  | "OK"
  | "MISSING_ENV"
  | "INVALID_URL"
  | "SERVICE_KEY_EQUALS_ANON_KEY"
  | "SERVICE_KEY_IS_PUBLISHABLE_OR_ANON"
  | "INVALID_API_KEY"
  | "PERMISSION_DENIED"
  | "TABLE_MISSING"
  | "SCHEMA_ERROR"
  | "NETWORK_OR_PAUSED"
  | "UNKNOWN_DB_ERROR";

function classifyDbError(
  error: { code?: string; message?: string; status?: number } | null,
  status: number | null,
  thrown: unknown
): HealthReason {
  const code = typeof error?.code === "string" ? error.code : "";
  const msg =
    typeof error?.message === "string"
      ? error.message
      : thrown instanceof Error
        ? thrown.message
        : "";

  if (code === "42501" || status === 403 || /permission denied/i.test(msg)) {
    return "PERMISSION_DENIED";
  }
  if (code === "42P01" || code === "PGRST205" || status === 404 || /relation .* does not exist|could not find the table/i.test(msg)) {
    return "TABLE_MISSING";
  }
  if (code === "PGRST301" || status === 401 || /invalid api key|jwt|no api key/i.test(msg)) {
    return "INVALID_API_KEY";
  }
  if (code === "42703" || code === "PGRST204") {
    return "SCHEMA_ERROR";
  }
  if (/invalid url/i.test(msg)) {
    return "INVALID_URL";
  }
  if (/fetch failed|enotfound|econnrefused|etimedout|timeout|network|socket/i.test(msg)) {
    return "NETWORK_OR_PAUSED";
  }
  return "UNKNOWN_DB_ERROR";
}

/**
 * Boolean + safe-enum authentication & database readiness probe.
 * Never returns secrets, URLs, project refs, stack traces, or raw error messages.
 */
export async function GET() {
  const supabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim());
  const supabaseAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
  const serviceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  const envInfo = inspectSupabaseEnv();
  const envReady = supabaseUrl && supabaseAnonKey && serviceRoleKey;

  let dbReachable = false;
  let profilesReadable = false;
  let httpStatus: number | null = null;
  let reason: HealthReason = "MISSING_ENV";

  if (envReady) {
    if (!envInfo.urlFormatValid) {
      reason = "INVALID_URL";
    } else if (!envInfo.serviceRoleDistinctFromAnon) {
      reason = "SERVICE_KEY_EQUALS_ANON_KEY";
    } else if (envInfo.serviceRoleIsPublishableOrAnon) {
      reason = "SERVICE_KEY_IS_PUBLISHABLE_OR_ANON";
    } else {
      try {
        const admin = createSupabaseServiceRoleClient();
        const res = await admin.from("profiles").select("id").limit(1);
        httpStatus = typeof res.status === "number" ? res.status : null;
        if (!res.error) {
          dbReachable = true;
          profilesReadable = true;
          reason = "OK";
        } else {
          reason = classifyDbError(res.error as { code?: string; message?: string; status?: number }, httpStatus, null);
        }
      } catch (err) {
        reason = classifyDbError(null, httpStatus, err);
      }
    }
  }

  const ok = envReady && dbReachable && profilesReadable;

  return NextResponse.json(
    {
      ok,
      envReady,
      dbReachable,
      reason,
      httpStatus,
      checks: {
        supabaseUrl,
        supabaseAnonKey,
        serviceRoleKey,
        profilesReadable,
        urlFormatValid: envInfo.urlFormatValid,
        serviceRoleDistinctFromAnon: envInfo.serviceRoleDistinctFromAnon,
        serviceRoleValidType: envInfo.serviceRoleValidType,
        hadWhitespaceOrQuotes: envInfo.hadWhitespaceOrQuotes,
      },
    },
    { status: ok ? 200 : 503 }
  );
}
