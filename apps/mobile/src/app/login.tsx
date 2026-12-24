import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import * as AppleAuthentication from "expo-apple-authentication";
import { authErrorMessage, checkPassword, isEmailNotConfirmed, passwordRequirementLabels, ukrainianRegions, validatePassword } from "@nmt-arena/shared";
import { Captcha, useAuthCapabilities, type CaptchaHandle } from "@/components/captcha";
import { Button, Card, Checkbox, Input, Notice, Row, Screen, Segmented, Select, Text } from "@/components/ui";
import { api } from "@/lib/api";
import { goBack, goHome, openExternal, openSitePage } from "@/lib/links";
import { appleSignInAvailable, authRedirectUrl, signInWithApple, signInWithProvider } from "@/lib/oauth";
import { supabase } from "@/lib/supabase";
import { config } from "@/lib/config";
import { useColors } from "@/lib/theme";

type Mode = "signin" | "signup";

export default function LoginScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ mode?: string }>();
  const caps = useAuthCapabilities();
  const [mode, setMode] = useState<Mode>(params.mode === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [region, setRegion] = useState("");
  const [school, setSchool] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [remoteCheck, setRemoteCheck] = useState<{ name: string; status: "free" | "taken" | "idle" } | null>(null);
  const usernameValid = /^[A-Za-z0-9_]{3,32}$/.test(username);
  const usernameStatus: "idle" | "checking" | "free" | "taken" | "invalid" =
    mode !== "signup" || !username ? "idle" : !usernameValid ? "invalid" : remoteCheck?.name === username ? remoteCheck.status : "checking";
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaRef = useRef<CaptchaHandle>(null);
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  const captchaRequired = Boolean(caps?.captcha_site_key);
  const captchaReady = !captchaRequired || Boolean(captchaToken);

  useEffect(() => {
    void appleSignInAvailable().then(setApple);
  }, []);

  // Debounced availability check (signup only).
  useEffect(() => {
    if (mode !== "signup" || !usernameValid) return;
    const t = setTimeout(() => {
      void api<{ available?: boolean }>(`/api/auth/username-available?u=${encodeURIComponent(username)}`, { auth: false })
        .then((d) => setRemoteCheck({ name: username, status: d.available ? "free" : "taken" }))
        .catch(() => setRemoteCheck({ name: username, status: "idle" }));
    }, 400);
    return () => clearTimeout(t);
  }, [username, usernameValid, mode]);

  function done() {
    goBack("/");
  }

  function validate(): string | null {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Введи коректну пошту.";
    if (!password) return "Введи пароль.";
    if (mode === "signup") {
      if (!validatePassword(password).ok) return "Пароль має містити велику й малу літери, цифру та символ (мін. 8).";
      if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) return "Нікнейм: 3-32 символи, лише латинські літери, цифри та _.";
      if (usernameStatus === "taken") return "Цей нікнейм уже зайнятий - обери інший.";
      if (!accepted) return "Постав галочку згоди з Умовами та Політикою конфіденційності.";
    }
    if (!captchaReady) return "Зачекай кілька секунд, поки Cloudflare перевірить пристрій, і натисни ще раз.";
    return null;
  }

  async function submit() {
    const invalid = validate();
    if (invalid) return setError(invalid);
    setBusy("email");
    setError(null);
    setNotice(null);
    const token = captchaToken || undefined;
    try {
      if (mode === "signup") {
        const result = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            captchaToken: token,
            emailRedirectTo: authRedirectUrl(),
            data: { username, display_name: displayName || username, region: region || null, school: school || null }
          }
        });
        if (result.error) throw result.error;
        if (result.data.user && (result.data.user.identities?.length ?? 0) === 0) {
          setMode("signin");
          setError(authErrorMessage({ code: "user_already_exists" }));
          return;
        }
        if (!result.data.session) return setCheckEmail(true);
      } else {
        const result = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: token } });
        if (result.error) throw result.error;
      }
      done();
    } catch (err) {
      if (isEmailNotConfirmed(err)) return setCheckEmail(true);
      setError(authErrorMessage(err, mode === "signup" ? "Не вдалося створити акаунт." : "Не вдалося увійти."));
    } finally {
      captchaRef.current?.reset();
      setBusy(null);
    }
  }

  async function social(kind: "google" | "discord" | "apple") {
    if (kind === "apple" && !captchaReady) return setError("Зачекай кілька секунд, поки Cloudflare перевірить пристрій, і спробуй ще раз.");
    setBusy(kind);
    setError(null);
    try {
      const ok = kind === "apple" ? await signInWithApple(captchaToken || undefined) : await signInWithProvider(kind);
      // Android also opens /auth-callback on top of this screen, so "back" would return here.
      if (ok && kind !== "apple") goHome();
      else if (ok) done();
    } catch (err) {
      setError(authErrorMessage(err, "Не вдалося увійти."));
    } finally {
      if (kind === "apple") captchaRef.current?.reset();
      setBusy(null);
    }
  }

  if (checkEmail) {
    return (
      <Screen>
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 40 }}>📬</Text>
          <Text variant="h2">Перевір пошту</Text>
          <Text variant="muted">Ми надіслали лист на {email.trim()}. Відкрий посилання з листа на цьому телефоні, щоб підтвердити акаунт, а потім увійди.</Text>
          <Button title="До входу" onPress={() => { setCheckEmail(false); setMode("signin"); }} />
        </Card>
      </Screen>
    );
  }

  const checks = checkPassword(password);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <View style={{ alignItems: "center", gap: 4 }}>
          <Text style={{ fontSize: 48 }}>🏟️</Text>
          <Text variant="title">НМТ Арена</Text>
        </View>
        <Segmented<Mode>
          value={mode}
          onChange={(m) => { setMode(m); setError(null); setNotice(null); }}
          options={[{ value: "signin", label: "Вхід" }, { value: "signup", label: "Реєстрація" }]}
        />

        <Input value={email} onChangeText={setEmail} placeholder="Пошта" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
        <View>
            <Input
              value={password}
              onChangeText={setPassword}
              placeholder="Пароль (мін. 8)"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              textContentType={mode === "signup" ? "newPassword" : "password"}
            />
            <Pressable onPress={() => setShowPassword((v) => !v)} style={{ position: "absolute", right: 14, top: 14 }} accessibilityLabel="Показати пароль">
              <Text variant="small" color={c.accent}>{showPassword ? "Сховати" : "Показати"}</Text>
            </Pressable>
        </View>

        {mode === "signup" ? (
          <>
            <View style={{ gap: 2 }}>
              {passwordRequirementLabels.map(({ key, label }) => (
                <Text key={key} variant="small" color={checks[key] ? c.accent : c.subtle}>{checks[key] ? "✓" : "•"} {label}</Text>
              ))}
            </View>
            <Input
              value={username}
              onChangeText={setUsername}
              placeholder="Нікнейм (@username)"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={32}
              error={usernameStatus === "taken" ? "Нікнейм зайнятий" : usernameStatus === "invalid" ? "3-32 символи: літери, цифри, _" : null}
              hint={usernameStatus === "free" ? "Нікнейм вільний ✓" : usernameStatus === "checking" ? "Перевіряємо..." : undefined}
            />
            <Input value={displayName} onChangeText={setDisplayName} placeholder="Ім'я для профілю" maxLength={60} />
            <Select value={region} onChange={setRegion} placeholder="Регіон (необовʼязково)" options={ukrainianRegions.map((r) => ({ value: r, label: r }))} />
            <Input value={school} onChangeText={setSchool} placeholder="Школа (необов'язково)" maxLength={120} />
            <Card style={{ padding: 12 }}>
              <Text variant="small">
                НМТ Арена - ігровий сервіс для підготовки до НМТ. Гривеньки - ігрова валюта лише для косметики, без реальної грошової вартості. Заборонено накручування та шахрайство. Покупки неповнолітніми - за згодою батьків.
              </Text>
              <Checkbox checked={accepted} onChange={setAccepted}>
                Я погоджуюсь з Умовами використання та Політикою конфіденційності. Вік і (за потреби) згоду батьків підтвердиш на наступному кроці.
              </Checkbox>
              <Row>
                <Button title="Умови" variant="ghost" small onPress={() => openSitePage("/terms", "Умови")} />
                <Button title="Конфіденційність" variant="ghost" small onPress={() => openSitePage("/privacy-policy", "Конфіденційність")} />
              </Row>
            </Card>
          </>
        ) : null}

        <Captcha ref={captchaRef} siteKey={caps?.captcha_site_key ?? null} onToken={setCaptchaToken} />
        {error ? <Notice message={error} tone="danger" /> : null}
        {notice ? <Notice message={notice} /> : null}

        <Button
          title={mode === "signin" ? "Увійти" : "Створити акаунт"}
          busy={busy === "email"}
          disabled={Boolean(busy) || !caps}
          onPress={() => void submit()}
        />
        {mode === "signin" && caps?.email ? (
          // Recovery finishes on the website (/reset), so it starts there too (PKCE verifier lives in that browser).
          <Button title="Забули пароль?" variant="ghost" small onPress={() => openExternal(`${config.apiUrl}/forgot-password${email ? `?email=${encodeURIComponent(email.trim())}` : ""}`)} />
        ) : null}

        <Row style={{ marginVertical: 4 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
              <Text variant="small">або</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
            </Row>
            {apple ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={mode === "signup" ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={16}
                style={{ height: 50 }}
                onPress={() => void social("apple")}
              />
            ) : null}
            <Button title="Увійти через Google" icon="logo-google" variant="secondary" busy={busy === "google"} disabled={Boolean(busy)} onPress={() => void social("google")} />
            <Button title="Увійти через Discord" icon="logo-discord" variant="secondary" busy={busy === "discord"} disabled={Boolean(busy)} onPress={() => void social("discord")} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
