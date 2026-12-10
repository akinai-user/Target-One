// 一覧ページの絞り込みと追加表示。選択カテゴリはURLにも反映し、再表示時に復元する。
export function initFilter() {
  const filters = [...document.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  if (filters.length) {
    const cards = [...document.querySelectorAll<HTMLElement>('.card[data-category]')].filter(
      (card) => card.dataset.category,
    );
    const grid = cards[0]?.parentElement;
    const empty = document.createElement('p');
    empty.className = 'empty-results';
    empty.textContent = 'このカテゴリのコンテンツは現在準備中です。';
    empty.hidden = true;
    grid?.after(empty);
    function applyFilter(category: string | null | undefined) {
      let count = 0;
      cards.forEach((card) => {
        card.hidden = category !== 'すべて' && card.dataset.category !== category;
        if (!card.hidden) count++;
      });
      filters.forEach((button) => {
        const selected = button.dataset.filter === category;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      empty.hidden = count !== 0;
      if (grid) {
        grid.setAttribute('aria-live', 'polite');
        // SPの横スライダーは、絞り込み後の最初のカードから表示する。
        grid.scrollLeft = 0;
        grid.dispatchEvent(new Event('casefilterchange'));
      }
    }
    filters.forEach((button) =>
      button.addEventListener('click', () => {
        applyFilter(button.dataset.filter);
        const url = new URL(location.href);
        if (button.dataset.filter === 'すべて') url.searchParams.delete('category');
        else url.searchParams.set('category', button.dataset.filter!);
        history.replaceState(null, '', url);
      }),
    );
    const category = new URLSearchParams(location.search).get('category');
    if (filters.some((button) => button.dataset.filter === category)) applyFilter(category);
  }
  document.querySelectorAll<HTMLElement>('.more-button').forEach((button) =>
    button.addEventListener('click', () => {
      button.hidden = true;
      (button.nextElementSibling as HTMLElement).hidden = false;
    }),
  );
}
