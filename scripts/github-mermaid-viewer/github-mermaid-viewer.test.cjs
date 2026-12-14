const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, 'github-mermaid-viewer.user.js'), 'utf8');
const app = script.slice(script.indexOf('/* ====================== 以下是本 script 的邏輯'));

test('userscript metadata excludes Gist', () => {
  const header = script.slice(0, script.indexOf('// ==/UserScript=='));
  const matches = [...header.matchAll(/^\/\/ @match\s+(.+)$/gm)].map(match => match[1]);
  assert.deepEqual(matches, ['https://github.com/*']);
});

test('standalone script includes the third-party notices', () => {
  const notices = fs.readFileSync(path.join(__dirname, 'THIRD-PARTY-NOTICES.md'), 'utf8');
  const marker = '\n/*\n# Third-party notices\n';
  const index = script.indexOf(marker);
  assert.notEqual(index, -1);
  assert.equal(script.slice(index), `\n/*\n${notices.replaceAll('*/', '* /')}\n*/\n`);
});

function createPage(pathname) {
  const location = { pathname };
  const listeners = new Map();
  const timers = [];
  const bars = [];
  let observer;
  let styles = 0;
  const block = {
    previousElementSibling: null,
    matches: () => false,
    before(bar) {
      bars.push(bar);
      this.previousElementSibling = bar;
    },
  };
  const document = {
    documentElement: {},
    addEventListener(name, callback) { listeners.set(name, callback); },
    querySelectorAll(selector) { return selector === '.mmv-bar' ? [...bars] : [block]; },
    createElement() {
      return {
        className: '',
        classList: { contains(name) { return name === 'mmv-bar'; } },
        addEventListener() {},
        appendChild() {},
        remove() {
          bars.splice(bars.indexOf(this), 1);
          if (block.previousElementSibling === this) block.previousElementSibling = null;
        },
      };
    },
  };
  const context = {
    document,
    location,
    GM_addStyle() { styles++; },
    MutationObserver: class {
      constructor(callback) { observer = callback; }
      observe() {}
    },
    setTimeout(callback) { timers.push(callback); },
  };
  vm.runInNewContext(app, context);
  return {
    location,
    bars,
    get styles() { return styles; },
    emit(name) { listeners.get(name)(); },
    mutate() { observer(); },
    flush() { while (timers.length) timers.shift()(); },
  };
}

test('only individual issues and pull requests, including subpages, get controls', () => {
  for (const pathname of [
    '/owner/repo/issues/1',
    '/owner/repo/issues/123',
    '/owner/repo/pull/42',
    '/owner/repo/pull/42/files',
    '/owner/repo/issues/12/timeline',
  ]) {
    const page = createPage(pathname);
    assert.equal(page.bars.length, 1, pathname);
    assert.equal(page.styles, 1, pathname);
  }
  for (const pathname of [
    '/owner/repo/issues',
    '/owner/repo/issues/new',
    '/owner/repo/pulls',
    '/owner/repo/pull/new',
    '/owner/repo/pull/0',
    '/owner/repo/pull/12abc',
    '/owner/repo/commit/123',
    '/owner/repo/discussions/12',
  ]) {
    const page = createPage(pathname);
    assert.equal(page.bars.length, 0, pathname);
    assert.equal(page.styles, 0, pathname);
  }
});

test('soft navigation and mutations add and remove controls without duplicates', () => {
  const page = createPage('/owner/repo/issues');
  page.location.pathname = '/owner/repo/issues/5';
  page.emit('soft-nav:end');
  page.mutate();
  page.flush();
  assert.equal(page.bars.length, 1);
  page.mutate();
  page.flush();
  assert.equal(page.bars.length, 1);
  page.location.pathname = '/owner/repo/pulls';
  page.emit('turbo:load');
  page.flush();
  assert.equal(page.bars.length, 0);
  page.location.pathname = '/owner/repo/pull/7/files';
  page.emit('pjax:end');
  page.flush();
  assert.equal(page.bars.length, 1);
  assert.equal(page.styles, 1);
});
