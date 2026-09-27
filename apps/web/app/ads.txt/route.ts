import { adsensePublisherId } from "@/lib/ads";

export const dynamic = "force-dynamic";

// Authorized Digital Sellers file for Google AdSense, built from the configured client id.
export function GET() {
  const pub = adsensePublisherId(process.env.ADSENSE_CLIENT || process.env.NEXT_PUBLIC_ADSENSE_CLIENT);
  const body = pub ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` : "# AdSense is not configured\n";
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }
  });
}
