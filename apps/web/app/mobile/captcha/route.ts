import { getPublicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

// Bare Turnstile page for the mobile app's auth forms. The app opens it in a WebView (the
// widget only works on the site's own hostname) and receives the single-use token through
// window.ReactNativeWebView.postMessage. The page carries no user data.
export function GET() {
  const siteKey = JSON.stringify(getPublicEnv().turnstileSiteKey);
  const html = `<!doctype html>
<html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Перевірка</title>
<style>html,body{margin:0;background:transparent}body{display:flex;justify-content:center;align-items:center;min-height:70px}</style>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=nmtReady" async defer></script>
</head><body><div id="w"></div>
<script>
function send(m){try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(m))}catch(e){}}
function nmtReady(){
  var key=${siteKey};
  if(!key){send({type:"token",token:""});return}
  var dark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;
  window.nmtWidget=turnstile.render("#w",{sitekey:key,language:"uk",theme:dark?"dark":"light",
    callback:function(t){send({type:"token",token:t})},
    "expired-callback":function(){send({type:"token",token:""})},
    "timeout-callback":function(){send({type:"token",token:""})},
    "error-callback":function(){send({type:"error"})}});
}
window.nmtReset=function(){if(window.turnstile&&window.nmtWidget!=null){send({type:"token",token:""});turnstile.reset(window.nmtWidget)}};
setTimeout(function(){if(!window.turnstile)send({type:"error"})},15000);
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
