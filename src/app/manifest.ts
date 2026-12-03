import type { MetadataRoute } from "next";
import { t } from "@/i18n";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "NUTRIX",
    short_name: "NUTRIX",
    description: t("app.tagline"),
    lang: "lt",
    dir: "ltr",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0B0D10",
    theme_color: "#0B0D10",
    categories: ["health", "fitness", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Pridėti maistą", short_name: "Maistas", url: "/nutrition/add", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Skenuoti brūkšninį kodą", short_name: "Skenuoti", url: "/scanner", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Rytinė apklausa", short_name: "Apklausa", url: "/checkin", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
