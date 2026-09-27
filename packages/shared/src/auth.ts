// Strong-password policy shared by the web app (signup, password reset) and any other client.
// A password is valid only when it meets every requirement below.

export const PASSWORD_MIN_LENGTH = 8;

export type PasswordChecks = {
  len: boolean;
  lower: boolean;
  upper: boolean;
  digit: boolean;
  symbol: boolean;
};

export type PasswordValidation = {
  ok: boolean;
  checks: PasswordChecks;
};

export function checkPassword(password: string): PasswordChecks {
  return {
    len: password.length >= PASSWORD_MIN_LENGTH,
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    digit: /\d/.test(password),
    // Anything that is not a letter or digit counts as a symbol.
    symbol: /[^A-Za-z0-9]/.test(password)
  };
}

export function validatePassword(password: string): PasswordValidation {
  const checks = checkPassword(password);
  const ok = checks.len && checks.lower && checks.upper && checks.digit && checks.symbol;
  return { ok, checks };
}

// Human-readable Ukrainian labels for each requirement, in display order.
export const passwordRequirementLabels: { key: keyof PasswordChecks; label: string }[] = [
  { key: "len", label: `Мінімум ${PASSWORD_MIN_LENGTH} символів` },
  { key: "lower", label: "Маленька літера (a-z)" },
  { key: "upper", label: "Велика літера (A-Z)" },
  { key: "digit", label: "Цифра (0-9)" },
  { key: "symbol", label: "Символ (!@#$...)" }
];
