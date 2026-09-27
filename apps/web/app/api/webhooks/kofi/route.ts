import { NextResponse } from "next/server";
import type { Json } from "@nmt-arena/supabase";
import { createServiceSupabase, type ServiceClient } from "@/lib/supabase/server";
import { requireEnv } from "@/lib/env";
import { serverError } from "@/lib/http";
import {
  constantTimeEquals,
  extendSupporterUntil,
  parseKofiForm,
  streakFreezesAfter,
  supporterDaysFor,
  usernameCandidates,
  type KofiPayload
} from "@/lib/kofi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function findUser(service: ServiceClient, payload: KofiPayload): Promise<string | null> {
  for (const candidate of usernameCandidates(payload.message)) {
    const { data, error } = await service.from("profiles").select("id").ilike("username", candidate.replace(/_/g, "\\_")).maybeSingle();
    if (error) throw error;
    if (data) return data.id;
  }
  if (payload.email && payload.email.includes("@")) {
    const { data, error } = await service.rpc("find_user_id_by_email", { p_email: payload.email });
    if (error) throw error;
    if (data) return data;
  }
  return null;
}

export async function POST(request: Request) {
  let token: string;
  try {
    token = requireEnv("KOFI_VERIFICATION_TOKEN");
  } catch (error) {
    return serverError("webhooks/kofi", error);
  }

  let form: URLSearchParams;
  try {
    form = new URLSearchParams(await request.text());
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const parsed = parseKofiForm(form);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const payload = parsed.payload;
  if (!constantTimeEquals(payload.verification_token, token)) {
    return NextResponse.json({ error: "forbidden" }, { status: 401 });
  }

  try {
    const service = createServiceSupabase();
    const { data: existing, error: existingError } = await service
      .from("donations")
      .select("id")
      .eq("provider", "kofi")
      .eq("external_id", payload.kofi_transaction_id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) return NextResponse.json({ ok: true, duplicate: true });

    const userId = await findUser(service, payload);
    const days = supporterDaysFor(payload.amount, payload.currency);
    // Never persist the verification token.
    const { verification_token: _omit, ...raw } = payload;
    void _omit;

    const { error: insertError } = await service.from("donations").insert({
      provider: "kofi",
      external_id: payload.kofi_transaction_id,
      user_id: userId,
      donor_name: payload.is_public ? (payload.from_name?.slice(0, 80) || null) : null,
      email: payload.email ?? null,
      message: payload.is_public ? (payload.message?.slice(0, 500) ?? null) : null,
      amount: Math.round(payload.amount * 100) / 100,
      currency: payload.currency,
      is_public: payload.is_public,
      supporter_days: userId ? days : 0,
      raw: raw as unknown as Json
    });
    if (insertError) {
      if (insertError.code === "23505") return NextResponse.json({ ok: true, duplicate: true });
      throw insertError;
    }

    if (userId && days > 0) {
      const { data: profile, error: pError } = await service
        .from("profiles")
        .select("supporter_until, streak_freezes")
        .eq("id", userId)
        .single();
      if (pError) throw pError;
      const { error: uError } = await service
        .from("profiles")
        .update({
          supporter_until: extendSupporterUntil(profile.supporter_until, days),
          streak_freezes: streakFreezesAfter(profile.streak_freezes, days),
          updated_at: new Date().toISOString()
        })
        .eq("id", userId);
      if (uError) throw uError;
    }
    return NextResponse.json({ ok: true, linked: !!userId });
  } catch (error) {
    return serverError("webhooks/kofi", error);
  }
}
