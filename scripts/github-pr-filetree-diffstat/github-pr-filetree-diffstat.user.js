// ==UserScript==
// @name         GitHub PR File Tree Diff Stats
// @namespace    aska.github.pr.filetree.diffstat
// @version      1.0.0
// @description  Show per-file additions and deletions in GitHub PRs and display totals excluding generated files.
// @author       Aska
// @match        https://github.com/*/*/pull/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const DEFAULT_IGNORE_PATTERNS = [
    'package-lock.json', '**/package-lock.json',
    'yarn.lock', '**/yarn.lock',
    'pnpm-lock.yaml', '**/pnpm-lock.yaml',
    'composer.lock', '**/composer.lock',
    'Gemfile.lock', '**/Gemfile.lock',
    'Cargo.lock', '**/Cargo.lock',
    'poetry.lock', '**/poetry.lock',
    'go.sum', '**/go.sum',
    '*.min.js', '*.min.css', '*.map',
    '**/dist/**', '**/build/**', '**/vendor/**', '**/*.snap',
  ];
  const STORAGE_KEY = 'ignorePatterns_v1';
  const BADGE_CLASS = 'gm-diffstat-badge';
  const SUMMARY_ID = 'gm-realistic-diffstat-summary';
  const ZERO_WIDTH_RE = /[\u200b-\u200f\u202a-\u202e\ufeff]/g;
  const renderedBadges = new WeakMap();
  const renderedSummaries = new WeakMap();

  function loadIgnorePatterns() {
    try {
      const raw = GM_getValue(STORAGE_KEY, null);
      if (Array.isArray(raw) && raw.length) return raw;
    } catch {
      // Use the default rules if the GM API is unavailable.
    }
    return DEFAULT_IGNORE_PATTERNS.slice();
  }

  function saveIgnorePatterns(patterns) {
    try {
      GM_setValue(STORAGE_KEY, patterns);
    } catch {
      // The new rules still apply to this page if the GM API is unavailable.
    }
  }

  function globToRegExp(glob) {
    let re = '';
    for (let i = 0; i < glob.length; i++) {
      const c = glob[i];
      if (c === '*' && glob[i + 1] === '*') {
        re += '.*';
        i++;
      } else if (c === '*') {
        re += '[^/]*';
      } else {
        re += c.replace(/[.?+^${}()|[\]\\]/g, '\\$&');
      }
    }
    return new RegExp('^' + re + '$', 'i');
  }

  function buildRegexes(patterns) {
    return patterns.map((pattern) => {
      const trimmed = pattern.trim();
      return {
        re: globToRegExp(trimmed),
        matchBasenameOnly: !trimmed.includes('/'),
      };
    });
  }

  let ignorePatterns = loadIgnorePatterns();
  let ignoreRegexes = buildRegexes(ignorePatterns);

  function isIgnored(path) {
    const basename = path.slice(path.lastIndexOf('/') + 1);
    return ignoreRegexes.some(({ re, matchBasenameOnly }) =>
      re.test(matchBasenameOnly ? basename : path)
    );
  }

  function parseCount(str) {
    const n = parseInt((str || '').replace(/[^\d]/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
  }

  function collectFileStats() {
    const stats = new Map();
    const headers = document.querySelectorAll('[class*="file-header" i]');

    headers.forEach((header) => {
      const codeEl = header.querySelector(
        'h3[class*="file-name" i] code, [class*="file-path" i] code, [class*="file-name" i] a code'
      );
      if (!codeEl) return;
      const path = codeEl.textContent.replace(ZERO_WIDTH_RE, '').trim();
      if (!path) return;

      const srOnly = Array.from(header.querySelectorAll('[class~="sr-only"]')).find((el) =>
        /lines changed/i.test(el.textContent)
      );
      const counts = srOnly?.textContent.match(
        /Lines changed:\s*([\d,]+)\s*additions?\s*&\s*([\d,]+)\s*deletions?/i
      );

      let add = 0;
      let del = 0;
      if (counts) {
        add = parseCount(counts[1]);
        del = parseCount(counts[2]);
      } else {
        const addEl = header.querySelector('[class*="fgColor-success" i][class*="text-bold" i]');
        const delEl = header.querySelector('[class*="fgColor-danger" i][class*="text-bold" i]');
        add = parseCount(addEl?.textContent);
        del = parseCount(delEl?.textContent);
      }

      stats.set(path, { add, del });
    });

    return stats;
  }

  function renderTreeBadges(stats) {
    const rows = document.querySelectorAll('li[role="treeitem"][id]');
    rows.forEach((row) => {
      const path = row.id;
      const stat = stats.get(path);
      const content = row.querySelector(
        ':scope > div[class*="TreeViewItemContent"], :scope > div[class*="item-content"]'
      ) || row.querySelector('div[class*="item-content" i]');
      if (!content) return;

      let badge = content.querySelector(`:scope > .${BADGE_CLASS}`);
      if (!stat) {
        badge?.remove();
        return;
      }

      const ignored = isIgnored(path);
      const state = `${stat.add}|${stat.del}|${ignored}`;
      if (badge && renderedBadges.get(badge) === state) return;

      if (!badge) {
        badge = document.createElement('span');
        badge.className = BADGE_CLASS;
        badge.style.marginLeft = 'auto';
        badge.style.paddingLeft = '6px';
        badge.style.flexShrink = '0';
        badge.style.fontSize = '11px';
        badge.style.whiteSpace = 'nowrap';
        content.appendChild(badge);
      }

      badge.title = ignored
        ? `${stat.add} added, ${stat.del} deleted (excluded from totals)`
        : `${stat.add} added, ${stat.del} deleted`;
      badge.style.opacity = ignored ? '0.5' : '1';

      const parts = [];
      if (stat.add > 0) {
        parts.push(`<span class="fgColor-success text-bold">+${stat.add}</span>`);
      }
      if (stat.del > 0) {
        parts.push(`<span class="fgColor-danger text-bold">-${stat.del}</span>`);
      }
      badge.innerHTML = parts.length ? parts.join(' ') : '±0';
      renderedBadges.set(badge, state);
    });
  }

  function renderSummary(stats) {
    const filterInput = document.querySelector('input[placeholder*="Filter files" i]');
    const filterRow = filterInput?.closest('div');
    const anchor = filterRow?.parentElement;
    if (!anchor) return;

    let totalAdd = 0;
    let totalDel = 0;
    let countedFiles = 0;
    let ignoredFiles = 0;
    let ignoredAdd = 0;
    let ignoredDel = 0;

    stats.forEach((stat, path) => {
      if (isIgnored(path)) {
        ignoredFiles++;
        ignoredAdd += stat.add;
        ignoredDel += stat.del;
      } else {
        countedFiles++;
        totalAdd += stat.add;
        totalDel += stat.del;
      }
    });

    let summary = document.getElementById(SUMMARY_ID);
    if (!summary) {
      summary = document.createElement('div');
      summary.id = SUMMARY_ID;
      summary.style.fontSize = '12px';
      summary.style.padding = '6px 8px';
      summary.style.marginBottom = '6px';
      summary.style.border = '1px solid var(--borderColor-default, #d0d7de)';
      summary.style.borderRadius = '6px';
      summary.style.lineHeight = '1.6';
    }
    if (summary.parentElement !== anchor || summary.nextElementSibling !== filterRow) {
      anchor.insertBefore(summary, filterRow);
    }

    const parts = [
      '<strong>Line changes</strong> (excluding generated files)',
      `<span class="fgColor-success text-bold">+${totalAdd.toLocaleString()}</span> ` +
        `<span class="fgColor-danger text-bold">-${totalDel.toLocaleString()}</span>`,
      `<span class="fgColor-muted">(${countedFiles} ${countedFiles === 1 ? 'file' : 'files'} counted)</span>`,
    ];
    if (ignoredFiles > 0) {
      parts.push(
        `<br><span class="fgColor-muted">Excluded ${ignoredFiles} ${ignoredFiles === 1 ? 'file' : 'files'}: ` +
          `+${ignoredAdd.toLocaleString()} -${ignoredDel.toLocaleString()}</span>`
      );
    }

    const markup = parts.join(' ');
    if (renderedSummaries.get(summary) !== markup) {
      summary.innerHTML = markup;
      renderedSummaries.set(summary, markup);
    }
  }

  function update() {
    const stats = collectFileStats();
    if (!stats.size) return;
    renderTreeBadges(stats);
    renderSummary(stats);
  }

  let scheduled = false;
  function scheduleUpdate(immediate) {
    if (immediate) {
      update();
      return;
    }
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      update();
    }, 300);
  }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Configure file exclusions', () => {
      const input = window.prompt(
        'Enter comma-separated patterns for files to exclude from totals.\n* matches within a path segment. ** can match across directories.',
        ignorePatterns.join(', ')
      );
      if (input === null) return;
      const next = input.split(',').map((pattern) => pattern.trim()).filter(Boolean);
      ignorePatterns = next.length ? next : DEFAULT_IGNORE_PATTERNS.slice();
      ignoreRegexes = buildRegexes(ignorePatterns);
      saveIgnorePatterns(ignorePatterns);
      scheduleUpdate(true);
    });
  }

  const observer = new MutationObserver(() => scheduleUpdate(false));
  observer.observe(document.body, { childList: true, subtree: true });

  // Run on all PR tabs to handle soft navigation from Conversation to Files changed.
  ['turbo:load', 'pjax:end', 'soft-nav:end'].forEach((event) => {
    document.addEventListener(event, () => scheduleUpdate(true));
  });

  let lastHref = location.href;
  function onLocationMaybeChanged() {
    if (location.href !== lastHref) {
      lastHref = location.href;
      scheduleUpdate(true);
    }
  }
  ['pushState', 'replaceState'].forEach((method) => {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      onLocationMaybeChanged();
      return result;
    };
  });
  window.addEventListener('popstate', onLocationMaybeChanged);

  scheduleUpdate(true);
})();
