// 404.html: what the site shows for an address that is not there. It stands on its own (no app, no
// other files but the heading font), in the app's colours, light or dark. An address that only
// lacks its # (tandemroads.com/city/kyoto) goes where it meant to.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const mark = await readFile(new URL('../../images/brand/logo.svg', import.meta.url), 'utf8');

const go = `(function(){try{var t=localStorage.getItem('roam-atlas-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}var h=location.hash,p=location.pathname;if(/^#\\/./.test(h))location.replace('/'+h);else if(/^\\/(city|country|map|feed|saved|trip|story|join|choose|calendar|budget|weekend|whereto|account|signin|t)(\\/[\\w-]+)*\\/?$/.test(p))location.replace('/#'+p.replace(/\\/$/,'')+location.search)})()`;
const dark =
  '--ink:#e9e4dc;--paper:#131313;--muted:#a8a39c;--orange:#e7764b;--line:#e9e4dc55;color-scheme:dark';

export function lostPage(scene, font) {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; script-src 'sha256-${createHash('sha256').update(go).digest('base64')}'; base-uri 'none'`;
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta http-equiv="Content-Security-Policy" content="${csp}" /><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" /><meta name="robots" content="noindex" /><title>This road ends here · Tandem Roads</title><script>${go}</script><style>
@font-face{font-family:'Familjen Grotesk';font-weight:100 900;font-display:swap;src:url(/${font}) format('woff2')}
:root{--ink:#22201d;--paper:#f7f4ee;--muted:#67625b;--orange:#e7764b;--line:#22201d55;color-scheme:light}
:root[data-theme=dark]{${dark}}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){${dark}}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;align-content:center;justify-items:center;padding:24px;background:var(--paper);color:var(--ink);font:17px/1.5 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;text-align:center}
.brand{display:inline-flex;align-items:center;gap:8px;min-height:44px;color:inherit;font-weight:700;font-size:20px;letter-spacing:-.03em;text-decoration:none}
.brand svg{width:34px;height:34px}.brand path:first-of-type{fill:currentColor}.brand span span{font-weight:400}
.scene{display:block;width:min(100%,560px);margin:18px 0 26px}
h1{margin:0 0 8px;font:700 clamp(32px,8vw,46px)/1.08 'Familjen Grotesk',sans-serif;letter-spacing:-.03em;text-wrap:balance}
p{margin:0 0 26px;max-width:30em;color:var(--muted)}
.btn{position:relative;display:inline-flex;align-items:center;min-height:50px;padding:0 26px;border-radius:11px;background:#c8501f;color:#fff;font-weight:700;text-decoration:none}
.btn::after{content:'';position:absolute;inset:3px;border:1px solid #fff9;border-radius:8px}
a:focus-visible{outline:3px solid var(--orange);outline-offset:4px;border-radius:11px}
</style></head><body><a class="brand" href="/">${mark}<span>tandem<span>roads</span></span></a>${scene('lost')}<main><h1>This road ends here.</h1><p>The page may have moved, or part of the link was cut off.</p><a class="btn" href="/">Back to the start</a></main></body></html>`;
}
