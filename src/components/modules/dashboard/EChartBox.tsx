"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ECharts, EChartsCoreOption } from "echarts";

interface EChartBoxProps {
  option: EChartsCoreOption;
  height?: number | string;
  className?: string;
  ariaLabel?: string;
  onChartClick?: (params: any) => void;
}

/**
 * SSR-safe Apache ECharts 5 canvas wrapper.
 * - Code-splits `echarts` dynamically on the client only.
 * - Uses ResizeObserver for responsive 320px–1920px reflows.
 * - Respects `prefers-reduced-motion`.
 * - Disposes cleanly on unmount to prevent memory leaks.
 */
export function EChartBox({
  option,
  height = 260,
  className = "",
  ariaLabel,
  onChartClick,
}: EChartBoxProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const clickHandlerRef = useRef(onChartClick);
  const optionRef = useRef(option);
  const [ready, setReady] = useState(false);

  clickHandlerRef.current = onChartClick;
  optionRef.current = option;

  useEffect(() => {
    let alive = true;
    let observer: ResizeObserver | null = null;
    const node = hostRef.current;
    if (!node) return;

    (async () => {
      const echarts = await import("echarts");
      if (!alive || !hostRef.current) return;

      const chart = echarts.init(hostRef.current, undefined, {
        renderer: "canvas",
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      });
      chartRef.current = chart;

      const reduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      chart.setOption(
        {
          animation: !reduced,
          animationDuration: reduced ? 0 : 650,
          animationEasing: "cubicOut",
          ...optionRef.current,
        },
        { notMerge: true }
      );

      chart.on("click", (params: any) => {
        clickHandlerRef.current?.(params);
      });

      observer = new ResizeObserver(() => {
        if (chartRef.current && !chartRef.current.isDisposed()) {
          chartRef.current.resize();
        }
      });
      observer.observe(hostRef.current);
      setReady(true);
    })();

    return () => {
      alive = false;
      observer?.disconnect();
      if (chartRef.current && !chartRef.current.isDisposed()) {
        chartRef.current.dispose();
      }
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chart.isDisposed()) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    chart.setOption(
      {
        animation: !reduced,
        animationDuration: reduced ? 0 : 520,
        animationEasing: "cubicOut",
        ...option,
      },
      { notMerge: true }
    );
  }, [option]);

  return (
    <div
      className={`relative w-full min-w-0 ${className}`}
      style={{ height: typeof height === "number" ? `${height}px` : height }}
      dir="ltr"
    >
      {!ready && (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-xl animate-pulse"
          style={{ backgroundColor: "var(--v14-pill-bg)", opacity: 0.45 }}
        />
      )}
      <div
        ref={hostRef}
        role="img"
        aria-label={ariaLabel || "Chart"}
        className="w-full h-full"
      />
    </div>
  );
}
