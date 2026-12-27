import type { MetadataRoute } from "next";
import { subjects } from "@nmt-arena/shared";
import { GUIDES } from "@/components/resources/guides";

const BASE = "https://nmt-arena.fun";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    "", "/leaderboard", "/install", "/stats", "/badges", "/challenges",
    "/seasons", "/shop", "/resources",
    "/faq", "/fair-play", "/about", "/support", "/terms", "/privacy-policy"
  ].map((path) => ({
    url: `${BASE}${path}`,
    lastModified: now,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1 : 0.7
  }));

  const guideRoutes: MetadataRoute.Sitemap = GUIDES.map((g) => ({
    url: `${BASE}/resources/${g.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.8
  }));

  const subjectRoutes: MetadataRoute.Sitemap = subjects.map((s) => ({
    url: `${BASE}/leaderboard/${s.slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.6
  }));

  // Profiles, groups, friends and duels are left out on purpose: those pages ask not to be indexed.
  return [...staticRoutes, ...guideRoutes, ...subjectRoutes];
}
