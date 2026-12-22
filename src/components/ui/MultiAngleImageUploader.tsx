"use client";

import React, { useRef, useState } from "react";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from "@/lib/validators";
import { MODEL_IMAGE_SLOTS, ModelImageSlotKey } from "@/lib/catalog";
import type { Language } from "@/context/AtelierStoreContext";

export type ModelImagesState = Record<ModelImageSlotKey, string>;

export function uploadFileWithProgress(params: {
  file: File;
  entityType: string;
  entityId?: string;
  onProgress: (pct: number) => void;
}): Promise<{ ok: boolean; url?: string; error?: string }> {
  const { file, entityType, entityId = "UNASSIGNED", onProgress } = params;
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return Promise.resolve({ ok: false, error: "UNSUPPORTED_TYPE" });
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return Promise.resolve({ ok: false, error: "FILE_TOO_LARGE" });
  }

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && json?.ok && json?.data?.url) {
          onProgress(100);
          resolve({ ok: true, url: String(json.data.url) });
        } else {
          resolve({ ok: false, error: json?.error?.code || "UPLOAD_FAILED" });
        }
      } catch {
        resolve({ ok: false, error: "UPLOAD_FAILED" });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: "NETWORK_ERROR" });

    const fd = new FormData();
    fd.append("file", file);
    fd.append("entityType", entityType);
    fd.append("entityId", entityId);
    xhr.send(fd);
  });
}

function ImageSlotCard({
  label,
  value,
  onChange,
  entityType,
  entityId,
  lang,
  isCover,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  entityType: string;
  entityId?: string;
  lang: Language;
  isCover?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg("");
    setProgress(5);
    const res = await uploadFileWithProgress({
      file,
      entityType,
      entityId,
      onProgress: (pct) => setProgress(pct),
    });
    if (res.ok && res.url) {
      onChange(res.url);
    } else {
      const errText =
        res.error === "FILE_TOO_LARGE"
          ? lang === "ar"
            ? "الحد الأقصى 5 ميغابايت"
            : "Max 5 Mo"
          : res.error === "UNSUPPORTED_TYPE"
            ? lang === "ar"
              ? "الصيغ المسموحة: JPG / PNG / WebP"
              : "Formats: JPG / PNG / WebP"
            : lang === "ar"
              ? "فشل رفع الصورة"
              : "Échec du téléversement";
      setErrorMsg(errText);
    }
    setTimeout(() => setProgress(null), 400);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
      className={`rounded-2xl border p-2.5 flex flex-col gap-2 transition-colors ${
        dragging ? "border-[#64283E] bg-[#64283E]/10" : ""
      } ${isCover ? "sm:col-span-2 lg:col-span-1" : ""}`}
      style={{
        borderColor: dragging ? "var(--accent)" : "var(--border)",
        backgroundColor: "var(--surface-muted)",
      }}
    >
      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
        <span className="truncate">{label}</span>
        {isCover && (
          <span
            className="px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0"
            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
          >
            {lang === "ar" ? "رئيسية" : "Cover"}
          </span>
        )}
      </div>

      <div
        className="relative aspect-[4/3] rounded-xl overflow-hidden border border-dashed flex items-center justify-center"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
      >
        {value ? (
          <img src={value} alt={label} className="w-full h-full object-cover" />
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2 text-center hover:opacity-80 transition-opacity"
            style={{ color: "var(--text-muted)" }}
          >
            <LucideIcon name="ImagePlus" size={20} />
            <span className="text-[10px] leading-tight">
              {lang === "ar" ? "اسحب الصورة أو اضغط للاختيار" : "Glisser ou cliquer"}
            </span>
          </button>
        )}

        {progress !== null && (
          <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-1.5 px-3">
            <span className="text-[11px] font-mono text-white tabular-nums">{progress}%</span>
            <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full bg-[#64283E] origin-left transition-transform duration-150"
                style={{ transform: `scaleX(${Math.max(0.05, progress / 100)})` }}
              />
            </div>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex-1 min-h-[30px] px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors hover:opacity-80"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
        >
          <LucideIcon name="Upload" size={12} />
          <span>{value ? (lang === "ar" ? "استبدال" : "Remplacer") : lang === "ar" ? "رفع" : "Charger"}</span>
        </button>
        {value && (
          <button
            type="button"
            aria-label={lang === "ar" ? "حذف الصورة" : "Supprimer l'image"}
            onClick={() => onChange("")}
            className="min-w-[30px] min-h-[30px] rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 flex items-center justify-center hover:bg-red-500/10"
          >
            <LucideIcon name="Trash2" size={12} />
          </button>
        )}
      </div>

      {errorMsg && <p className="text-[10px] text-red-600 dark:text-red-400">{errorMsg}</p>}
    </div>
  );
}

export function MultiAngleImageUploader({
  images,
  onChange,
  entityId,
  lang,
}: {
  images: ModelImagesState;
  onChange: (next: ModelImagesState) => void;
  entityId?: string;
  lang: Language;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold">
          {lang === "ar"
            ? "معرض الصور من 5 زوايا (JPG / PNG / WebP — حد أقصى 5 MB)"
            : "Galerie multi-angles (5 vues — JPG/PNG/WebP, max 5 Mo)"}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {MODEL_IMAGE_SLOTS.map((slot, idx) => (
          <ImageSlotCard
            key={slot.key}
            label={lang === "ar" ? slot.ar : slot.fr}
            value={images[slot.key] || ""}
            entityType="MODEL"
            entityId={entityId}
            lang={lang}
            isCover={idx === 0}
            onChange={(url) => onChange({ ...images, [slot.key]: url })}
          />
        ))}
      </div>
    </div>
  );
}

export function SingleLogoUploader({
  value,
  onChange,
  lang,
}: {
  value: string;
  onChange: (url: string) => void;
  lang: Language;
}) {
  return (
    <div className="max-w-[220px]">
      <ImageSlotCard
        label={lang === "ar" ? "شعار الدار الرسمي" : "Logo officiel"}
        value={value}
        entityType="SETTINGS"
        entityId="workshop-logo"
        lang={lang}
        onChange={onChange}
      />
    </div>
  );
}
