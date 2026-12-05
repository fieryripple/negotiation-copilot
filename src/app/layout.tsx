import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "谈参 Copilot · 企业会谈记忆与回复助手",
  description: "录入会谈纪要，自动摘要、串起企业画像，生成贴合语境的回复建议。",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
