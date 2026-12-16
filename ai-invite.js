(() => {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{position:fixed;right:20px;bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:900;font:600 13px/1.4 Montserrat,system-ui,sans-serif}
    [hidden]{display:none!important}
    a{display:flex;align-items:center;gap:10px;padding:12px 18px;color:#fff;background:#242124;border:1px solid #ffffff30;border-radius:999px;text-decoration:none;box-shadow:0 6px 24px #24212426;min-height:24px}
    svg{width:24px;height:24px;flex-shrink:0}a:hover{background:#474047}a:focus-visible{outline:3px solid #a68ba0;outline-offset:4px}
    @media(max-width:480px){:host{right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px))}a{padding:12px 16px}}
  </style><a href="/IA/" hidden aria-label="Abrir a ITKs AI (com um toque sonoro)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 2.7 7.3L22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7Z"/></svg><span>ITKs AI</span></a>`;
  document.body.append(host);
  const link = root.querySelector('a');
  const banner = document.getElementById('cookie-banner');
  function update() {
    link.hidden = !!(banner && !banner.hidden && getComputedStyle(banner).display !== 'none');
  }
  if (banner) new MutationObserver(update).observe(banner, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  update();
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      const context = new Audio();
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = 'sine';
      tone.frequency.setValueAtTime(660, context.currentTime);
      tone.frequency.exponentialRampToValueAtTime(880, context.currentTime + .1);
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(.035, context.currentTime + .015);
      gain.gain.linearRampToValueAtTime(0, context.currentTime + .14);
      tone.connect(gain); gain.connect(context.destination);
      tone.start(); tone.stop(context.currentTime + .15);
      context.resume().catch(() => {});
      event.preventDefault();
      setTimeout(() => { context.close().catch(() => {}); location.assign(link.href); }, 170);
    } catch { /* The normal link still works when audio is unavailable. */ }
  });
})();
