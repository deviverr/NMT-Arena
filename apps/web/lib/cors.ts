import { NextResponse } from "next/server";
import { getSiteOrigin } from "@/lib/env";
import { serverError } from "@/lib/http";

// Extension-facing API routes are called from the extension's background
// worker (origin = chrome-extension://<id> etc.) or from our own site. Content
// scripts running on third-party pages (zno.osvita.ua) are NEVER allowed.
const EXTENSION_SCHEMES = ["chrome-extension://", "moz-extension://", "safari-web-extension://"];

export function isAllowedCorsOrigin(origin: string | null | undefined, siteOrigin: string): boolean {
  if (!origin) return false;
  if (origin === siteOrigin) return true;
  return EXTENSION_SCHEMES.some((scheme) => origin.startsWith(scheme) && origin.length > scheme.length);
}

export function corsHeaders(origin: string | null, methods: string, siteOrigin = getSiteOrigin()): Headers {
  const headers = new Headers({ Vary: "Origin" });
  if (origin && isAllowedCorsOrigin(origin, siteOrigin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", methods);
    headers.set("Access-Control-Allow-Headers", "authorization, content-type");
    headers.set("Access-Control-Max-Age", "600");
  }
  return headers;
}

/**
 * Wraps an extension API handler: answers preflight, rejects disallowed
 * browser origins, and decorates every response with CORS headers.
 */
export function withExtensionCors(methods: string, handler: (request: Request) => Promise<Response>) {
  const allowMethods = `${methods}, OPTIONS`;
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("origin");
    const siteOrigin = getSiteOrigin();
    const headers = corsHeaders(origin, allowMethods, siteOrigin);
    if (origin && !isAllowedCorsOrigin(origin, siteOrigin)) {
      return NextResponse.json({ error: "Джерело запиту не дозволене" }, { status: 403, headers });
    }
    let response: Response;
    try {
      response = await handler(request);
    } catch (error) {
      response = serverError(new URL(request.url).pathname, error);
    }
    headers.forEach((value, key) => response.headers.set(key, value));
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
}

export function extensionPreflight(methods: string) {
  const allowMethods = `${methods}, OPTIONS`;
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("origin");
    const siteOrigin = getSiteOrigin();
    if (!isAllowedCorsOrigin(origin, siteOrigin)) {
      return new NextResponse(null, { status: 403, headers: { Vary: "Origin" } });
    }
    return new NextResponse(null, { status: 204, headers: corsHeaders(origin, allowMethods, siteOrigin) });
  };
}
