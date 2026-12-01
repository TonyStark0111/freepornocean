import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import { SITE_NAME, SITE_URL } from "@/lib/types";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: "Watch free porn videos in HD. An aggregator for FreePorn.GG and FreshPorno — latest videos, categories and search, updated live.",
  other: {
    rating: "RTA-5042-1996-1400-1577-RTA",
    "rating-content": "adult",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="rating" content="RTA-5042-1996-1400-1577-RTA" />
      </head>
      <body>
        {/* Telegram Mini App bridge — inert in a normal browser, but
            when the site is launched inside Telegram it provides the
            fullscreen / orientation APIs the watch page uses. */}
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
