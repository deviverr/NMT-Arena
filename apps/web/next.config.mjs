import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

function originOf(url) {
  try {
    return url ? new URL(url).origin : "";
  } catch {
    return "";
  }
}

// Self-hosted Supabase gateway (e.g. https://api.nmt-arena.fun) - avatars/images may be served from it.
const supabaseOrigin = originOf(process.env.NEXT_PUBLIC_SUPABASE_URL);

// Telegram Mini App admin (/admin/telegram) is opened inside Telegram, which frames it
// on web.telegram.org. Only that path may be framed by Telegram; everything else is
// same-origin only. Keep in sync with deploy/nginx/nmt-arena.fun.conf.
const TELEGRAM_FRAME_ANCESTORS = "'self' https://web.telegram.org https://*.telegram.org";

// Pragmatic CSP: Supabase (auth/rest), Cloudflare Turnstile (script+frame), GA4 /
// Google Ads (gtag, consent-gated), PostHog, Telegram WebApp SDK, OAuth avatar hosts,
// data:/blob: images. 'unsafe-inline' on script/style is required without per-request nonces.
// form-action allows LiqPay: the shop POSTs a signed form to www.liqpay.ua/api/3/checkout.
function csp(frameAncestors) {
  return [
    "default-src 'self'",
    // next dev (React Refresh / eval source maps) needs 'unsafe-eval'; production never gets it.
    `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"} https://challenges.cloudflare.com https://telegram.org https://www.googletagmanager.com https://www.google-analytics.com https://googleads.g.doubleclick.net https://www.googleadservices.com https://*.posthog.com https://static.cloudflareinsights.com https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://adservice.google.com https://fundingchoicesmessages.google.com https://www.google.com https://*.adtrafficquality.google`,
    "style-src 'self' 'unsafe-inline'",
    [
      "img-src 'self' data: blob:",
      supabaseOrigin,
      "https://*.supabase.co https://lh3.googleusercontent.com https://cdn.discordapp.com",
      "https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com",
      "https://googleads.g.doubleclick.net https://*.doubleclick.net https://www.google.com https://www.google.com.ua",
      "https://api.qrserver.com https://t.me https://*.telegram.org",
      "https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://*.adtrafficquality.google"
    ]
      .filter(Boolean)
      .join(" "),
    "font-src 'self' data:",
    "connect-src 'self' http://localhost:8000 https: wss:",
    "frame-src https://challenges.cloudflare.com https://td.doubleclick.net https://www.googletagmanager.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://www.google.com https://fundingchoicesmessages.google.com https://*.adtrafficquality.google",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self' https://www.liqpay.ua",
    `frame-ancestors ${frameAncestors}`
  ].join("; ");
}

const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: join(__dirname, "../../"),
  poweredByHeader: false,
  transpilePackages: ["@nmt-arena/shared", "@nmt-arena/supabase"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "api.nmt-arena.fun" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "cdn.discordapp.com" }
    ]
  },
  async headers() {
    return [
      {
        // Everything except the Telegram Mini App admin.
        source: "/:path((?!admin/telegram).*)",
        headers: [
          ...baseHeaders,
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: csp("'self'") }
        ]
      },
      {
        // Telegram Mini App admin: frameable by Telegram only (no X-Frame-Options,
        // which cannot express an allowlist).
        source: "/admin/telegram/:path*",
        headers: [...baseHeaders, { key: "Content-Security-Policy", value: csp(TELEGRAM_FRAME_ANCESTORS) }]
      }
    ];
  }
};

export default nextConfig;
