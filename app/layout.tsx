import "./globals.css";
import type { Viewport } from "next";
import PwaRegister from "@/components/PwaRegister";
import { APP_NAME } from "@/lib/brand";

export const metadata = {
  title: APP_NAME,
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" as const },
};
export const viewport: Viewport = { themeColor: "#14604a", width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}<PwaRegister /></body></html>;
}
