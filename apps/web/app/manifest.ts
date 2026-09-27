import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "НМТ Арена - гейміфікована підготовка до НМТ",
    short_name: "НМТ Арена",
    description: "Гейміфікована підготовка до НМТ із XP, рангами, бейджами та лідербордом.",
    start_url: "/",
    display: "standalone",
    background_color: "#F6FAF7",
    theme_color: "#1b8a4c",
    lang: "uk-UA",
    categories: ["education", "games"],
    icons: [
      { src: "/web-app-manifest-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/web-app-manifest-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/web-app-manifest-192x192.png", sizes: "192x192", type: "image/png", purpose: "maskable" }
    ]
  };
}
