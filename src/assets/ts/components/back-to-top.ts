// スクロール位置を外周リングに反映し、固定CTAの実寸に合わせて配置する。
export function initBackToTop() {
  const button = document.querySelector<HTMLButtonElement>('.back-to-top');
  if (!button) return;

  const cta = document.querySelector<HTMLElement>('.mobile-cta');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let framePending = false;

  const update = () => {
    framePending = false;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    button.style.setProperty('--back-to-top-progress', String(progress * 100));
    button.style.setProperty(
      '--back-to-top-cta-height',
      `${cta?.getBoundingClientRect().height ?? 0}px`,
    );
    button.classList.toggle('is-visible', window.scrollY > 280 && scrollable > 0);
  };
  const scheduleUpdate = () => {
    if (framePending) return;
    framePending = true;
    window.requestAnimationFrame(update);
  };

  button.addEventListener('click', () => {
    // 戻ったあと、キーボード操作もヘッダーから続けられるようにする。
    document.querySelector<HTMLElement>('.header a[href]')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  });
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('pageshow', scheduleUpdate);
  const observer = new ResizeObserver(scheduleUpdate);
  observer.observe(document.body);
  if (cta) observer.observe(cta);
  button.hidden = false;
  update();
}
