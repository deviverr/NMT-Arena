import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";

WebBrowser.maybeCompleteAuthSession();

export const authRedirectUrl = () => Linking.createURL("auth-callback");

let lastExchange: { code: string; done: Promise<void> } | null = null;

/** On Android one redirect reaches both the auth session and the /auth-callback route, but a code works only once. */
function exchangeOnce(code: string): Promise<void> {
  if (lastExchange?.code !== code) {
    const done = supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) throw error;
    });
    lastExchange = { code, done };
  }
  return lastExchange.done;
}

/** Exchanges the PKCE `code` from an OAuth / email-link redirect for a session. */
export async function completeAuthRedirect(url: string): Promise<boolean> {
  const parsed = Linking.parse(url);
  const params = parsed.queryParams ?? {};
  const error = typeof params.error_description === "string" ? params.error_description : typeof params.error === "string" ? params.error : null;
  if (error) throw new Error(error);
  const code = typeof params.code === "string" ? params.code : null;
  if (!code) return false;
  await exchangeOnce(code);
  return true;
}

/** Google / Discord through GoTrue in an in-app auth browser (ASWebAuthenticationSession / Custom Tabs). */
export async function signInWithProvider(provider: "google" | "discord"): Promise<boolean> {
  const redirectTo = authRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  if (!data.url) return false;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return false;
  return completeAuthRedirect(result.url);
}

export const appleSignInAvailable = async () => Platform.OS === "ios" && (await AppleAuthentication.isAvailableAsync().catch(() => false));

/** Sign in with Apple (required by App Review when other social logins exist): native id_token flow. */
export async function signInWithApple(captchaToken?: string): Promise<boolean> {
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce
    });
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_REQUEST_CANCELED") return false;
    throw error;
  }
  if (!credential.identityToken) throw new Error("Apple не повернув токен входу. Спробуй ще раз.");
  const { error } = await supabase.auth.signInWithIdToken({
    provider: "apple",
    token: credential.identityToken,
    nonce: rawNonce,
    ...(captchaToken ? { options: { captchaToken } } : {})
  });
  if (error) throw error;
  // Apple shares the name only on the first sign-in: keep it as the display name.
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(" ");
  if (name) await supabase.auth.updateUser({ data: { display_name: name } }).catch(() => undefined);
  return true;
}
