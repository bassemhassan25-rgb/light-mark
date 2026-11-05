(() => {
  'use strict';
  const config = window.BDAA_CONFIG;
  if (!config || document.querySelector('#bdaa-widget')) return;
  const root = document.createElement('aside');root.id='bdaa-widget';root.className='bdaa-widget';root.dir='rtl';root.setAttribute('aria-label','مساعد بصمة الضوء');
  root.innerHTML='<div class="bdaa-character" hidden></div><section class="bdaa-panel" hidden aria-label="محادثة مساعد بصمة الضوء"></section><button type="button" class="bdaa-launch" aria-expanded="false" aria-controls="bdaa-chat"><img alt="" width="29" height="29"><span>اسأل بصمة ضوء</span><span class="bdaa-launch-close" aria-hidden="true">×</span></button>';
  root.querySelector('.bdaa-launch img').src=config.assets+'brand/mark.svg';document.body.append(root);
  const launch = root.querySelector('.bdaa-launch'), panel = root.querySelector('.bdaa-panel'), character = root.querySelector('.bdaa-character');
  panel.id = 'bdaa-chat';
  root.dataset.position = config.position;
  root.dataset.character = String(config.character);
  root.style.setProperty('--bdaa-character-size', `${Math.max(260, Math.min(320, config.characterSize))}px`);
  let chat, loading, chatPromise, open = false, characterStarted = false, observer;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function safeBottom() {
    let occupied = 0;
    for (const bar of document.querySelectorAll('.mobile-contact,[data-bdaa-avoid]')) {
      const style = getComputedStyle(bar), box = bar.getBoundingClientRect();
      if (style.position === 'fixed' && style.display !== 'none' && box.height > 0 && box.bottom >= innerHeight - 2) occupied = Math.max(occupied, innerHeight - box.top);
    }
    root.style.setProperty('--bdaa-bottom', `${Math.max(18, occupied + 14)}px`);
    if (open) startCharacter();
  }
  safeBottom();
  window.addEventListener('resize', safeBottom, { passive: true });
  if (window.ResizeObserver) { observer = new ResizeObserver(safeBottom); document.querySelectorAll('.mobile-contact,[data-bdaa-avoid]').forEach(node => observer.observe(node)); }
  function fallback() {
    character.replaceChildren();
    const img = new Image(); img.src = config.fallbackURL || `${config.assets}models/basmat-photographer-fallback.webp`; img.alt = 'مصور بصمة ضوء — معاينة الشخصية'; img.width = 280; img.height = 368; img.decoding = 'async'; img.loading = 'lazy';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'bdaa-view-3d'; button.textContent = 'عرض 360°'; button.setAttribute('aria-label', 'تحميل المجسم ثلاثي الأبعاد وتدويره'); button.addEventListener('click', () => startCharacter(true));
    character.append(img, button); character.hidden = false;
  }
  if (config.character) fallback();
  function applyAppearance() {
    const path = location.pathname, base = new URL(config.siteBase).pathname;
    const home = path === base || path === base.replace(/\/$/,'') || path === base+'index.html';
    const selected = config.pages.some(item => new URL(item,location.origin).pathname === path);
    const visible = config.enabled && (config.scope === 'all' || home || (config.scope === 'selected' && selected));
    if (!visible && open) setOpen(false);
    root.hidden = !visible;root.dataset.position=config.position;root.dataset.character=String(config.character);
    root.style.setProperty('--bdaa-character-size', Math.max(260,Math.min(320,config.characterSize))+'px');
    if (!config.character) character.hidden=true;
    else if (!characterStarted) fallback();
  }
  applyAppearance();
  const settingsReady = config.endpoint ? fetch(config.endpoint+'config',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(4000)}).then(async response=>{
    if(!response.ok)return;const data=await response.json(),allowed=['enabled','character','scope','pages','greeting','quickQuestions','whatsapp','position','characterSize','autoRotate','modelURL','fallbackURL','retentionDays'];
    if(!data.settings||typeof data.settings!=='object')return;
    for(const key of allowed)if(data.settings[key]!==undefined&&!(key==='modelURL'&&!data.settings[key]))config[key]=data.settings[key];
    applyAppearance();
  }).catch(()=>{}) : Promise.resolve();
  character.addEventListener('bdaa-model-error', () => { characterStarted = false; fallback(); character.querySelector('button').textContent = 'إعادة تحميل 360°'; });
  async function startCharacter(manual = false) {
    if (!config.character || characterStarted || (!manual && (navigator.connection?.saveData || motion.matches))) return;
    if (getComputedStyle(character).display === 'none') return;
    characterStarted = true;
    try {
      const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2');
      if (!gl) throw new Error('WebGL unavailable');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const module = await import(`${config.assets}character.js?v=${config.version}`);
      const controller = await module.createCharacter(character, config, { opened: open, reduced: motion.matches });
      root.addEventListener('bdaa-open-state', event => controller.setOpen(event.detail));
    } catch {
      characterStarted = false; fallback();
      character.querySelector('button').textContent = 'إعادة تحميل 360°';
    }
  }
  function setOpen(value) {
    open = value; root.dataset.open = String(open); panel.hidden = !open;
    launch.setAttribute('aria-expanded', String(open));
    launch.setAttribute('aria-label', open ? 'إغلاق مساعد بصمة الضوء' : 'فتح مساعد بصمة الضوء');
    root.dispatchEvent(new CustomEvent('bdaa-open-state', { detail: open }));
    if (open) startCharacter(); else launch.focus({ preventScroll: true });
  }
  async function toggle() {
    if (open) { setOpen(false); return; }
    await Promise.race([settingsReady,new Promise(resolve=>setTimeout(resolve,800))]);
    if(root.hidden)return;
    setOpen(true);
    if (chat) { chat.focus(); return; }
    panel.setAttribute('aria-busy', 'true'); panel.textContent = 'لحظة… نجهّز المساعد';
    try {
      loading ||= import(`${config.assets}chat.js?v=${config.version}`);
      chatPromise ||= loading.then(module=>module.createChat(panel, config, () => setOpen(false)));
      chat = await chatPromise;
      if (open) chat.focus();
    } catch {
      panel.replaceChildren(); const p = document.createElement('p'); p.textContent = 'تعذر فتح المساعد الآن. تقدر تتواصل معنا على واتساب.';
      const link = document.createElement('a'); link.href = config.whatsapp; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'تواصل على واتساب'; link.className = 'bdaa-action'; panel.append(p, link);
    } finally { panel.removeAttribute('aria-busy'); }
  }
  launch.addEventListener('click', toggle);
  root.addEventListener('keydown', event => { if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); } });
})();
