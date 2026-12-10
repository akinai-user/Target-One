// カードは初期HTMLのまま使い、SPのスクロール位置と操作ボタンを同期する。
export function initCaseSlider() {
  const grid = document.querySelector<HTMLElement>('#case-grid');
  const controls = document.querySelector<HTMLElement>('.case-slider-controls');
  if (!grid || !controls) return;
  const previous = controls.querySelector<HTMLButtonElement>('[data-case-prev]')!;
  const next = controls.querySelector<HTMLButtonElement>('[data-case-next]')!;
  const pages = controls.querySelector<HTMLElement>('.case-slider-pages')!;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let cards: HTMLElement[] = [];
  let buttons: HTMLButtonElement[] = [];
  let current = 0;

  function position(index: number) {
    return Math.max(
      0,
      Math.min(
        cards[index].offsetLeft + cards[index].offsetWidth / 2 - grid!.clientWidth / 2,
        grid!.scrollWidth - grid!.clientWidth,
      ),
    );
  }

  function sync() {
    if (!cards.length) return;
    current = cards.reduce(
      (closest, _, index) =>
        Math.abs(position(index) - grid!.scrollLeft) <
        Math.abs(position(closest) - grid!.scrollLeft)
          ? index
          : closest,
      0,
    );
    previous.disabled = current === 0;
    next.disabled = current === cards.length - 1;
    buttons.forEach((button, index) => {
      if (index === current) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  function goTo(index: number) {
    if (index < 0 || index >= cards.length) return;
    grid!.scrollTo({
      left: position(index),
      behavior: reducedMotion.matches ? 'instant' : 'smooth',
    });
  }

  function rebuild() {
    cards = [...grid!.querySelectorAll<HTMLElement>('.case-card')].filter((card) => !card.hidden);
    buttons = cards.map((card, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'case-slider-page';
      button.setAttribute(
        'aria-label',
        `${index + 1}件目の事例を表示：${card.querySelector('h2, h3')?.textContent?.replace(/\s+/g, '') ?? ''}`,
      );
      button.setAttribute('aria-controls', 'case-grid');
      button.addEventListener('click', () => goTo(index));
      return button;
    });
    pages.replaceChildren(...buttons);
    controls!.hidden = cards.length === 0;
    sync();
  }

  previous.addEventListener('click', () => goTo(current - 1));
  next.addEventListener('click', () => goTo(current + 1));
  grid.addEventListener('scroll', sync, { passive: true });
  grid.addEventListener('casefilterchange', rebuild);
  new ResizeObserver(sync).observe(grid);
  rebuild();
}
