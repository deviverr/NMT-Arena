// Moved to @nmt-arena/shared (also used by the mobile app); redirect helpers stay web-only.
import { authErrorMessage } from "@nmt-arena/shared";

export { authErrorMessage, isEmailNotConfirmed, type AuthErrorLike } from "@nmt-arena/shared";

/** Error codes GoTrue puts on redirect URLs (?error_code= / #error_code=) -> message. */
export function authRedirectErrorMessage(params: URLSearchParams): string | null {
  const code = params.get("error_code");
  const description = params.get("error_description");
  const error = params.get("error");
  if (!code && !description && !error) return null;
  return authErrorMessage({ code, message: description ?? error }, "Не вдалося підтвердити посилання. Спробуй ще раз.");
}
