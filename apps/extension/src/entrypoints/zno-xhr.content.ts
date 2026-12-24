import { defineContentScript } from "wxt/utils/define-content-script";
import { installXhrTap } from "@nmt-arena/zno-tracker";

/**
 * MAIN-world tap on zno.osvita.ua's own jQuery XHR (supported: Chrome 111+, Firefox 128+, Safari 18+;
 * older engines ignore `world` and this script becomes a harmless no-op in the isolated world, the
 * DOM parser then does the work). It only forwards the response of the "finish test" POST to the
 * isolated content script. No extension APIs are available here and nothing leaves the page.
 */
export default defineContentScript({
  matches: ["https://zno.osvita.ua/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    installXhrTap(window);
  }
});
