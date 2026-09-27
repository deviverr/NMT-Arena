// Maps GoTrue / supabase-js auth errors to clear Ukrainian messages.
// GoTrue >= 2.150 returns a stable `error_code` (exposed as AuthError.code); older paths and
// network failures only carry a message, so we fall back to message patterns.

export type AuthErrorLike = { code?: string | null; message?: string | null; status?: number | null } | null | undefined;

const BY_CODE = {
  invalid_credentials: "Неправильна пошта або пароль. Якщо ти реєструвався через Google чи Discord - увійди тією ж кнопкою.",
  email_not_confirmed: "Пошту ще не підтверджено. Перевір скриньку (і «Спам») або надішли лист повторно.",
  user_already_exists: "Акаунт із такою поштою вже існує. Увійди або віднови пароль.",
  email_exists: "Акаунт із такою поштою вже існує. Увійди або віднови пароль.",
  weak_password: "Пароль заслабкий: мінімум 8 символів, велика й мала літери, цифра та символ.",
  same_password: "Новий пароль має відрізнятися від старого.",
  over_email_send_rate_limit: "Забагато листів за короткий час. Зачекай хвилину й спробуй знову.",
  over_request_rate_limit: "Забагато спроб. Зачекай кілька хвилин і спробуй знову.",
  over_sms_send_rate_limit: "Забагато спроб. Зачекай кілька хвилин і спробуй знову.",
  captcha_failed: "Перевірка Cloudflare не пройдена або застаріла. Дочекайся галочки під формою й спробуй ще раз.",
  otp_expired: "Посилання з листа застаріло або вже використане. Надішли новий лист.",
  flow_state_expired: "Посилання застаріло. Спробуй увійти ще раз.",
  flow_state_not_found: "Посилання відкрито в іншому браузері або воно застаріло. Увійди ще раз з пошти й пароля.",
  bad_code_verifier: "Посилання відкрито в іншому браузері. Увійди ще раз з пошти й пароля.",
  signup_disabled: "Реєстрацію тимчасово вимкнено.",
  email_provider_disabled: "Вхід через пошту тимчасово вимкнено. Скористайся Google або Discord.",
  email_address_invalid: "Некоректна адреса пошти.",
  email_address_not_authorized: "На цю адресу зараз не можна надіслати лист. Спробуй іншу пошту.",
  validation_failed: "Перевір пошту та пароль.",
  user_not_found: "Користувача з такою поштою не знайдено.",
  user_banned: "Акаунт заблоковано. Напиши на support@nmt-arena.fun.",
  session_not_found: "Сесія завершилась. Увійди ще раз.",
  session_expired: "Сесія завершилась. Увійди ще раз.",
  reauthentication_needed: "Потрібно увійти ще раз, щоб змінити пароль."
} satisfies Record<string, string>;
const CODE_LOOKUP: Record<string, string | undefined> = BY_CODE;

const BY_MESSAGE: Array<[RegExp, string]> = [
  [/invalid login credentials/i, BY_CODE.invalid_credentials],
  [/email not confirmed/i, BY_CODE.email_not_confirmed],
  [/already (been )?registered|already exists/i, BY_CODE.user_already_exists],
  [/captcha/i, BY_CODE.captcha_failed],
  [/rate limit|too many|only request this after/i, BY_CODE.over_email_send_rate_limit],
  [/password should|weak password|password is known/i, BY_CODE.weak_password],
  [/should be different from the old password/i, BY_CODE.same_password],
  [/(token|link).*(expired|invalid)|expired.*(token|link)/i, BY_CODE.otp_expired],
  [/invalid flow state|code verifier/i, BY_CODE.flow_state_not_found],
  [/unable to validate email|invalid format/i, BY_CODE.email_address_invalid],
  [/error sending (confirmation|recovery|magic link|invite) (mail|email)/i, "Не вдалося надіслати лист. Спробуй пізніше або увійди через Google/Discord."],
  [/signups? not allowed/i, BY_CODE.signup_disabled],
  [/auth session missing/i, "Посилання для зміни пароля застаріло. Запроси новий лист."],
  [/failed to fetch|networkerror|load failed/i, "Немає зʼєднання з сервером. Перевір інтернет і спробуй ще раз."]
];

/** Ukrainian message for an auth error; `fallback` when nothing matches. */
export function authErrorMessage(error: unknown, fallback = "Щось пішло не так. Спробуй ще раз."): string {
  if (!error) return fallback;
  const e = error as AuthErrorLike & { error_code?: string; error_description?: string };
  const code = e.code ?? e.error_code ?? null;
  const byCode = code ? CODE_LOOKUP[code] : undefined;
  if (byCode) return byCode;
  const message = e.message ?? e.error_description ?? (typeof error === "string" ? error : "");
  if (message) {
    for (const [pattern, text] of BY_MESSAGE) if (pattern.test(message)) return text;
    // Our own thrown validation errors are already Ukrainian - pass them through.
    if (/[а-яіїєґ]/i.test(message)) return message;
  }
  if (e.status === 429) return BY_CODE.over_request_rate_limit;
  return fallback;
}

/** True when the error means "account exists but email is unconfirmed" (show a resend button). */
export function isEmailNotConfirmed(error: unknown): boolean {
  const e = error as AuthErrorLike;
  return e?.code === "email_not_confirmed" || /email not confirmed/i.test(e?.message ?? "");
}

/** Error codes GoTrue puts on redirect URLs (?error_code= / #error_code=) -> message. */
export function authRedirectErrorMessage(params: URLSearchParams): string | null {
  const code = params.get("error_code");
  const description = params.get("error_description");
  const error = params.get("error");
  if (!code && !description && !error) return null;
  return authErrorMessage({ code, message: description ?? error }, "Не вдалося підтвердити посилання. Спробуй ще раз.");
}
