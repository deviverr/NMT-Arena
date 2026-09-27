import { describe, expect, it } from "vitest";
import { authErrorMessage, authRedirectErrorMessage, isEmailNotConfirmed } from "../lib/auth/errors";

describe("authErrorMessage", () => {
  it("maps GoTrue error codes to Ukrainian", () => {
    expect(authErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" })).toMatch(/Неправильна пошта або пароль/);
    expect(authErrorMessage({ code: "email_not_confirmed" })).toMatch(/не підтверджено/);
    expect(authErrorMessage({ code: "user_already_exists" })).toMatch(/вже існує/);
    expect(authErrorMessage({ code: "weak_password" })).toMatch(/заслабкий/);
    expect(authErrorMessage({ code: "over_email_send_rate_limit" })).toMatch(/Забагато листів/);
    expect(authErrorMessage({ code: "captcha_failed" })).toMatch(/Cloudflare/);
  });

  it("falls back to message patterns when there is no code", () => {
    expect(authErrorMessage({ message: "Invalid login credentials" })).toMatch(/Неправильна пошта/);
    expect(authErrorMessage({ message: "captcha protection: request disallowed (no captcha_token found)" })).toMatch(/Cloudflare/);
    expect(authErrorMessage({ message: "User already registered" })).toMatch(/вже існує/);
    expect(authErrorMessage({ message: "For security purposes, you can only request this after 42 seconds." })).toMatch(/Зачекай/);
    expect(authErrorMessage(new TypeError("Failed to fetch"))).toMatch(/зʼєднання/);
  });

  it("passes through Ukrainian validation errors and uses the fallback otherwise", () => {
    expect(authErrorMessage(new Error("Введи пароль."))).toBe("Введи пароль.");
    expect(authErrorMessage({ message: "something odd" }, "fallback")).toBe("fallback");
    expect(authErrorMessage(null, "fallback")).toBe("fallback");
    expect(authErrorMessage({ status: 429 })).toMatch(/Забагато спроб/);
  });

  it("detects unconfirmed email", () => {
    expect(isEmailNotConfirmed({ code: "email_not_confirmed" })).toBe(true);
    expect(isEmailNotConfirmed({ message: "Email not confirmed" })).toBe(true);
    expect(isEmailNotConfirmed({ code: "invalid_credentials" })).toBe(false);
  });

  it("reads redirect error params", () => {
    expect(authRedirectErrorMessage(new URLSearchParams("error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"))).toMatch(/застаріло/);
    expect(authRedirectErrorMessage(new URLSearchParams("next=/profile/me"))).toBeNull();
  });
});
