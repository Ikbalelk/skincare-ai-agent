import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Glow – Assistant skincare & haircare",
  description: "Agent IA qui analyse les étiquettes INCI et gère ta routine beauté.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fdf6f3" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
