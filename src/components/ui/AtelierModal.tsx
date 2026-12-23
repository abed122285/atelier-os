"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { LucideIcon } from "@/components/icons/LucideIcons";

interface AtelierModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

const openModalStack: symbol[] = [];

export function AtelierModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-3xl",
  children,
}: AtelierModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const token = Symbol("atelier-modal");
    openModalStack.push(token);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openModalStack[openModalStack.length - 1] === token) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      const idx = openModalStack.lastIndexOf(token);
      if (idx !== -1) openModalStack.splice(idx, 1);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-[#1B0F14]/65 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 w-full ${maxWidthClass} max-h-[90dvh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden`}
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-primary)",
            }}
          >
            <div
              className="px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="min-w-0">
                <h2 className="text-base font-bold truncate">{title}</h2>
                {subtitle && (
                  <p className="text-xs mt-0.5 truncate" style={{ color: "var(--text-secondary)" }}>
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="min-w-[36px] min-h-[36px] rounded-xl border flex items-center justify-center transition-colors hover:opacity-80 shrink-0"
                style={{ borderColor: "var(--border)" }}
              >
                <LucideIcon name="X" size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface AtelierDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  isRtl?: boolean;
  children: React.ReactNode;
}

export function AtelierDrawer({
  open,
  onClose,
  title,
  subtitle,
  isRtl = true,
  children,
}: AtelierDrawerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  const offscreenX = isRtl ? "-100%" : "100%";

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-[#1B0F14]/60 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: offscreenX }}
            animate={{ x: 0 }}
            exit={{ x: offscreenX }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-2xl h-[100dvh] flex flex-col border-s shadow-2xl overflow-hidden"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-primary)",
            }}
          >
            <div
              className="px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="min-w-0">
                <h2 className="text-base font-bold truncate">{title}</h2>
                {subtitle && (
                  <p className="text-xs mt-0.5 truncate" style={{ color: "var(--text-secondary)" }}>
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="min-w-[36px] min-h-[36px] rounded-xl border flex items-center justify-center transition-colors hover:opacity-80 shrink-0"
                style={{ borderColor: "var(--border)" }}
              >
                <LucideIcon name="X" size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
