export async function createCharacter(container, config, initial) {
  window.ModelViewerElement ||= {};
  window.ModelViewerElement.dracoDecoderLocation = `${config.assets}vendor/draco/`;
  await import(`${config.assets}vendor/model-viewer.min.js`);
  await customElements.whenDefined('model-viewer');
  const ModelViewer = customElements.get('model-viewer');
  ModelViewer.dracoDecoderLocation = `${config.assets}vendor/draco/`;
  const viewer = document.createElement('model-viewer');
  // The WebGL renderer's absolutely positioned canvas must use LTR anchoring.
  // Its scaled canvas can otherwise be clipped entirely by an RTL container.
  viewer.setAttribute('dir', 'ltr');
  viewer.setAttribute('alt', 'مصور بصمة ضوء بشعار الاستوديو وكاميرا Canon؛ مجسم ثلاثي الأبعاد يمكن تدويره بالسحب');
  viewer.setAttribute('camera-controls', ''); viewer.setAttribute('disable-zoom', ''); viewer.setAttribute('disable-pan', ''); viewer.setAttribute('interaction-prompt', 'none');
  viewer.setAttribute('touch-action', 'pan-y'); viewer.setAttribute('shadow-intensity', '.45'); viewer.setAttribute('exposure', '1.15');
  viewer.setAttribute('camera-orbit', '-15deg 82deg auto'); viewer.setAttribute('field-of-view', '28deg'); viewer.setAttribute('camera-target', '0m 0.95m 0m');
  viewer.setAttribute('poster', config.fallbackURL || `${config.assets}models/basmat-photographer-fallback.webp`);
  viewer.src = config.modelURL;
  const hint = document.createElement('span'); hint.className = 'bdaa-model-hint'; hint.textContent = 'اسحب لتدوير الشخصية';
  const flash = document.createElement('span'); flash.className = 'bdaa-camera-flash'; flash.setAttribute('aria-hidden', 'true');
  container.replaceChildren(viewer, hint, flash);
  let loaded = false, opened = initial.opened, greeted = false, turning = false, frame, greetingTimer, flashTimer, animationStart, accumulated = 0, orbitCanceled = false;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const idle = () => { if (!document.hidden && opened && !motion.matches && viewer.availableAnimations.includes('Idle')) { viewer.animationName = 'Idle'; viewer.play(); } else viewer.pause(); };
  function stopOrbit() { cancelAnimationFrame(frame); turning = false; }
  function startOrbit() {
    if (orbitCanceled || motion.matches || !opened || !config.autoRotate || document.hidden) return;
    turning = true; animationStart = performance.now();
    const tick = now => {
      if (!turning || document.hidden || !opened || motion.matches) return;
      const elapsed = accumulated + now - animationStart, progress = Math.min(1, elapsed / 7200);
      const smooth = progress * progress * (3 - 2 * progress);
      viewer.cameraOrbit = `${-15 + 360 * smooth}deg 82deg auto`;
      if (progress < 1) frame = requestAnimationFrame(tick); else { turning = false; orbitCanceled = true; }
    };
    frame = requestAnimationFrame(tick);
  }
  function greet() {
    if (!loaded || !opened || motion.matches || greeted || document.hidden) { idle(); return; }
    greeted = true;
    if (viewer.availableAnimations.includes('Greeting')) { viewer.animationName = 'Greeting'; viewer.play({ repetitions: 1 }); greetingTimer = setTimeout(idle, 6200); }
    else idle();
    flashTimer = setTimeout(() => { if (!document.hidden && opened && !motion.matches) { flash.classList.add('is-flashing'); setTimeout(() => flash.classList.remove('is-flashing'), 160); } }, 4750);
    startOrbit();
  }
  viewer.addEventListener('load', () => { loaded = true; container.dataset.loaded = 'true'; greet(); });
  viewer.addEventListener('error', () => { stopOrbit(); clearTimeout(greetingTimer); clearTimeout(flashTimer); container.dispatchEvent(new CustomEvent('bdaa-model-error')); });
  viewer.addEventListener('camera-change', event => { if (event.detail.source === 'user-interaction') { orbitCanceled = true; stopOrbit(); } });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (turning) accumulated += performance.now() - animationStart; stopOrbit(); viewer.pause(); clearTimeout(flashTimer); }
    else if (opened) { if (greeted) idle(); else greet(); if (accumulated && !orbitCanceled) startOrbit(); }
  });
  motion.addEventListener('change', () => { if (motion.matches) { stopOrbit(); viewer.pause(); clearTimeout(flashTimer); } else if (opened) { greet(); } });
  return {
    setOpen(value) {
      opened = value;
      if (!opened) { if (turning) accumulated += performance.now() - animationStart; stopOrbit(); clearTimeout(flashTimer); viewer.pause(); }
      else { greet(); if (accumulated && !orbitCanceled) startOrbit(); }
    },
  };
}
