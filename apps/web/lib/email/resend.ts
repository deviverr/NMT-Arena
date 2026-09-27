// Dependency-free Resend client via the HTTP API. No-op when RESEND_API_KEY is absent.

const API_KEY = process.env.RESEND_API_KEY || "";
const FROM = process.env.EMAIL_FROM || "НМТ Арена <noreply@nmt-arena.fun>";

export const EMAIL_CONFIGURED = Boolean(API_KEY);

export async function sendEmail(params: { to: string; subject: string; html: string }): Promise<boolean> {
  if (!API_KEY) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: FROM, to: params.to, subject: params.subject, html: params.html })
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Minimal branded wrapper so all transactional emails look consistent.
export function emailTemplate(heading: string, body: string, ctaLabel?: string, ctaUrl?: string): string {
  const button = ctaLabel && ctaUrl
    ? `<a href="${ctaUrl}" style="display:inline-block;margin-top:16px;background:#1b8a4c;color:#fff;padding:12px 20px;border-radius:14px;text-decoration:none;font-weight:800">${ctaLabel}</a>`
    : "";
  return `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;color:#062e18">
    <h1 style="color:#1b8a4c;font-size:22px;display:flex;align-items:center;gap:10px">
      <img src="https://nmt-arena.fun/favicon-96x96.png" width="28" height="28" alt="" style="display:block;object-fit:contain" />
      НМТ Арена
    </h1>
    <h2 style="font-size:18px">${heading}</h2>
    <p style="line-height:1.5">${body}</p>
    ${button}
    <p style="margin-top:24px;font-size:12px;color:#94a3b8">Не хочеш такі листи? Вимкни сповіщення у профілі.</p>
  </div>`;
}
