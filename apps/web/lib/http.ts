import { NextResponse } from "next/server";
import { MissingEnvError } from "@/lib/env";

export const NO_STORE = { "Cache-Control": "no-store, max-age=0" } as const;

export function jsonError(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers });
}

export function tooManyRequests(retryAfterSeconds: number, headers?: HeadersInit) {
  const h = new Headers(headers);
  h.set("Retry-After", String(Math.max(1, retryAfterSeconds)));
  return NextResponse.json({ error: "Забагато запитів, спробуйте трохи пізніше" }, { status: 429, headers: h });
}

/** Largest request body the JSON routes need is about 30 KB (a test with 600 answer events). */
const MAX_JSON_BYTES = 128 * 1024;

/**
 * Parses a JSON body; returns undefined when it is malformed or too large. The cap matters:
 * validating a list of millions of wrong items would use up the server's memory.
 */
export async function readJson(request: Request): Promise<unknown> {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_JSON_BYTES) return undefined;
    const reader = request.body?.getReader();
    if (!reader) return undefined;
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_JSON_BYTES) {
        await reader.cancel();
        return undefined;
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

/** Logs an unexpected error and returns a generic 500 (details never leak). */
export function serverError(context: string, error: unknown, headers?: HeadersInit) {
  if (error instanceof MissingEnvError) {
    console.error(`[${context}] configuration error: ${error.message}`);
  } else {
    console.error(`[${context}]`, error);
  }
  return jsonError("Внутрішня помилка сервера", 500, headers);
}

/**
 * CSRF guard for cookie-authenticated mutations: if the browser sent an Origin
 * header it must match one of the allowed origins.
 */
export function isSameOriginRequest(request: Request, allowedOrigins: string[]) {
  const origin = request.headers.get("origin");
  if (!origin) {
    const site = request.headers.get("sec-fetch-site");
    return !site || site === "same-origin" || site === "none";
  }
  return allowedOrigins.includes(origin);
}
