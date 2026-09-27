import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Tells auth UI whether GoTrue can send emails (confirmation, recovery). GoTrue gets
// SMTP from the same RESEND_API_KEY / SMTP_PASS, see docker-compose.prod.yml.
export function GET() {
  const emailEnabled = Boolean(process.env.RESEND_API_KEY || process.env.SMTP_PASS);
  return NextResponse.json({ email: emailEnabled }, { headers: { "cache-control": "public, max-age=300" } });
}
