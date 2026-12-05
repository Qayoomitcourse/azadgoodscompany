import type { MetadataRoute } from "next";
import { APP_NAME, SOCIETY_NAME } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: APP_NAME, short_name: APP_NAME, description: `${SOCIETY_NAME}: dues, receipts, expenses, cash and bank`,
    start_url: "/dashboard", scope: "/", display: "standalone", orientation: "portrait",
    background_color: "#0c4b3b", theme_color: "#14604a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
