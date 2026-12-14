import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VibeMeet — AI 會議逐字稿與待辦事項工具",
  description:
    "上傳會議錄音檔，結合 ElevenLabs Scribe 語者分離與 Google Gemini 自動生成繁體中文逐字稿、會議摘要與待辦清單。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
