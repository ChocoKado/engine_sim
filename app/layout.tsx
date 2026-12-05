import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { OFFLINE_BUILD_ID } from "../lib/offline-assets";
import "./globals.css";
import "./game-viewport.css";

export const metadata: Metadata = {
  title: "引擎模擬控制台｜engine_sim",
  description: "手機可用的機車、公路車、F1、耐力賽、飛機與航天引擎模擬，含啟動、聲浪、檔位與引擎運動。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0d1014",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant" data-offline-build={OFFLINE_BUILD_ID}>
      <body>{children}</body>
    </html>
  );
}
