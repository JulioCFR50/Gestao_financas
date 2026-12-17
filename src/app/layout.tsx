import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "Gestão Julio Cesar", description: "Gestão financeira pessoal" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#147a3d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
