import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(
  new URL('../assets/ts/components/case-slider.ts', import.meta.url),
  'utf8',
);
const script = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

function setup() {
  const element = () => ({
    events: {},
    attributes: {},
    addEventListener(name, callback) {
      this.events[name] = callback;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
  });
  const cards = Array.from({ length: 6 }, (_, index) => ({
    hidden: false,
    offsetLeft: 25 + index * 316,
    offsetWidth: 300,
    querySelector: () => ({ textContent: `事例${index + 1}` }),
  }));
  const previous = element();
  const next = element();
  const pages = {
    replaceChildren(...children) {
      this.children = children;
    },
  };
  const controls = {
    querySelector: (selector) =>
      ({
        '[data-case-prev]': previous,
        '[data-case-next]': next,
        '.case-slider-pages': pages,
      })[selector],
  };
  const calls = [];
  const grid = Object.assign(element(), {
    scrollLeft: 0,
    clientWidth: 350,
    scrollWidth: 1930,
    querySelectorAll: () => cards,
    scrollTo(options) {
      calls.push(options);
      this.scrollLeft = options.left;
      this.events.scroll();
    },
  });
  const preference = { matches: false };
  let resize;
  const context = {
    exports: {},
    document: {
      querySelector: (selector) => (selector.includes('#case-grid') ? grid : controls),
      createElement: element,
    },
    window: { matchMedia: () => preference },
    ResizeObserver: class {
      constructor(callback) {
        resize = callback;
      }
      observe() {}
    },
  };
  vm.runInNewContext(script, context);
  context.exports.initCaseSlider();
  return { grid, cards, previous, next, pages, calls, preference, resize: () => resize() };
}

test('arrows and pagination center every card, including the first and final slides', () => {
  const app = setup();
  assert.equal(app.pages.children.length, 6);
  assert.equal(app.previous.disabled, true);
  app.next.events.click();
  assert.equal(app.grid.scrollLeft, 316);
  assert.equal(app.pages.children[1].attributes['aria-current'], 'true');
  app.pages.children[5].events.click();
  assert.equal(app.grid.scrollLeft, 1580);
  assert.equal(app.next.disabled, true);
  app.previous.events.click();
  assert.equal(app.grid.scrollLeft, 1264);
  assert.equal(app.next.disabled, false);
});

test('swiping, resizing, filtering, and reduced motion keep controls in sync', () => {
  const app = setup();
  app.grid.scrollLeft = 632;
  app.grid.events.scroll();
  assert.equal(app.pages.children[2].attributes['aria-current'], 'true');
  app.preference.matches = true;
  app.next.events.click();
  assert.equal(app.calls.at(-1).behavior, 'instant');
  app.grid.clientWidth = 400;
  app.grid.scrollLeft = 1530;
  app.resize();
  assert.equal(app.next.disabled, true);
  app.cards.forEach((card, index) => {
    card.hidden = index !== 4;
  });
  app.grid.scrollLeft = 0;
  app.grid.events.casefilterchange();
  assert.equal(app.pages.children.length, 1);
  assert.equal(app.previous.disabled, true);
  assert.equal(app.next.disabled, true);
  assert.equal(app.pages.children[0].attributes['aria-current'], 'true');
});
