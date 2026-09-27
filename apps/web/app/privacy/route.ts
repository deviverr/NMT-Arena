// Old URL. The canonical privacy policy lives at /privacy-policy (the Chrome Web Store
// listing points there). A route handler (not a page) so this is a real HTTP 308: a page
// redirect under app/loading.tsx would stream a 200 with a client-side redirect instead.
export const dynamic = "force-static";

export function GET(): Response {
  return new Response(null, { status: 308, headers: { Location: "/privacy-policy" } });
}
