import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { config } from "./config";

/** Site paths that have a native screen with the same path in the app. */
const NATIVE = [
  /^\/$/,
  /^\/(train|leaderboard|shop|more|friends|groups|duels|challenges|badges|seasons|stats|inventory|notifications|settings)\/?$/,
  /^\/leaderboard\/[a-z]+$/,
  /^\/groups\/[0-9a-f-]{36}$/,
  /^\/profile\/(me|edit|[A-Za-z0-9_]{3,32})$/
];

/** Opens a site-relative link (notification, web page) natively when possible, else in-app web view. */
export function openAppLink(link: string) {
  const [path = "/", query = ""] = link.split("?");
  if (path === "/install" || path === "/train") return router.push("/train");
  const sub = path.match(/^\/leaderboard\/([a-z]+)$/);
  if (sub) return router.push({ pathname: "/leaderboard", params: { subject: sub[1] } });
  if (NATIVE.some((re) => re.test(path))) return router.push(`${path}${query ? `?${query}` : ""}` as Href);
  return openSitePage(path);
}

/** Informational site pages (resources, legal, FAQ) rendered from the website. */
export function openSitePage(path: string, title?: string) {
  router.push({ pathname: "/web", params: { path, ...(title ? { title } : {}) } });
}

export function openExternal(url: string) {
  void WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
}

export const siteUrl = (path: string) => `${config.apiUrl}${path}`;

export function openTrainer(url: string) {
  router.push({ pathname: "/trainer", params: { url } });
}

/** The home tab, closing any modals above it. */
export function goHome() {
  if (router.canDismiss()) router.dismissTo("/");
  else router.replace("/");
}

/** Back when there is history (screens can be opened straight from a link or a notification). */
export function goBack(fallback: Href = "/") {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
