import "./globals.css";
import React from "react";

export const metadata = {
  title: "ATELIER OS — Executive Couture ERP",
  description: "Minimalist Couture & Workshop ERP — Dual Luxury Theme & 3D BI Edition",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('atelier_theme');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[var(--color-background)] text-[var(--color-text)] antialiased selection:bg-[#4A1525]/15 selection:text-[#4A1525]">
        {children}
      </body>
    </html>
  );
}
