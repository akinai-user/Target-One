import pricing from '../../../data/plans.json';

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
  });
}
