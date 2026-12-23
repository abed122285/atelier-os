"use client";

import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { AtelierModal } from "@/components/ui/AtelierModal";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { extractProductCodeFromScan } from "@/lib/qr";

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function QrScannerModal({
  open,
  onClose,
  onScan,
  isAr,
  titleAr = "مسح رمز QR أو الباركود",
  titleFr = "Scanner QR ou code-barres",
}: {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  isAr: boolean;
  titleAr?: string;
  titleFr?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let rafId = 0;
    let lastScan = 0;

    const stopStream = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      setActive(false);
    };

    const handleDetected = (raw: string) => {
      const code = extractProductCodeFromScan(raw);
      if (!code) return;
      stopStream();
      onScan(code);
      onClose();
    };

    async function startCamera() {
      setCameraError("");
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          isAr
            ? "الكاميرا غير مدعومة في هذا المتصفح. يمكنك إدخال الكود يدوياً أو استخدام قارئ USB."
            : "Caméra non disponible. Saisissez le code manuellement ou utilisez un lecteur USB."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setActive(true);

        const detector =
          typeof window !== "undefined" && window.BarcodeDetector
            ? new window.BarcodeDetector({
                formats: ["qr_code", "ean_13", "code_128", "code_39"],
              })
            : null;

        const tick = async (ts: number) => {
          if (cancelled || !videoRef.current) return;
          if (ts - lastScan >= 140 && videoRef.current.readyState >= 2) {
            lastScan = ts;
            try {
              if (detector) {
                const hits = await detector.detect(videoRef.current);
                if (hits?.[0]?.rawValue) {
                  handleDetected(hits[0].rawValue);
                  return;
                }
              } else if (canvasRef.current) {
                const v = videoRef.current;
                const canvas = canvasRef.current;
                const w = Math.min(640, v.videoWidth || 320);
                const h = Math.round(w * ((v.videoHeight || 240) / (v.videoWidth || 320)));
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d", { willReadFrequently: true });
                if (ctx) {
                  ctx.drawImage(v, 0, 0, w, h);
                  const img = ctx.getImageData(0, 0, w, h);
                  const decoded = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
                  if (decoded?.data) {
                    handleDetected(decoded.data);
                    return;
                  }
                }
              }
            } catch {
              // Skip transient decode errors
            }
          }
          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setCameraError(
            isAr
              ? "تعذر فتح الكاميرا (تحقق من الأذونات). يمكنك لصق الرابط أو إدخال الكود مباشرة أدناه."
              : "Impossible d'ouvrir la caméra. Collez le lien ou saisissez le code ci-dessous."
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, onScan, onClose, isAr]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractProductCodeFromScan(manualCode);
    if (!code) return;
    setManualCode("");
    onScan(code);
    onClose();
  };

  return (
    <AtelierModal
      open={open}
      onClose={onClose}
      title={isAr ? titleAr : titleFr}
      subtitle={isAr ? "كاميرا الهاتف أو قارئ باركود USB" : "Caméra ou lecteur USB"}
      maxWidthClass="max-w-md"
    >
      <div dir={isAr ? "rtl" : "ltr"} className="space-y-4">
        <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#2E141F] border border-[#B18B56]/40 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${active ? "opacity-100" : "opacity-0"}`}
          />
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
          {active && (
            <div
              className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-[#E4D0AE]/85"
              aria-hidden="true"
            />
          )}
          {!active && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#E4D0AE] text-xs">
              <LucideIcon name="ScanLine" size={26} />
              <span>{isAr ? "جاري تشغيل الكاميرا..." : "Activation caméra..."}</span>
            </div>
          )}
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center text-[#F4EEE7] text-xs leading-relaxed">
              <LucideIcon name="AlertTriangle" size={24} className="text-[#E4D0AE]" />
              <span>{cameraError}</span>
            </div>
          )}
        </div>

        <form onSubmit={handleManualSubmit} className="flex gap-2 text-xs">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={isAr ? "أو امسح بقارئ USB / أدخل SKU..." : "Lecteur USB ou SKU..."}
            dir="ltr"
            autoFocus
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-semibold transition-colors"
          >
            {isAr ? "بحث" : "OK"}
          </button>
        </form>
      </div>
    </AtelierModal>
  );
}
