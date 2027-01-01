import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Guest Pass", description: "Your stay, on one page.", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0a1227" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
