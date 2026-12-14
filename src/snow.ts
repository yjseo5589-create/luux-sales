// One viewport-sized field, independent of document height and scroll position.
export function mountSnow(canvas: HTMLCanvasElement, still: boolean) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const ctx = context;
  let w = 0, h = 0, frame = 0, last = 0, t = 0, visible = false;
  let x = -1000, y = -1000;
  let seed = 1988;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const flakes = Array.from({length: 240}, (_, i) => {
    const depth = i % 7 ? (i % 3 ? .33 : .6) : 1;
    // Distribute even a small set of flakes over the viewport on narrow screens.
    return {x:(i * .618034 + random() * .07) % 1, y:(i * .414214 + random() * .15) % 1, angle:random() * Math.PI * 2, depth,
      drift: 5 + random() * 12, speed: 12 + depth * (29 + random() * 32),
      radius: .6 + depth * (.9 + random() * 1.15), alpha: .27 + random() * .42};
  });
  // Draw a soft edge once per palette, then reuse the same sprite at three depths.
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 40;
  function tint() {
    const tile = sprite.getContext('2d');
    if (!tile) return;
    const style = getComputedStyle(canvas);
    const light = tile.createRadialGradient(20,20,0,20,20,20);
    light.addColorStop(0,style.color);
    light.addColorStop(.28,style.color);
    light.addColorStop(.52,style.getPropertyValue('--snow-rim').trim());
    light.addColorStop(1,'rgba(210,233,255,0)');
    tile.clearRect(0,0,40,40);
    tile.fillStyle = light;
    tile.fillRect(0,0,40,40);
    paint();
  }
  function paint() {
    if (!w || !h) return;
    ctx.clearRect(0,0,w,h);
    const count = Math.min(flakes.length, Math.max(28, Math.round(Math.sqrt(w * h) / 8)));
    for (let i=0; i<count; i++) {
      const f = flakes[i];
      let a = ((f.x * (w+32) + t * 4 * f.depth) % (w+32)) - 16 + Math.sin(t*.8 + f.angle) * f.drift;
      let b = ((f.y * (h+12) + t * f.speed) % (h+12)) - 6;
      const dx = a - x, dy = b - y;
      const breeze = Math.max(0, 1 - Math.hypot(dx,dy) / 58);
      a += dx * breeze * 1.05;
      b += dy * breeze * .65;
      ctx.globalAlpha = f.alpha * Math.max(0,Math.min(1,(h-b)/Math.min(22,h*.24),(b+2)/Math.min(18,h*.22)));
      const r = f.radius * 1.85;
      ctx.drawImage(sprite,a-r,b-r,r*2,r*2);
    }
    ctx.globalAlpha = 1;
  }
  function tick(time: number) {
    if (time - last >= 1000 / 30 - .5) {
      t += Math.min(.075, (time - last)/1000);
      last = time;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (!still && visible && !document.hidden && w && h) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3000000 / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    paint();
    sync();
  }
  function pointer(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    const bounds = canvas.getBoundingClientRect();
    x = e.clientX - bounds.left;
    y = e.clientY - bounds.top;
  }
  function leave() {x = y = -1000}
  const parent = canvas.parentElement?.parentElement;
  const theme = new MutationObserver(tint);
  theme.observe(document.documentElement, {attributes:true, attributeFilter:['data-appearance']});
  const sizes = new ResizeObserver(resize);
  const viewport = new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; sync()});
  sizes.observe(canvas);
  viewport.observe(canvas);
  document.addEventListener('visibilitychange',sync);
  if (!still) {
    parent?.addEventListener('pointermove',pointer);
    parent?.addEventListener('pointerleave',leave);
  }
  tint();
  resize();
  return () => {
    cancelAnimationFrame(frame);
    theme.disconnect();
    sizes.disconnect();
    viewport.disconnect();
    parent?.removeEventListener('pointermove',pointer);
    parent?.removeEventListener('pointerleave',leave);
    document.removeEventListener('visibilitychange',sync);
  };
}
