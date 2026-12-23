import crypto from "crypto";
import { cleanEnvValue } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{22})$/i;
const SIG_BYTE_LENGTH = 16; // 128-bit truncated HMAC-SHA256 -> 22 base64url chars (compact QR v5)

function deriveSigningKey(): Buffer | null {
  const dedicated = cleanEnvValue(process.env.INVOICE_QR_SECRET);
  const serviceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const raw = dedicated || serviceKey;
  if (!raw || raw.length < 16) return null;
  return crypto
    .createHash("sha256")
    .update(`atelier-invoice-qr-v1:${raw}`)
    .digest();
}

function computeSignature(invoiceId: string, key: Buffer): Buffer {
  return crypto
    .createHmac("sha256", key)
    .update(invoiceId.toLowerCase())
    .digest()
    .subarray(0, SIG_BYTE_LENGTH);
}

/**
 * Generates an unguessable, constant-time-verifiable token `<uuid>.<sig>` for
 * a public invoice QR URL. Fails closed (returns null) if no server secret is configured.
 */
export function signInvoiceQrToken(invoiceId: string): string | null {
  if (!invoiceId || !UUID_RE.test(invoiceId)) return null;
  const key = deriveSigningKey();
  if (!key) return null;
  const normalizedId = invoiceId.toLowerCase();
  const sig = computeSignature(normalizedId, key).toString("base64url");
  return `${normalizedId}.${sig}`;
}

/**
 * Builds the relative public verification path `/i/<uuid>.<sig>` so clients
 * prepend `window.location.origin` safely without trusting Host headers.
 */
export function buildInvoiceVerifyPath(invoiceId: string): string | null {
  const token = signInvoiceQrToken(invoiceId);
  return token ? `/i/${token}` : null;
}

/**
 * Validates a `<uuid>.<sig>` token using constant-time HMAC comparison.
 * Returns the lowercase invoice UUID if authentic, or null otherwise (prevents IDOR).
 */
export function verifyInvoiceQrToken(token: string): string | null {
  if (!token) return null;
  const match = TOKEN_RE.exec(token.trim());
  if (!match) return null;
  const key = deriveSigningKey();
  if (!key) return null;

  const invoiceId = match[1].toLowerCase();
  const providedB64 = match[2];
  let providedBytes: Buffer;
  try {
    providedBytes = Buffer.from(providedB64, "base64url");
  } catch {
    return null;
  }
  if (providedBytes.length !== SIG_BYTE_LENGTH) return null;

  const expectedBytes = computeSignature(invoiceId, key);
  if (providedBytes.length !== expectedBytes.length) return null;
  if (!crypto.timingSafeEqual(providedBytes, expectedBytes)) return null;

  return invoiceId;
}
