// The analytics gate every page carries, inline at the end of <body>: the trainer (index.html,
// checked by tests/analytics.test.ts), the guides and the database pages.
//
// Nothing loads with the page. The first scroll, click, touch, key or mouse move asks the Worker
// for /api/ph.js (worker/analytics.ts), when the browser is idle, so a speed test, which never
// touches the page, sees no analytics at all. Until then, window.pd(event, props) queues events;
// the loader sends them once PostHog is up. Off petitdoigt.ca (development, a copy elsewhere),
// /api/ph.js is missing and nothing is sent.

export const GATE = `<script>(()=>{if(window.pd)return;const q=[],o={capture:true,passive:true},on=['pointerdown','pointermove','keydown','touchstart','scroll','wheel'],load=()=>{const s=document.createElement('script');s.src='/api/ph.js';s.async=true;document.head.append(s)},go=()=>{on.forEach((e)=>removeEventListener(e,go,o));'requestIdleCallback'in window?requestIdleCallback(load,{timeout:3000}):setTimeout(load,200)};window.pd=(e,p)=>{q.push([e,p])};window.pd.q=q;on.forEach((e)=>addEventListener(e,go,o))})();</script>`;
