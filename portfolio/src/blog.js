/**
 * Blog index controller.
 *
 * Data flows from /api/blogs (live directory scan) or, on static hosts,
 * resources/blogs/manifest.json. Entries are rendered as one card each;
 * tapping the card expands an in-place detail panel.
 */

import { applyTheme, loadTheme } from './data/themes.js';

applyTheme(loadTheme());

const PAGE_ROOT = new URL('../', import.meta.url);
const API_URL = new URL('api/blogs', PAGE_ROOT);
const MANIFEST_URL = new URL('resources/blogs/manifest.json', PAGE_ROOT);
const ANIMATIONS = new Set(['scan', 'pulse', 'sweep', 'drift']);

const grid = document.getElementById('blog-grid');
const status = document.getElementById('blog-status');
const countEl = document.getElementById('blog-count');
const yearEl = document.getElementById('year');

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

let loadToken = 0;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function safeId(value) {
  return String(value ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 64);
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return dateFormatter.format(date);
}

function formatNumber(value) {
  return new Intl.NumberFormat(undefined).format(Number(value) || 0);
}

function setStatus(message, tone = '') {
  if (!status) return;
  status.className = `blog-status${tone ? ` is-${tone}` : ''}`;
  status.textContent = message;
}

function renderSkeletons(count = 3) {
  if (!grid) return;
  grid.innerHTML = Array.from({ length: count }, (_, index) => `
    <article class="blog-card blog-card--skeleton" aria-hidden="true" style="--i:${index}">
      <div class="card-spine"><span class="card-index shimmer-line"></span></div>
      <div class="card-main">
        <span class="shimmer-line shimmer-line--short"></span>
        <span class="shimmer-line shimmer-line--title"></span>
        <span class="shimmer-line"></span>
        <span class="shimmer-line shimmer-line--excerpt"></span>
      </div>
    </article>
  `).join('');
}

function cardTemplate(post, index) {
  const anim = ANIMATIONS.has(post.anim) ? post.anim : 'scan';
  const dateISO = /^\d{4}-\d{2}-\d{2}$/.test(post.date) ? post.date : '';
  const dateLabel = formatDate(post.date);
  const panelId = `panel-${safeId(post.id)}-${index}`;
  const postUrl = new URL(post.url, PAGE_ROOT).href;
  const triggerId = `trigger-${safeId(post.id)}-${index}`;
  const tags = (post.tags || [])
    .map((tag) => `<span class="tag">${esc(tag)}</span>`)
    .join('');
  const sections = (post.sections || [])
    .map(
      (section, sectionIndex) => `
        <li>
          <span class="panel-section-index" aria-hidden="true">${String(sectionIndex + 1).padStart(2, '0')}</span>
          <span>${esc(section.text)}</span>
        </li>
      `
    )
    .join('');

  return `
    <article class="blog-card" data-anim="${anim}" style="--i:${index}" data-title="${esc(post.title)}">
      <button class="card-trigger" id="${triggerId}" type="button" aria-expanded="false" aria-controls="${panelId}">
        <span class="card-spine">
          <span class="card-index">${String(index + 1).padStart(2, '0')}</span>
          <span class="card-anim" aria-hidden="true"><i></i><i></i><i></i></span>
        </span>
        <span class="card-main">
          <span class="card-topline">
            <time datetime="${dateISO}">${dateLabel}</time>
            <span class="card-dot" aria-hidden="true"></span>
            <span>${formatNumber(post.readTime)} min read</span>
          </span>
          <span class="card-title">${esc(post.title)}</span>
          <span class="card-excerpt">${esc(post.excerpt)}</span>
          <span class="card-tags">${tags}</span>
        </span>
        <span class="card-toggle" aria-hidden="true"></span>
        <span class="sr-only card-action">Expand details</span>
      </button>
      <div class="card-panel" id="${panelId}" hidden>
        <div class="card-panel-inner">
          <div class="panel-content">
            <div class="panel-grid">
              <div class="panel-main">
                <p class="panel-kicker">Entry details</p>
                <h3>What this covers</h3>
                <p class="panel-lead">${esc(post.excerpt)}</p>
                ${
                  sections
                    ? `<ol class="panel-sections">${sections}</ol>`
                    : `<p class="panel-note">No section headings were found in this entry.</p>`
                }
              </div>
              <aside class="panel-aside">
                <div class="panel-facts">
                  <div><span>Filed</span><time datetime="${dateISO}">${dateLabel}</time></div>
                  <div><span>Read</span><span>${formatNumber(post.readTime)} min</span></div>
                  <div><span>Words</span><span>${formatNumber(post.wordCount)}</span></div>
                  <div><span>Source</span><code>resources/blogs/${esc(post.file)}</code></div>
                </div>
                <a class="blog-btn blog-btn--primary" href="${esc(postUrl)}" target="_blank" rel="noopener">
                  Read full entry <span aria-hidden="true">→</span>
                </a>
                <span class="panel-hint">Opens in a new tab</span>
              </aside>
            </div>
          </div>
        </div>
      </div>
    </article>
  `;
}

function setExpanded(card, open) {
  const trigger = card.querySelector('.card-trigger');
  const panel = card.querySelector('.card-panel');
  const action = card.querySelector('.card-action');
  if (!trigger || !panel) return;

  if (open) {
    window.clearTimeout(card._closeTimer);
    panel.hidden = false;
    // Force a layout so the 0fr -> 1fr transition is visible.
    void panel.offsetHeight;
    panel.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    if (action) action.textContent = 'Collapse details';
  } else {
    trigger.setAttribute('aria-expanded', 'false');
    if (action) action.textContent = 'Expand details';
    panel.classList.remove('is-open');
    card._closeTimer = window.setTimeout(() => {
      if (trigger.getAttribute('aria-expanded') !== 'true') panel.hidden = true;
    }, 440);
  }
}

function bindCards() {
  if (!grid) return;
  grid.querySelectorAll('.blog-card[data-title]').forEach((card) => {
    const trigger = card.querySelector('.card-trigger');
    if (!trigger) return;
    trigger.addEventListener('click', () => {
      setExpanded(card, trigger.getAttribute('aria-expanded') !== 'true');
    });
  });
}

function render(payload, source) {
  if (!grid) return;
  const posts = Array.isArray(payload?.posts) ? payload.posts : [];
  const warnings = Array.isArray(payload?.warnings) ? payload.warnings : [];
  const count = posts.length;

  if (countEl) {
    countEl.textContent = count === 1 ? '1 entry indexed' : `${count} entries indexed`;
    if (source === 'manifest') countEl.textContent += ' · static index';
  }

  if (count === 0) {
    grid.innerHTML = `
      <div class="blog-state">
        <p class="blog-state-kicker">Empty index</p>
        <h3>No entries found.</h3>
        <p>Add a blog HTML file to <code>resources/blogs/</code> using the template, then refresh. The index discovers it automatically.</p>
        <p class="blog-state-note">${
          source === 'manifest'
            ? 'This page is using the static manifest. Run <code>npm run index:blogs</code> after adding files.'
            : 'The live endpoint found no entries.'
        }</p>
      </div>
    `;
    setStatus('0 entries indexed', 'is-warning');
    return;
  }

  grid.innerHTML = posts.map(cardTemplate).join('');
  bindCards();

  const warningNote = warnings.length ? ` · ${warnings.length} skipped` : '';
  setStatus(
    `${count} ${count === 1 ? 'entry' : 'entries'} indexed · newest first${source === 'manifest' ? ' · static index' : ''}${warningNote}`,
    warnings.length ? 'is-warning' : ''
  );

  if (warnings.length) console.warn('[blog] skipped entries', warnings);
}

function showError(liveError, staticError) {
  if (!grid) return;
  grid.innerHTML = `
    <div class="blog-state blog-state--error" role="alert">
      <p class="blog-state-kicker">Index unavailable</p>
      <h3>Could not load the blog index.</h3>
      <p>${esc(liveError?.message || 'Unknown error')}</p>
      <button class="blog-btn blog-btn--primary" type="button" data-retry>Retry</button>
      <p class="blog-state-note">
        If you are opening this from a static host, run <code>npm run index:blogs</code> and upload the generated
        <code>resources/blogs/manifest.json</code>. Last check: ${esc(staticError?.message || 'no manifest')}
      </p>
    </div>
  `;
  const retry = grid.querySelector('[data-retry]');
  if (retry) retry.addEventListener('click', () => loadBlogs());
  setStatus('Index unavailable', 'is-error');
}

async function fetchJSON(url) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload?.posts)) throw new Error('Invalid journal index');
    return payload;
  } finally {
    window.clearTimeout(timer);
  }
}

async function loadBlogs() {
  const token = ++loadToken;
  if (!grid) return;

  setStatus('Loading entries…');
  renderSkeletons(3);

  let payload = null;
  let source = 'live';
  let liveError = null;
  let staticError = null;

  try {
    payload = await fetchJSON(API_URL);
    source = 'live';
  } catch (error) {
    liveError = error;
    try {
      payload = await fetchJSON(MANIFEST_URL);
      source = 'manifest';
    } catch (error2) {
      staticError = error2;
    }
  }

  if (token !== loadToken) return;

  if (!payload || !Array.isArray(payload.posts)) {
    showError(
      liveError || new Error('Invalid index response'),
      staticError || new Error('Invalid manifest')
    );
    return;
  }

  render(payload, source);
}

if (yearEl) yearEl.textContent = String(new Date().getFullYear());
loadBlogs();