import "./globals.css";
import React from "react";

export const metadata = {
  title: "ATELIER OS — AFAF EL ASLI | دار عفاف الأصلي للأزياء الراقية",
  description: "Minimalist Couture & Workshop ERP for Maison AFAF EL ASLI (عفاف الأصلي) — Atelier Wine Edition",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[var(--color-background)] text-[var(--color-text)] antialiased selection:bg-[#64283E]/15 selection:text-[#64283E]">
        {children}
      </body>
    </html>
  );
}
