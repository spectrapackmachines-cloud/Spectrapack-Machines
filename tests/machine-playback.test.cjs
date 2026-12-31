const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const componentCode = ts.transpileModule(fs.readFileSync('src/components/machines/MachineMedia.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;

test('illustrations attempt sound first and retry muted when autoplay is blocked', async () => {
  const media = fixture();
  media.render({sound: true, video: {src: '/example.mp4', illustration: true}});
  media.element.muted = false;
  media.element.rejectNextPlay = true;
  media.enter();
  await Promise.resolve();
  media.flush();
  assert.equal(media.element.plays, 2);
  assert.equal(media.element.muted, true);
  assert.equal(media.element.paused, false);
  media.unmount();
});

test('barely visible cards do not start a video download', () => {
  const media = fixture();
  media.enter(true, 0.1);
  assert.equal(media.element.plays, 0);
  media.enter(true, 0.5);
  assert.equal(media.element.plays, 1);
  media.enter(true, 0.1);
  assert(media.element.paused);
  media.unmount();
});

class Events {
  listeners = new Map();
  addEventListener(name, listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(listener);
  }
  removeEventListener(name, listener) { this.listeners.get(name)?.delete(listener); }
  dispatch(name) { for (const listener of this.listeners.get(name) || []) listener(); }
}

// Run the actual component's hooks against queued media events. No clip is
// enabled in the production manifest, and no browser or new dependency is needed.
function fixture({ autoPlay = true, paused = false, reduced = false, saveData = false } = {}) {
  const queue = [];
  const element = new Events();
  Object.assign(element, {
    paused: true,
    plays: 0,
    rejectNextPlay: false,
    play() {
      this.plays += 1;
      if (this.rejectNextPlay) {
        this.rejectNextPlay = false;
        return Promise.reject(Object.assign(new Error('Autoplay was blocked'), {name: 'NotAllowedError'}));
      }
      if (this.paused) { this.paused = false; queue.push(() => this.dispatch('play')); }
      return Promise.resolve();
    },
    pause() {
      if (!this.paused) { this.paused = true; queue.push(() => this.dispatch('pause')); }
    },
  });
  const preference = Object.assign(new Events(), { matches: reduced });
  const connection = Object.assign(new Events(), { saveData });
  const document = Object.assign(new Events(), { hidden: false });
  const observers = new Set();
  const hooks = [];
  let cursor = 0;
  let pendingEffects = [];
  let props = {
    title: 'Test machine', image: '/test-image.png', autoPlay, paused,
    video: { src: '/videos/machines/test-machine.mp4', poster: '/images/machine-videos/test-machine.webp' },
  };
  const react = {
    useRef(initial) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { current: initial };
      return hooks[index];
    },
    useState(initial) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { value: initial };
      return [hooks[index].value, value => { hooks[index].value = value; }];
    },
    useEffect(effect, dependencies) {
      const index = cursor++;
      const previous = hooks[index];
      if (!previous || dependencies.some((value, offset) => !Object.is(value, previous.dependencies[offset]))) {
        pendingEffects.push({ index, effect, dependencies });
      }
    },
  };
  const jsx = (type, attributes) => {
    if (type === 'video') attributes.ref.current = element;
    return { type, props: attributes };
  };
  const module = { exports: {} };
  const context = {
    module, exports: module.exports,
    require(name) {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === '@/lib/image-utils') return { shouldBypassNextImageOptimization: () => false };
      if (name === '@/lib/machine-experience') return { referenceImageViewBox: () => undefined };
      if (name === 'next/image' || name.endsWith('.module.css')) return {};
      throw new Error(`Unexpected playback-test import: ${name}`);
    },
    window: { matchMedia: () => preference }, navigator: { connection }, document,
    IntersectionObserver: class {
      constructor(callback) { this.callback = callback; }
      observe() { observers.add(this); }
      disconnect() { observers.delete(this); }
    },
  };
  vm.runInNewContext(componentCode, context, { filename: 'MachineMedia.tsx' });
  function render(changes = {}) {
    props = { ...props, ...changes };
    cursor = 0;
    pendingEffects = [];
    module.exports.default(props);
    for (const { index } of pendingEffects) hooks[index]?.cleanup?.();
    for (const { index, effect, dependencies } of pendingEffects) hooks[index] = { dependencies, cleanup: effect() };
  }
  function flush() {
    let events = 0;
    while (queue.length) {
      assert(++events < 100, 'Playback events should settle');
      queue.shift()();
    }
  }
  render();
  return {
    element, render, flush,
    enter(inView = true, intersectionRatio = inView ? 1 : 0) { for (const observer of observers) observer.callback([{ isIntersecting: inView, intersectionRatio }]); flush(); },
    hide(hidden = true) { document.hidden = hidden; document.dispatch('visibilitychange'); flush(); },
    motion(value) { preference.matches = value; preference.dispatch('change'); flush(); },
    dataSaving(value) { connection.saveData = value; connection.dispatch('change'); flush(); },
    play() { void element.play(); flush(); },
    pause() { element.pause(); flush(); },
    unmount() { for (const hook of hooks) hook?.cleanup?.(); flush(); },
  };
}

test('native Pause stays paused across viewport and document visibility changes', () => {
  const media = fixture();
  media.enter();
  assert.equal(media.element.paused, false);
  media.pause();
  media.enter(false); media.enter();
  media.hide(); media.hide(false);
  assert.equal(media.element.paused, true);
  assert.equal(media.element.plays, 1);
  media.play();
  assert.equal(media.element.paused, false);
  media.unmount();
});

test('manual product playback resumes after temporary off-screen or hidden-tab pauses', () => {
  const media = fixture({ autoPlay: false });
  media.enter();
  assert.equal(media.element.plays, 0);
  media.play();
  media.enter(false);
  assert.equal(media.element.paused, true);
  media.enter();
  assert.equal(media.element.paused, false);
  media.hide();
  assert.equal(media.element.paused, true);
  media.hide(false);
  assert.equal(media.element.paused, false);
  media.unmount();
});

test('global pause suspends playback and cannot be bypassed with native Play', () => {
  const media = fixture();
  media.enter();
  media.render({ paused: true }); media.flush();
  assert.equal(media.element.paused, true);
  media.play();
  assert.equal(media.element.paused, true);
  media.render({ paused: false }); media.flush();
  assert.equal(media.element.paused, false);
  media.pause();
  media.render({ paused: true }); media.render({ paused: false }); media.flush();
  assert.equal(media.element.paused, true);
  media.unmount();
});

test('reduced motion and data saving prevent autoplay while allowing explicit playback', () => {
  for (const preference of [{ reduced: true }, { saveData: true }]) {
    const media = fixture(preference);
    media.enter();
    assert.equal(media.element.plays, 0);
    media.play();
    assert.equal(media.element.paused, false);
    media.enter(false); media.enter();
    assert.equal(media.element.paused, false);
    media.unmount();
  }
  const media = fixture();
  media.enter();
  media.motion(true);
  assert.equal(media.element.paused, true);
  media.motion(false);
  assert.equal(media.element.paused, false);
  media.dataSaving(true);
  assert.equal(media.element.paused, true);
  media.dataSaving(false);
  assert.equal(media.element.paused, false);
  media.play();
  media.pause(); media.play(); // Explicit play now overrides autoplay preferences.
  media.motion(true); media.dataSaving(true);
  assert.equal(media.element.paused, false);
  media.unmount();
});

test('a blocked autoplay attempt does not consume the next explicit Play event', async () => {
  const media = fixture();
  media.element.rejectNextPlay = true;
  media.enter();
  await Promise.resolve();
  assert.equal(media.element.paused, true);
  media.play();
  media.motion(true);
  assert.equal(media.element.paused, false);
  media.unmount();
});

test('queued playback events preserve a native pause made during viewport changes', () => {
  const media = fixture();
  media.enter();
  media.element.pause(); // Native event has not reached the component yet.
  media.enter(false); media.enter();
  assert.equal(media.element.paused, true);
  media.unmount();
});

test('switching the clip resets the previous clip pause intent', () => {
  const media = fixture();
  media.enter(); media.pause();
  media.render({ video: { src: '/videos/machines/another-machine.mp4', poster: '/images/machine-videos/another-machine.webp' } });
  media.enter();
  assert.equal(media.element.paused, false);
  media.unmount();
});
