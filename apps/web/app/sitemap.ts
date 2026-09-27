import type { MetadataRoute } from "next";
import { subjects } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { GUIDES } from "@/components/resources/guides";

const BASE = "https://nmt-arena.fun";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    "", "/leaderboard", "/install", "/stats", "/badges", "/challenges",
    "/seasons", "/shop", "/groups", "/duels", "/friends", "/resources",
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

  let profileRoutes: MetadataRoute.Sitemap = [];
  try {
    const supabase = createServiceSupabase();
    const { data } = await supabase
      .from("profiles")
      .select("username, updated_at")
      .order("total_xp", { ascending: false })
      .limit(1000);
    profileRoutes = (data ?? []).map((p) => ({
      url: `${BASE}/profile/${p.username}`,
      lastModified: p.updated_at ? new Date(p.updated_at) : now,
      changeFrequency: "weekly",
      priority: 0.5
    }));
  } catch {
    profileRoutes = [];
  }

  return [...staticRoutes, ...guideRoutes, ...subjectRoutes, ...profileRoutes];
}
