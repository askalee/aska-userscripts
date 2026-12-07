// ==UserScript==
// @name         GitHub Billing - Included Usage Forecast
// @namespace    https://github.com/
// @version      1.0.0
// @description  Estimate Compute usage at the end of the billing period and warn when it approaches or exceeds the included amount.
// @author       you
// @match        https://github.com/settings/billing*
// @match        https://github.com/organizations/*/settings/billing*
// @match        https://github.com/enterprises/*/settings/billing*
// @run-at       document-idle
// @grant        GM_addStyle
// ==/UserScript==

(function () {
  'use strict';

  const MARKER_CLASS = 'gm-usage-forecast-line';
  const USAGE_RE = /^\$\s*([\d,]+(?:\.\d+)?)\s*used\s*\/\s*\$\s*([\d,]+(?:\.\d+)?)\s*included$/i;
  // Example: "Gross metered usage for December 1 - December 31, 2026."
  const PERIOD_RE = /for\s+([A-Za-z]+)\s+(\d{1,2})\s*-\s*([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\./;

  GM_addStyle(`
    .${MARKER_CLASS} {
      display: block;
      margin-top: 4px;
      font-size: 12px;
      font-weight: 600;
    }
    .${MARKER_CLASS}[data-level="ok"] {
      color: var(--fgColor-muted, #59636e);
      font-weight: 400;
    }
    .${MARKER_CLASS}[data-level="warn"] {
      color: var(--fgColor-attention, #9a6700);
    }
    .${MARKER_CLASS}[data-level="over"] {
      color: var(--fgColor-danger, #cf222e);
    }
  `);

  function parseMoney(value) {
    return parseFloat(value.replace(/,/g, ''));
  }

  function getBillingPeriod(now) {
    const match = document.body.innerText.match(PERIOD_RE);
    if (match) {
      const [, startMonth, startDay, endMonth, endDay, year] = match;
      const start = new Date(`${startMonth} ${startDay}, ${year}`);
      let end = new Date(`${endMonth} ${endDay}, ${year}`);
      // An end month earlier than the start month belongs to the following year.
      if (end < start) end = new Date(`${endMonth} ${endDay}, ${Number(year) + 1}`);
      if (!isNaN(start) && !isNaN(end)) return { start, end };
    }

    // Use the browser's current calendar month when the page has no period.
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
    };
  }

  function calendarDay(date) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  }

  function forecast(used, included, period, now) {
    const totalDays = calendarDay(period.end) - calendarDay(period.start) + 1;
    const day = calendarDay(now) - calendarDay(period.start) + 1;
    const elapsedDays = Math.min(Math.max(day, 1), totalDays);
    const projected = (used / elapsedDays) * totalDays;
    const ratio = projected / included;

    let level = 'ok';
    if (ratio > 1) level = 'over';
    else if (ratio >= 0.8) level = 'warn';

    return { projected, ratio, level, totalDays, elapsedDays };
  }

  function findComputeUsageNode() {
    const candidates = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.children.length && USAGE_RE.test(node.textContent.trim())) {
        candidates.push(node);
      }
    }

    // Check nearby ancestors first so a shared wrapper cannot outweigh a closer Compute label.
    let ancestors = candidates;
    for (let depth = 0; depth < 6; depth++) {
      const index = ancestors.findIndex((ancestor) =>
        ancestor && ancestor.textContent.length < 400 && /\bCompute\b/.test(ancestor.textContent)
      );
      if (index !== -1) return candidates[index];
      ancestors = ancestors.map((ancestor) => ancestor?.parentElement);
    }

    return candidates[0] || null;
  }

  function forecastText(result, included) {
    const { projected, ratio, level, elapsedDays, totalDays } = result;
    const amount = `$${projected.toFixed(2)} (${Math.round(ratio * 100)}%)`;

    if (level === 'over') {
      return `⚠️ Projected usage at period end is ${amount}, $${(projected - included).toFixed(2)} over the included amount.`;
    }
    if (level === 'warn') {
      return `⚠️ Projected usage at period end is ${amount}, near the included limit.`;
    }
    return `Projected usage at period end is ${amount} on day ${elapsedDays} of ${totalDays}.`;
  }

  let line;

  function injectForecast() {
    const node = findComputeUsageNode();
    const match = node?.textContent.trim().match(USAGE_RE);
    const included = match ? parseMoney(match[2]) : 0;
    const container = node?.parentElement?.closest('div') || node?.parentElement;
    if (!container || !included) {
      line?.remove();
      line = undefined;
      return;
    }

    const now = new Date();
    const result = forecast(parseMoney(match[1]), included, getBillingPeriod(now), now);
    const message = forecastText(result, included);

    // Keep the forecast outside the usage label so it remains a leaf node.
    if (!line) {
      line = document.createElement('span');
      line.className = MARKER_CLASS;
    }
    if (line.dataset.level !== result.level) line.dataset.level = result.level;
    if (line.textContent !== message) line.textContent = message;
    if (line.parentElement !== container) container.appendChild(line);
  }

  // Billing content can arrive asynchronously or be replaced during navigation.
  let debounceTimer;
  function scheduleInject() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(injectForecast, 300);
  }

  const observer = new MutationObserver(scheduleInject);
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });

  scheduleInject();
})();
