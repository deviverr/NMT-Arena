import { Platform } from "react-native";
import Purchases, { LOG_LEVEL, PRODUCT_CATEGORY, PURCHASES_ERROR_CODE, type PurchasesStoreProduct } from "react-native-purchases";
import { config } from "./config";

/**
 * Apple In-App Purchase / Google Play Billing through RevenueCat. The app only starts the
 * store purchase; items are granted by the server's RevenueCat webhook
 * (/api/webhooks/revenuecat), keyed to the Supabase user id we log in with here.
 * Without an SDK key (local/dev builds) purchasing is reported as unavailable.
 */
const apiKey = Platform.OS === "ios" ? config.revenueCatIosKey : config.revenueCatAndroidKey;
let configured = false;

export const purchasesAvailable = () => Boolean(apiKey) && (Platform.OS === "ios" || Platform.OS === "android");

function ensureConfigured(appUserID?: string) {
  if (configured || !purchasesAvailable()) return configured;
  if (config.variant === "development") void Purchases.setLogLevel(LOG_LEVEL.WARN);
  Purchases.configure({ apiKey, appUserID: appUserID ?? null });
  configured = true;
  return true;
}

export async function purchasesLogIn(userId: string) {
  try {
    if (!ensureConfigured(userId)) return;
    await Purchases.logIn(userId);
  } catch {
    /* store unavailable: shop shows purchases as unavailable */
  }
}

export async function purchasesLogOut() {
  if (!configured) return;
  try {
    if (!(await Purchases.isAnonymous())) await Purchases.logOut();
  } catch {
    /* ignore */
  }
}

export async function loadStoreProducts(productIds: string[]): Promise<Map<string, PurchasesStoreProduct>> {
  const map = new Map<string, PurchasesStoreProduct>();
  if (!productIds.length || !ensureConfigured()) return map;
  try {
    const products = await Purchases.getProducts(productIds, PRODUCT_CATEGORY.NON_SUBSCRIPTION);
    for (const product of products) map.set(product.identifier, product);
  } catch {
    /* no products configured in the store yet */
  }
  return map;
}

export type PurchaseOutcome = { ok: true } | { ok: false; cancelled: boolean; message: string };

export async function buyStoreProduct(product: PurchasesStoreProduct, userId: string): Promise<PurchaseOutcome> {
  try {
    // The webhook grants items by this id: a purchase on an anonymous id would be lost.
    if (!ensureConfigured(userId)) throw new Error("purchases unavailable");
    await Purchases.logIn(userId);
  } catch {
    return { ok: false, cancelled: false, message: "Не вдалося прив’язати покупку до твого акаунта, тому гроші не списано. Перевір інтернет і спробуй ще раз." };
  }
  try {
    await Purchases.purchaseStoreProduct(product);
    return { ok: true };
  } catch (error) {
    const e = error as { code?: string; userCancelled?: boolean; message?: string };
    const cancelled = Boolean(e.userCancelled) || e.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR;
    return { ok: false, cancelled, message: cancelled ? "Покупку скасовано" : e.message || "Не вдалося завершити покупку" };
  }
}

/** Restore = re-sync past non-consumable purchases so the webhook can re-deliver them. */
export async function restorePurchases(userId: string): Promise<boolean> {
  if (!ensureConfigured(userId)) return false;
  try {
    await Purchases.logIn(userId);
    await Purchases.restorePurchases();
    return true;
  } catch {
    return false;
  }
}
