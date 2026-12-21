/**
 * Reading page behaviour: progress rail, sticky contents, scrollspy.
 */

import { applyTheme, loadTheme } from './data/themes.js';

applyTheme(loadTheme());

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function setActive(id) {
  document.querySelectorAll('.post-rail a.is-active').forEach((link) => {
    link.classList.remove('is-active');
    link.removeAttribute('aria-current');
  });
  const link = document.querySelector(`.post-rail a[data-target="${CSS.escape(id)}"]`);
  if (!link) return;
  link.classList.add('is-active');
  link.setAttribute('aria-current', 'true');
}

function uniqueSectionIds(headings) {
  const used = new Set();

  headings.forEach((heading, index) => {
    const base = heading.id || slugify(heading.textContent) || `section-${index + 1}`;
    let id = base;
    let suffix = 2;
    while (used.has(id) || (document.getElementById(id) && document.getElementById(id) !== heading)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    heading.id = id;
    used.add(id);
  });
}

function buildContents() {
  const rail = document.getElementById('post-rail');
  if (!rail) return;

  const headings = Array.from(document.querySelectorAll('.post-body h2, .post-body h3'));
  if (headings.length === 0) {
    rail.hidden = true;
    return;
  }

  uniqueSectionIds(headings);

  rail.innerHTML = '';
  const nav = document.createElement('nav');
  headings.forEach((heading) => {
    const link = document.createElement('a');
    link.className = `post-toc-item${heading.tagName === 'H3' ? ' is-sub' : ''}`;
    link.href = `#${heading.id}`;
    link.dataset.target = heading.id;
    link.textContent = heading.textContent;
    nav.append(link);
  });
  rail.append(nav);

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0 }
    );
    headings.forEach((heading) => observer.observe(heading));
  } else {
    const onScroll = () => {
      const marker = window.scrollY + window.innerHeight * 0.25;
      let current = headings[0];
      for (const heading of headings) {
        if (heading.offsetTop <= marker) current = heading;
      }
      if (current) setActive(current.id);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
}

function updateProgress() {
  const bar = document.querySelector('.read-progress span');
  if (!bar) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  bar.style.width = `${progress * 100}%`;
}

function init() {
  const anim = document.documentElement.dataset.anim || document.body.dataset.anim;
  if (anim) document.body.dataset.anim = anim;

  buildContents();
  updateProgress();

  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}