import { defineContentScript } from "wxt/utils/define-content-script";
import { runZnoContent } from "../content/controller";

export default defineContentScript({
  matches: ["https://zno.osvita.ua/*"],
  runAt: "document_idle",
  main() {
    runZnoContent();
  }
});
