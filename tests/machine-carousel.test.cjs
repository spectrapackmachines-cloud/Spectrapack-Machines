const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const componentCode = ts.transpileModule(fs.readFileSync('src/components/home/CategoryHeroCarousel.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;

class Events {
  listeners = new Map();
  addEventListener(name, listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(listener);
  }
  removeEventListener(name, listener) { this.listeners.get(name)?.delete(listener); }
  dispatch(name) { for (const listener of [...(this.listeners.get(name) || [])]) listener(); }
  count() { return [...this.listeners.values()].reduce((sum, listeners) => sum + listeners.size, 0); }
}

const titles = ['Roller Conveyor', 'Belt Conveyor', 'Turntable'];
function* descendants(node) {
  if (Array.isArray(node)) { for (const child of node) yield* descendants(child); }
  else if (node && typeof node === 'object' && node.props) {
    yield node;
    yield* descendants(node.props.children);
  }
}

// The real component runs in its own VM. Window, document and clocks never
// replace host globals; each fixture also verifies its effect cleanup.
function fixture(t, { reduced = false, hasVideo = true } = {}) {
  const timers = new Map();
  let now = 0;
  let timerId = 0;
  let tree;
  let cursor = 0;
  let dirty = false;
  let pending = [];
  const hooks = [];
  const preference = Object.assign(new Events(), { matches: reduced });
  const document = Object.assign(new Events(), { hidden: false });
  const slides = titles.map((title, index) => ({
    id: `machine-video-${index}`, sourceType: 'default', title,
    image: `/machine-${index}.png`, imageAlt: title, categoryName: 'Machines',
    accent: 'Spectra Pack', subtitle: 'Supported product handling', description: 'Original machine configuration',
    quoteHref: '/contact', detailHref: `/products/machine-${index}`, detailLabel: 'View machine',
  }));
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [hooks[index].value, update => {
        const value = typeof update === 'function' ? update(hooks[index].value) : update;
        if (!Object.is(value, hooks[index].value)) { hooks[index].value = value; dirty = true; }
      }];
    },
    useEffect(effect, dependencies) {
      const index = cursor++;
      const previous = hooks[index];
      if (!previous || dependencies.some((value, offset) => !Object.is(value, previous.dependencies[offset]))) {
        pending.push({ index, effect, dependencies });
      }
    },
  };
  const jsx = (type, props, key) => ({ type, props, key });
  const placeholder = () => null;
  const module = { exports: {} };
  vm.runInNewContext(componentCode, {
    module, exports: module.exports,
    require(name) {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: Symbol('Fragment') };
      if (name === 'lucide-react') return Object.fromEntries(['ArrowRight', 'BadgeCheck', 'ChevronLeft', 'ChevronRight', 'Pause', 'Play'].map(icon => [icon, placeholder]));
      if (name === '@/lib/image-utils') return { shouldBypassNextImageOptimization: () => false };
      if (name === '@/lib/machine-videos') return { heroMachineVideo: () => hasVideo ? ({ title: 'Test: Verified full cycle', src: '/test.mp4', poster: '/test.webp' }) : undefined };
      if (name === '@/lib/machine-experience') return { heroReferenceNotice: () => 'Static reference · verified operating video and 360 unavailable.' };
      if (name === '@/components/machines/MachineExplorer' || name === '@/components/machines/HeroMachineImage') return placeholder;
      if (name === '@/components/machines/MachineYouTube') return placeholder;
      if (name === 'next/image' || name === 'next/link' || name === '@/components/machines/MachineMedia') return placeholder;
      if (name.endsWith('.module.css')) return new Proxy({}, { get: (_, key) => key === '__esModule' ? false : key });
      throw new Error(`Unexpected carousel-test import: ${name}`);
    },
    document,
    window: {
      matchMedia: () => preference,
      setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { at: now + delay, callback }); return id; },
      clearTimeout(id) { timers.delete(id); },
      Image: class {},
    },
  }, { filename: 'CategoryHeroCarousel.tsx' });

  function render() {
    let renders = 0;
    do {
      assert(++renders < 20, 'Carousel state should settle');
      dirty = false; cursor = 0; pending = [];
      tree = module.exports.default({ slides });
      for (const { index } of pending) hooks[index]?.cleanup?.();
      for (const { index, effect, dependencies } of pending) {
        hooks[index] = { dependencies, cleanup: effect() };
      }
    } while (dirty);
  }
  function act(callback) { callback(); if (dirty) render(); }
  function find(predicate) {
    const node = [...descendants(tree)].find(predicate);
    assert(node, 'Expected a rendered carousel element');
    return node;
  }
  function click(label) {
    const button = find(node => node.type === 'button' && node.props['aria-label'] === label);
    assert.equal(button.props.type, 'button');
    act(() => button.props.onClick());
  }
  function advance(milliseconds) {
    const target = now + milliseconds;
    let callbacks = 0;
    while (true) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      assert(++callbacks < 1000, 'Fake timers should settle');
      now = next[1].at; timers.delete(next[0]); act(next[1].callback);
    }
    now = target;
  }
  render();
  t.after(() => {
    for (const hook of hooks) hook?.cleanup?.();
    assert.equal(timers.size, 0, 'Unmount clears carousel and preload timers');
    assert.equal(preference.count(), 0, 'Unmount removes motion listeners');
    assert.equal(document.count(), 0, 'Unmount removes document listeners');
  });
  return {
    advance, click, find,
    next() { click('Show next machine'); },
    previous() { click('Show previous machine'); },
    motion(value) { act(() => { preference.matches = value; preference.dispatch('change'); }); },
    hide(value) { act(() => { document.hidden = value; document.dispatch('visibilitychange'); }); },
    focus({ keyboard = false, tagName = 'BUTTON' } = {}) {
      act(() => tree.props.onFocusCapture({ target: { tagName, matches: selector => keyboard && selector === ':focus-visible' } }));
    },
    blur(inside = false) {
      act(() => tree.props.onBlurCapture({ currentTarget: { contains: () => inside }, relatedTarget: inside ? {} : null }));
    },
    hover() { act(() => tree.props.onMouseEnter?.()); },
  };
}

function assertSlide(carousel, index) {
  assert.equal(carousel.find(node => node.type === 'h2').props.children, titles[index]);
  assert.equal(carousel.find(node => node.type === 'article').props['aria-label'], `${titles[index]}, ${index + 1} of 3`);
  const progress = carousel.find(node => node.props.role === 'progressbar');
  assert.equal(progress.props['aria-valuenow'], index + 1);
  assert.equal(progress.props['aria-valuetext'], `${titles[index]}, slide ${index + 1} of 3`);
  const children = carousel.find(node => node.type === 'article').props.children;
  const keys = children.filter(child => child?.key != null).map(child => child.key);
  assert.equal(new Set(keys).size, keys.length, 'Text and media must have distinct sibling keys');
}

test('missing video and all-angle assets show an honest inline static reference without an explorer control', t => {
  const carousel = fixture(t, { hasVideo: false });
  assert(carousel.find(node => node.type === 'p' && String(node.props.children).includes('360 unavailable')));
  assert.throws(() => carousel.find(node => node.props.onOpenChange || node.props.children === 'Explore machine'));
  carousel.advance(15000); assertSlide(carousel, 1);
});

test('carousel advances every full 15 seconds and wraps its rendered machine and labels', t => {
  const carousel = fixture(t);
  assertSlide(carousel, 0);
  carousel.advance(14999); assertSlide(carousel, 0);
  carousel.advance(1); assertSlide(carousel, 1);
  carousel.advance(14999); assertSlide(carousel, 1);
  carousel.advance(1); assertSlide(carousel, 2);
  carousel.advance(15000); assertSlide(carousel, 0);
});

test('manual arrows wrap and give the newly selected machine a fresh 15-second interval', t => {
  const carousel = fixture(t);
  carousel.advance(14000);
  carousel.next(); assertSlide(carousel, 1);
  carousel.advance(1000); assertSlide(carousel, 1); // The old automatic deadline must be cancelled.
  carousel.advance(13999); assertSlide(carousel, 1);
  carousel.advance(1); assertSlide(carousel, 2);
  carousel.next(); assertSlide(carousel, 0);
  carousel.previous(); assertSlide(carousel, 2);
  carousel.advance(14999); assertSlide(carousel, 2);
  carousel.advance(1); assertSlide(carousel, 0);
});

test('manual navigation preserves the arrow controls owner so keyboard focus is not unmounted', t => {
  const carousel = fixture(t);
  const ownerKey = carousel.find(node => node.type === 'article').key;
  assert(ownerKey, 'The active article must have a stable keyed identity');
  carousel.focus({ keyboard: true });
  carousel.next();
  assert.equal(carousel.find(node => node.type === 'article').key, ownerKey);
  carousel.previous();
  assert.equal(carousel.find(node => node.type === 'article').key, ownerKey);
  carousel.advance(30000); assertSlide(carousel, 0);
  carousel.blur(); carousel.advance(15000); assertSlide(carousel, 1);
});

test('explicit Pause suspends automatic changes while arrows remain usable and Resume restarts the delay', t => {
  const carousel = fixture(t);
  carousel.advance(14000);
  carousel.click('Pause featured machine carousel');
  assert.equal(carousel.find(node => node.type === 'button' && node.props['aria-label'] === 'Resume featured machine carousel').props['aria-pressed'], true);
  carousel.advance(60000); assertSlide(carousel, 0);
  carousel.next(); carousel.advance(30000); assertSlide(carousel, 1);
  carousel.click('Resume featured machine carousel');
  carousel.advance(14999); assertSlide(carousel, 1);
  carousel.advance(1); assertSlide(carousel, 2);
});

test('reduced motion and hidden documents suspend automatic changes and restart a full delay when cleared', t => {
  const carousel = fixture(t, { reduced: true });
  carousel.advance(60000); assertSlide(carousel, 0);
  carousel.next(); assertSlide(carousel, 1);
  carousel.motion(false);
  carousel.advance(14999); assertSlide(carousel, 1);
  carousel.advance(1); assertSlide(carousel, 2);
  carousel.motion(true); carousel.advance(60000); assertSlide(carousel, 2);
  carousel.motion(false); carousel.advance(14000);
  carousel.hide(true); carousel.advance(60000); assertSlide(carousel, 2);
  carousel.hide(false); carousel.advance(14999); assertSlide(carousel, 2);
  carousel.advance(1); assertSlide(carousel, 0);
});

test('keyboard focus pauses until focus leaves the carousel, including moves between its controls', t => {
  const carousel = fixture(t);
  carousel.advance(14000); carousel.focus({ keyboard: true });
  carousel.advance(30000); assertSlide(carousel, 0);
  carousel.blur(true); carousel.advance(30000); assertSlide(carousel, 0);
  carousel.blur(); carousel.advance(14999); assertSlide(carousel, 0);
  carousel.advance(1); assertSlide(carousel, 1);
});

test('pointer hover or pointer-focused arrows do not halt automatic changes, but video focus does', t => {
  const carousel = fixture(t);
  carousel.advance(14000); carousel.hover(); carousel.focus();
  carousel.advance(1000); assertSlide(carousel, 1);
  carousel.focus({ tagName: 'VIDEO' }); carousel.advance(30000); assertSlide(carousel, 1);
  carousel.blur(); carousel.advance(14999); assertSlide(carousel, 1);
  carousel.advance(1); assertSlide(carousel, 2);
});
