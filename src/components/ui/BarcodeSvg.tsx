"use client";

import React, { useMemo } from "react";
import { computeBarcodeBars } from "@/lib/catalog";

export function BarcodeSvg({
  value,
  height = 38,
  className = "",
}: {
  value: string;
  height?: number;
  className?: string;
}) {
  const { bars, viewW } = useMemo(() => {
    const computed = computeBarcodeBars(value);
    const last = computed[computed.length - 1];
    return { bars: computed, viewW: last ? last.x + last.w : 100 };
  }, [value]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${viewW} 32`}
      style={{ height: `${height}px` }}
      className={`w-full max-w-[200px] ${className}`}
      role="img"
      aria-label={`Barcode ${value}`}
      preserveAspectRatio="none"
    >
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y="0" width={b.w} height="32" fill="currentColor" />
      ))}
    </svg>
  );
}
