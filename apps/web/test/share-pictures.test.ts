import { afterEach, expect, it, vi } from "vitest";

// Behind the proxy the request URL holds the server's internal address, so the logo must not be taken from there.
const pictures: unknown[] = [];
vi.mock("next/og", () => ({ ImageResponse: class { constructor(element: unknown) { pictures.push(element); } } }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceSupabase: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) })
}));

afterEach(() => vi.unstubAllEnvs());

it("loads the logo of share pictures from the public address", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://nmt-arena.fun");
  const profile = await import("../app/api/og/[username]/route");
  const score = await import("../app/api/og/score/route");
  await profile.GET(new Request("https://0.0.0.0:3000/api/og/ann"), { params: Promise.resolve({ username: "ann" }) });
  await score.GET(new Request("https://0.0.0.0:3000/api/og/score?score=5&total=10"));
  expect(pictures).toHaveLength(2);
  for (const picture of pictures) {
    const text = JSON.stringify(picture);
    expect(text).toContain("https://nmt-arena.fun/favicon-96x96.png");
    expect(text).not.toContain("0.0.0.0");
  }
});
