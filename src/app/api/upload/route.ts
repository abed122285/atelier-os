import { NextRequest, NextResponse } from "next/server";
import { saveUploadedImage, storageProvider, verifyImageMagicBytes } from "@/lib/storage";
import { requireAuthenticatedUser } from "@/lib/auth";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { evaluateUserPermission, PermissionCode } from "@/lib/rbac";
import { enforceRateLimit } from "@/lib/rateLimit";
import { MAX_IMAGE_SIZE_BYTES } from "@/lib/validators";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_UPLOAD_BYTES = MAX_IMAGE_SIZE_BYTES; // 5 MB

const ENTITY_UPLOAD_PERMISSION: Record<string, PermissionCode> = {
  MATERIAL: "inventory.adjust",
  PURCHASE: "purchases.create",
  MODEL: "models.create",
  PRODUCTION_ORDER: "production.update",
  FINISHED_PRODUCT: "production.update",
  SALE: "sales.create",
  INVOICE: "invoices.create",
  EXPENSE: "finance.create_expense",
  SETTINGS: "settings.manage",
};

export const dynamic = "force-dynamic";

function sanitizeEntityName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
}

export async function POST(req: NextRequest) {
  const rateLimitResponse = enforceRateLimit(req, {
    namespace: "api:upload:post",
    maxRequests: 20,
    windowMs: 10 * 60 * 1000,
  });
  if (rateLimitResponse) return rateLimitResponse;

  try {
    // 1. Authenticate BEFORE parsing multipart formData to prevent pre-auth resource exhaustion
    const baseAuth = await requireAuthenticatedUser(req);
    if (!baseAuth.ok) {
      return baseAuth.response;
    }
    const user = baseAuth.user;

    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > MAX_UPLOAD_BYTES + 64 * 1024) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "PAYLOAD_TOO_LARGE", message: "File exceeds 5MB maximum limit" },
        },
        { status: 413 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const rawEntityType = sanitizeEntityName((formData.get("entityType") as string) || "").toUpperCase();
    const entityId = sanitizeEntityName((formData.get("entityId") as string) || "UNASSIGNED") || "UNASSIGNED";

    // Reject unknown entityType strictly instead of silently defaulting to inventory.adjust
    const requiredPerm = ENTITY_UPLOAD_PERMISSION[rawEntityType];
    if (!requiredPerm) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_ENTITY_TYPE", message: "Unsupported upload entity type" } },
        { status: 400 }
      );
    }

    // 2. Enforce entity-specific permission using server-derived session user
    if (!evaluateUserPermission(user, requiredPerm)) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "RBAC_FORBIDDEN", message: `Permission denied: requires '${requiredPerm}'` },
        },
        { status: 403 }
      );
    }

    if (!file) {
      return NextResponse.json(
        { ok: false, error: { code: "MISSING_FILE", message: "No image file provided" } },
        { status: 400 }
      );
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNSUPPORTED_MEDIA_TYPE",
            message: "Unsupported image type. Allowed: PNG, JPG, WEBP.",
          },
        },
        { status: 415 }
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "PAYLOAD_TOO_LARGE", message: "File exceeds 5MB maximum limit" },
        },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);
    if (!verifyImageMagicBytes(uint8, file.type)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_MAGIC_BYTES",
            message: "File binary header does not match declared image MIME type.",
          },
        },
        { status: 422 }
      );
    }

    const saved = await saveUploadedImage(file, `${user.organizationId}/${rawEntityType.toLowerCase()}`);

    // 3. Persist attachment record via Supabase client matching src/types/supabase.ts schema
    const admin = createSupabaseServiceRoleClient();
    const { data: inserted, error: insertErr } = await admin
      .from("attachments")
      .insert({
        organization_id: user.organizationId,
        entity_type: rawEntityType,
        entity_id: entityId,
        file_name: saved.fileName,
        file_url: saved.url,
        mime_type: saved.mimeType,
        file_size: saved.sizeBytes,
        storage_bucket: saved.storageBucket,
        storage_path: saved.storagePath,
        uploaded_by: user.id,
      })
      .select("*")
      .single();

    if (insertErr || !inserted) {
      await storageProvider.deleteImage(saved.storagePath);
      return NextResponse.json(
        { ok: false, error: { code: "DB_ERROR", message: "Failed to record uploaded attachment" } },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      organization_id: user.organizationId,
      actor_user_id: user.id,
      actor_username: user.username,
      actor_role: user.roleCode,
      event_category: "MEDIA",
      action_code: "UPLOAD_ATTACHMENT",
      entity_type: rawEntityType,
      entity_id: entityId,
      summary_ar: `رفع صورة مرفقة (${saved.fileName})`,
      summary_fr: `Image téléversée (${saved.fileName})`,
    });

    return NextResponse.json(
      {
        ok: true,
        data: {
          ...inserted,
          url: inserted.file_url,
          sizeBytes: inserted.file_size,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "UPLOAD_FAILED", message: "Image upload could not be processed" } },
      { status: 500 }
    );
  }
}
