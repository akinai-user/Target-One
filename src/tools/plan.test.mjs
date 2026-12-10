import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
import { environment, renderPage } from '../../build.mjs';

const pricing = JSON.parse(await readFile(new URL('../data/plans.json', import.meta.url), 'utf8'));
const source = await readFile(new URL('../assets/ts/pages/plan.ts', import.meta.url), 'utf8');
const script = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;

test('both comparison selectors update every row for all five plans independently', () => {
  const selects = ['left', 'right'].map((side) => ({
    dataset: { planSelect: side },
    addEventListener(_, callback) {
      this.change = callback;
    },
  }));
  const labels = { 'plan-left-label': {}, 'plan-right-label': {} };
  const status = {};
  const cells = new Map();
  for (const side of ['left', 'right']) {
    for (const row of pricing.rows) {
      const amount = {};
      const note = {};
      cells.set(`[data-row="${row.key}"] [data-plan-value="${side}"]`, {
        amount,
        note,
        dataset: {},
        replaceChildren(...children) {
          this.textContent = children.map((child) => child.textContent).join('');
        },
        querySelector: (selector) => (selector === 'strong' ? amount : note),
      });
    }
  }
  const context = {
    exports: {},
    require: () => pricing,
    document: {
      createElement: () => ({
        textContent: '',
        append(...children) {
          this.textContent += children.map((child) => child.textContent).join('');
        },
      }),
      querySelector: (selector) =>
        selector === '[data-plan-comparison]'
          ? { querySelector: (selector) => cells.get(selector) }
          : status,
      querySelectorAll: () => selects,
      getElementById: (id) => labels[id],
    },
  };
  vm.runInNewContext(script, context);
  context.exports.initPlanComparison();
  for (const select of selects) {
    for (const plan of pricing.plans) {
      select.value = plan.id;
      select.change();
      assert.equal(select.dataset.featured, String(plan.id === 'standard'));
      assert.equal(labels[`plan-${select.dataset.planSelect}-label`].textContent, plan.label);
      for (const row of pricing.rows) {
        const cell = cells.get(
          `[data-row="${row.key}"] [data-plan-value="${select.dataset.planSelect}"]`,
        );
        assert.equal(cell.dataset.featured, String(plan.id === 'standard'));
        const value =
          row.key === 'monthly'
            ? [cell.amount.textContent, cell.note.textContent].filter(Boolean).join('\n')
            : cell.textContent;
        assert.equal(value, plan.values[row.key]);
      }
    }
  }
  assert.match(status.textContent, /丸投げフル代行/);
  selects[0].value = 'light';
  selects[0].change();
  assert.match(labels['plan-right-label'].textContent, /丸投げフル代行/);
  assert.equal(
    cells.get('[data-row="monthly"] [data-plan-value="left"]').amount.textContent,
    '¥18,000',
  );
});

test('initial HTML contains the comparison, all detail sections and inclusions on every viewport', async () => {
  const html = await renderPage('/plan/', environment('production'));
  assert.equal([...html.matchAll(/data-plan-select=/g)].length, 2);
  assert.equal([...html.matchAll(/<option value=/g)].length, 10);
  assert.equal([...html.matchAll(/data-row=/g)].length, 10);
  assert.equal([...html.matchAll(/class="plan-detail"/g)].length, 4);
  assert.doesNotMatch(html, /<details[^>]*class="plan-detail"[^>]*\bopen\b/);
  assert.match(html, /どのプランにも含まれること/);
  assert.match(html, /ダッシュボード/);
  assert.match(html, /初期設定の支援/);
  assert.match(html, /月次アップデート/);
  assert.match(html, /¥180,000/);
  assert.match(html, /¥8,000/);
  assert.match(html, /¥16,000/);
  assert.equal([...html.matchAll(/class="section shared-contact/g)].length, 1);
  assert.doesNotMatch(html, /price-hero-card|table-scroll|wire-final-cta/);
});
