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
    closest: () => null,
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
  assert.equal([...html.matchAll(/data-plan-trigger/g)].length, 2);
  assert.equal([...html.matchAll(/data-plan-option=/g)].length, 10);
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

test('custom plan menu supports selecting, arrow navigation, Escape, outside clicks and leaving focus', () => {
  const doc = {
    activeElement: null,
    events: {},
    addEventListener(name, callback) {
      this.events[name] = callback;
    },
  };
  const node = (extra = {}) => ({
    events: {},
    attributes: {},
    hidden: false,
    addEventListener(name, callback) {
      (this.events[name] ??= []).push(callback);
    },
    fire(name, data = {}) {
      for (const callback of this.events[name] || []) callback({ preventDefault() {}, ...data });
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    focus() {
      doc.activeElement = this;
    },
    ...extra,
  });
  const name = node();
  const trigger = node({ querySelector: () => name });
  const menu = node({ hidden: true });
  const options = pricing.plans.map((plan) => node({ dataset: { planOption: plan.id } }));
  const classes = new Set();
  const root = node({
    querySelector: (selector) => (selector === '[data-plan-trigger]' ? trigger : menu),
    querySelectorAll: () => options,
    contains: (target) => [root, trigger, menu, ...options].includes(target),
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
  });
  const select = node({
    value: 'light',
    dataset: { planSelect: 'left' },
    closest: () => root,
    dispatchEvent(event) {
      this.fire(event.type);
    },
  });
  const context = { exports: {}, require: () => pricing, document: doc, Event };
  vm.runInNewContext(script, context);
  context.exports.enhancePlanSelect(select);
  assert.equal(classes.has('is-enhanced'), true);
  assert.equal(options[0].attributes['aria-pressed'], 'true');
  trigger.fire('click');
  assert.equal(menu.hidden, false);
  assert.equal(doc.activeElement, options[0]);
  menu.fire('keydown', { key: 'ArrowDown' });
  assert.equal(doc.activeElement, options[1]);
  options[1].fire('click');
  assert.equal(select.value, 'standard');
  assert.equal(options[1].attributes['aria-pressed'], 'true');
  assert.equal(options[0].attributes['aria-pressed'], 'false');
  assert.match(name.textContent, /スタンダード/);
  assert.equal(menu.hidden, true);
  assert.equal(doc.activeElement, trigger);
  trigger.fire('keydown', { key: 'ArrowDown' });
  menu.fire('keydown', { key: 'End' });
  assert.equal(doc.activeElement, options.at(-1));
  menu.fire('keydown', { key: 'Home' });
  assert.equal(doc.activeElement, options[0]);
  menu.fire('keydown', { key: 'Escape' });
  assert.equal(menu.hidden, true);
  assert.equal(trigger.attributes['aria-expanded'], 'false');
  assert.equal(doc.activeElement, trigger);
  trigger.fire('click');
  doc.events.click({ target: {} });
  assert.equal(menu.hidden, true);
  trigger.fire('click');
  root.fire('focusout', { relatedTarget: {} });
  assert.equal(menu.hidden, true);
});
