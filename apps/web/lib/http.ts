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

/** Parses a JSON body; returns undefined on malformed JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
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
