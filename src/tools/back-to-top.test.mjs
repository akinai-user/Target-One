import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(
  new URL('../assets/ts/components/back-to-top.ts', import.meta.url),
  'utf8',
);
const script = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

function setup({ scrollY = 0, reduced = false, ctaHeight = 0 } = {}) {
  const classes = new Set();
  const properties = new Map();
  const events = {};
  const frames = [];
  const clicks = {};
  const calls = [];
  const preference = { matches: reduced };
  const button = {
    hidden: true,
    style: { setProperty: (key, value) => properties.set(key, value) },
    classList: { toggle: (name, enabled) => (enabled ? classes.add(name) : classes.delete(name)) },
    addEventListener: (name, handler) => (clicks[name] = handler),
  };
  const cta = { getBoundingClientRect: () => ({ height: ctaHeight }) };
  const document = {
    body: {},
    documentElement: { scrollHeight: 2400 },
    querySelector: (selector) =>
      ({
        '.back-to-top': button,
        '.mobile-cta': cta,
        '.header a[href]': { focus: (options) => calls.push(['focus', options.preventScroll]) },
      })[selector],
  };
  const window = {
    innerHeight: 800,
    scrollY,
    matchMedia: () => preference,
    requestAnimationFrame: (callback) => frames.push(callback),
    addEventListener: (name, handler) => (events[name] = handler),
    scrollTo: (options) => calls.push(['scroll', options.top, options.behavior]),
  };
  let resize;
  const context = {
    exports: {},
    document,
    window,
    ResizeObserver: class {
      constructor(callback) {
        resize = callback;
      }
      observe() {}
    },
  };
  vm.runInNewContext(script, context);
  context.exports.initBackToTop();
  return {
    button,
    classes,
    properties,
    events,
    frames,
    clicks,
    calls,
    preference,
    document,
    window,
    resize: () => resize(),
    setCtaHeight: (height) => (ctaHeight = height),
    flush: () => {
      while (frames.length) frames.shift()();
    },
  };
}

test('button appears after scrolling, tracks reading position, and hides at the top', () => {
  const app = setup();
  assert.equal(app.button.hidden, false);
  assert.equal(app.classes.has('is-visible'), false);
  app.window.scrollY = 800;
  app.events.scroll();
  app.flush();
  assert.equal(app.classes.has('is-visible'), true);
  assert.equal(app.properties.get('--back-to-top-progress'), '50');
  app.window.scrollY = 1700;
  app.events.scroll();
  app.flush();
  assert.equal(app.properties.get('--back-to-top-progress'), '100');
  app.window.scrollY = 0;
  app.events.scroll();
  app.flush();
  assert.equal(app.classes.has('is-visible'), false);
});

test('restored scroll position is reflected immediately and short pages stay hidden', () => {
  const app = setup({ scrollY: 600 });
  assert.equal(app.classes.has('is-visible'), true);
  app.document.documentElement.scrollHeight = 800;
  app.resize();
  app.flush();
  assert.equal(app.classes.has('is-visible'), false);
  assert.equal(app.properties.get('--back-to-top-progress'), '0');
});

test('CTA resizing updates clearance and repeated scroll events share one frame', () => {
  const app = setup({ ctaHeight: 78 });
  assert.equal(app.properties.get('--back-to-top-cta-height'), '78px');
  app.setCtaHeight(96);
  app.resize();
  app.events.scroll();
  app.events.resize();
  assert.equal(app.frames.length, 1);
  app.flush();
  assert.equal(app.properties.get('--back-to-top-cta-height'), '96px');
});

test('activation restores header focus and respects changes to reduced motion', () => {
  const app = setup({ scrollY: 800 });
  app.clicks.click();
  assert.deepEqual(app.calls, [
    ['focus', true],
    ['scroll', 0, 'smooth'],
  ]);
  app.preference.matches = true;
  app.clicks.click();
  assert.deepEqual(app.calls.at(-1), ['scroll', 0, 'instant']);
});
