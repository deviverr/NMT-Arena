import { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

// Tells auth UI whether GoTrue can send emails (confirmation, recovery). GoTrue gets
// SMTP from the same RESEND_API_KEY / SMTP_PASS, see docker-compose.prod.yml.
// The mobile app also reads the (public) Turnstile site key here so captcha config lives
// in one place: it renders the widget in a WebView on the site origin.
export function GET() {
  const emailEnabled = Boolean(process.env.RESEND_API_KEY || process.env.SMTP_PASS);
  const { turnstileSiteKey } = getPublicEnv();
  return NextResponse.json(
    { email: emailEnabled, captcha_site_key: turnstileSiteKey || null },
    { headers: { "cache-control": "public, max-age=300" } }
  );
}
