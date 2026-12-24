/** `Authorization: Bearer <token>` → token (null when absent, malformed or oversized). */
export function getBearerTokenFromHeader(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)$/i);
  const token = match?.[1] ?? null;
  return token && token.length <= 4096 ? token : null;
}
