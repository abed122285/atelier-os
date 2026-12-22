import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/supabase";

/**
 * Trim whitespace/newlines and strip a single matching pair of surrounding quotes
 * caused by copy-pasting secrets into hosting dashboards.
 */
export function cleanEnvValue(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function normalizeSupabaseUrl(raw: string | undefined): string {
  return cleanEnvValue(raw)
    .replace(/\/rest\/v1\/?$/i, "")
    .replace(/\/+$/, "");
}

function getJwtRole(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const parsed = JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as { role?: unknown };
    return typeof parsed.role === "string" ? parsed.role : null;
  } catch {
    return null;
  }
}

export function inspectSupabaseEnv() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rawAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const rawService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const url = normalizeSupabaseUrl(rawUrl);
  const anonKey = cleanEnvValue(rawAnon);
  const serviceKey = cleanEnvValue(rawService);

  let urlFormatValid = false;
  if (url) {
    try {
      const parsed = new URL(url);
      urlFormatValid =
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        Boolean(parsed.hostname) &&
        (parsed.pathname === "" || parsed.pathname === "/");
    } catch {
      urlFormatValid = false;
    }
  }

  let serviceRoleValidType = false;
  let serviceRoleIsPublishableOrAnon = false;
  if (serviceKey) {
    if (serviceKey.startsWith("sb_secret_")) {
      serviceRoleValidType = true;
    } else if (serviceKey.startsWith("sb_publishable_")) {
      serviceRoleIsPublishableOrAnon = true;
    } else {
      const role = getJwtRole(serviceKey);
      if (role === "service_role") {
        serviceRoleValidType = true;
      } else if (role === "anon") {
        serviceRoleIsPublishableOrAnon = true;
      }
    }
  }

  const hadWhitespaceOrQuotes =
    (rawUrl !== undefined && rawUrl !== url) ||
    (rawAnon !== undefined && rawAnon !== anonKey) ||
    (rawService !== undefined && rawService !== serviceKey);

  return {
    supabaseUrl: Boolean(url),
    supabaseAnonKey: Boolean(anonKey),
    serviceRoleKey: Boolean(serviceKey),
    urlFormatValid,
    serviceRoleDistinctFromAnon: Boolean(serviceKey && anonKey && serviceKey !== anonKey),
    serviceRoleValidType,
    serviceRoleIsPublishableOrAnon,
    hadWhitespaceOrQuotes,
  };
}

export function createSupabaseServerClient() {
  const url = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !anonKey) {
    throw new Error("Missing required NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY configuration");
  }
  const cookieStore = cookies();
  return createServerClient<Database>(url, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component context
          }
        },
      },
    }
  );
}

/**
 * Server-only privileged client strictly for username -> internal_auth_email
 * lookup and Owner-initiated employee account creation/deactivation.
 * NEVER import this in client components.
 */
export function createSupabaseServiceRoleClient() {
  const url = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceKey) {
    throw new Error("Missing server-side SUPABASE_SERVICE_ROLE_KEY configuration");
  }
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
