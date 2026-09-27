import type { MetadataRoute } from "next";

const BASE = "https://nmt-arena.fun";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Keep private / per-user and API routes out of the index.
        disallow: ["/api/", "/admin", "/profile/me", "/profile/edit", "/settings", "/reset", "/callback", "/login", "/welcome", "/inventory", "/contacts"]
      }
    ],
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE
  };
}
