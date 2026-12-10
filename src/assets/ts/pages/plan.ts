import pricing from '../../../data/plans.json';

// 標準selectを残して拡張し、JavaScript無効時もプラン名を確認できるようにする。
export function enhancePlanSelect(select: HTMLSelectElement) {
  const root = select.closest<HTMLElement>('.plan-selector');
  if (!root) return;
  const trigger = root.querySelector<HTMLButtonElement>('[data-plan-trigger]')!;
  const menu = root.querySelector<HTMLElement>('[data-plan-menu]')!;
  const options = [...root.querySelectorAll<HTMLButtonElement>('[data-plan-option]')];
  const name = trigger.querySelector<HTMLElement>('[data-plan-selected-name]')!;
  function reflect() {
    const plan = pricing.plans.find((plan) => plan.id === select.value);
    if (!plan) return;
    name.textContent = plan.selectorLabel;
    trigger.setAttribute(
      'aria-label',
      `${select.dataset.planSelect === 'left' ? '左' : '右'}側のプランを変更：${plan.label}`,
    );
    options.forEach((option) =>
      option.setAttribute('aria-pressed', String(option.dataset.planOption === select.value)),
    );
  }
  function close(restoreFocus = false) {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    root!.classList.remove('is-open');
    if (restoreFocus) trigger.focus();
  }
  function open() {
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    root!.classList.add('is-open');
    (options.find((option) => option.dataset.planOption === select.value) || options[0]).focus();
  }
  trigger.addEventListener('click', () => (menu.hidden ? open() : close()));
  trigger.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      open();
    } else if (event.key === 'Escape') close();
  });
  menu.addEventListener('keydown', (event) => {
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const target =
      event.key === 'ArrowDown'
        ? (index + 1) % options.length
        : event.key === 'ArrowUp'
          ? (index - 1 + options.length) % options.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? options.length - 1
              : -1;
    if (target >= 0) {
      event.preventDefault();
      options[target].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  });
  options.forEach((option) =>
    option.addEventListener('click', () => {
      select.value = option.dataset.planOption!;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      close(true);
    }),
  );
  document.addEventListener('click', (event) => {
    if (!root!.contains(event.target as Node)) close();
  });
  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget as Node | null)) close();
  });
  select.addEventListener('change', reflect);
  reflect();
  root.classList.add('is-enhanced');
  trigger.hidden = false;
}

// PC/SPで同じ表を使い、選択された2プランの値だけを更新する。
export function initPlanComparison() {
  const comparison = document.querySelector<HTMLElement>('[data-plan-comparison]');
  if (!comparison) return;
  document.querySelectorAll<HTMLSelectElement>('[data-plan-select]').forEach((select) => {
    select.addEventListener('change', () => {
      const plan = pricing.plans.find((plan) => plan.id === select.value);
      if (!plan) return;
      select.dataset.featured = String(plan.id === 'standard');
      const side = select.dataset.planSelect!;
      const values: Record<string, string> = plan.values;
      document.getElementById(`plan-${side}-label`)!.textContent = plan.label;
      pricing.rows.forEach((row) => {
        const cell = comparison.querySelector<HTMLElement>(
          `[data-row="${row.key}"] [data-plan-value="${side}"]`,
        )!;
        cell.dataset.featured = String(plan.id === 'standard');
        if (row.key === 'monthly') {
          const [amount, ...notes] = values[row.key].split('\n');
          cell.querySelector('strong')!.textContent = amount;
          cell.querySelector('small')!.textContent = notes.join('\n');
        } else {
          const copy = document.createElement('span');
          values[row.key]
            .split(/(?<=[、・＋])|(?=（)/u)
            .filter(Boolean)
            .forEach((text) => {
              const phrase = document.createElement('span');
              phrase.className = 'plan-phrase';
              phrase.textContent = text;
              copy.append(phrase);
            });
          cell.replaceChildren(copy);
        }
      });
      document.querySelector<HTMLElement>('[data-plan-status]')!.textContent =
        `${document.getElementById('plan-left-label')!.textContent}と${document.getElementById('plan-right-label')!.textContent}を比較しています。`;
    });
    enhancePlanSelect(select);
  });
}
