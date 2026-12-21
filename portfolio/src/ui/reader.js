export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function buildReader(container, data, world, callbacks) {
  const { profile, projects, interests, skills, socialLinks } = data;
  const categories = ['All', ...new Set(projects.map(project => project.category))];
  container.innerHTML = `
    <section class="reader-hero">
      <div>
        <p class="reader-kicker">Portfolio</p>
        <h1 id="reader-title">${esc(profile.name)}<span>.</span></h1>
        <p>I’m interested in how software works, from Linux and the command line to the interfaces we use every day.</p>
        <a class="reader-link" href="#reader-work">See the work <span aria-hidden="true">↓</span></a>
      </div>
      <figure class="reader-visual">
        <div class="reader-cover" aria-hidden="true">
          <div class="cover-glow"></div>
          <div class="cover-track">${Array.from({length:12}, (_,i) => `<i style="--ring:${i}"></i>`).join('')}</div>
          <div class="cover-grid"></div>
        </div>
        <figcaption>
          <label for="reader-bearing">Rotate contour study</label>
          <input id="reader-bearing" type="range" min="-90" max="90" value="-22">
          <output for="reader-bearing">−22°</output>
        </figcaption>
      </figure>
    </section>
    <section class="reader-section" id="reader-work" tabindex="-1">
      <div class="reader-section-head">
        <h2>Selected work</h2>
        <div class="reader-filters" aria-label="Filter projects">
          ${categories.map((category, i) => `<button type="button" data-filter="${esc(category)}" aria-pressed="${i === 0}">${esc(category)}</button>`).join('')}
        </div>
      </div>
      <div class="reader-work">
        ${projects.map(project => `
          <button type="button" class="project-card" data-project="${esc(project.id)}" data-category="${esc(project.category)}">
            ${project.image ? `<img src="${esc(project.image)}" alt="${esc(project.imageAlt || '')}" loading="lazy">` :
      `<span class="project-art ${project.category === 'Tooling' ? 'is-index' : ''}" aria-hidden="true"><i></i><i></i><i></i></span>`}
            <span class="reader-kicker">${esc(project.category)}</span>
            <strong>${esc(project.title)}</strong>
            <span class="project-summary">${esc(project.description)}</span>
            <span class="project-open">Open project <span aria-hidden="true">→</span></span>
          </button>`).join('')}
      </div>
    </section>
    <section class="reader-section reader-lab" id="reader-lab" tabindex="-1">
      <div>
        <p class="reader-kicker">Interactive lab</p>
        <h2>One step at a time.</h2>
        <p>Insertion sort builds an ordered list by placing one item at a time. Step through a run or shuffle the input.</p>
      </div>
      <div class="sort-demo">
        <div class="sort-bars" aria-label="Array values"></div>
        <p class="sort-status" role="status"></p>
        <div class="sort-tools">
          <button type="button" data-sort-step>Step</button>
          <button type="button" data-sort-play>Play</button>
          <button type="button" data-sort-shuffle>Shuffle</button>
        </div>
      </div>
    </section>
    <section class="reader-section reader-route" id="reader-route" tabindex="-1">
      <div>
        <p class="reader-kicker">World map</p>
        <h2>Take a detour.</h2>
        <p>Pick a stop to continue in the world.</p>
        <div class="reader-stops">
          ${world.stops.map(stop => `<button type="button" data-visit="${stop.id}">${esc(stop.name)} <span aria-hidden="true">→</span></button>`).join('')}
        </div>
      </div>
      <canvas id="reader-map" width="580" height="340" aria-hidden="true"></canvas>
    </section>
    <section class="reader-section reader-interests" id="reader-about" tabindex="-1">
      <div>
        <h2>What I’m learning</h2>
        <div class="skill-list">${skills.map(skill => `<span>${esc(skill.name)}</span>`).join('')}</div>
      </div>
      <div class="reader-details">
        ${interests.map(interest => `<details><summary>${esc(interest.title)}</summary><p>${esc(interest.description)}</p></details>`).join('')}
      </div>
    </section>
    <footer class="reader-footer" id="reader-contact" tabindex="-1">
      <span>${esc(profile.name)}</span>
      <div>
        ${profile.contact.emailIsPlaceholder ? '' : `<a href="mailto:${esc(profile.contact.email)}">Email →</a>`}
        ${socialLinks.filter(link => link.enabled && !link.isPlaceholder).map(link => `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)} →</a>`).join('')}
        <a href="./blog.html">Read the journal →</a>
      </div>
    </footer>
  `;
  const reader = container.closest('dialog');
  const cover = container.querySelector('.reader-cover');
  const bearing = container.querySelector('#reader-bearing');
  bearing.addEventListener('input', () => {
    cover.style.setProperty('--bearing', `${bearing.value}deg`);
    container.querySelector('output[for="reader-bearing"]').value = `${bearing.value}°`;
  });

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scroll = () => {
    reader.style.setProperty('--reading', String(reader.scrollTop / Math.max(1, reader.scrollHeight - reader.clientHeight)));
    if (!reduced.matches) reader.style.setProperty('--reader-y', `${Math.min(95,reader.scrollTop*.20)}px`);
  };
  reader.addEventListener('scroll', scroll, { passive:true });
  reader.addEventListener('toggle', scroll);
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting && reader.open && !reduced.matches) entry.target.classList.add('seen');
    }
  }, { root:reader, threshold:.15 });
  container.querySelectorAll('.reader-section, .reader-footer').forEach(section => reveal.observe(section));
  for (const card of container.querySelectorAll('.project-card')) {
    card.addEventListener('pointermove', event => {
      if (reduced.matches || event.pointerType !== 'mouse') return;
      const bounds=card.getBoundingClientRect();
      card.style.setProperty('--x', `${event.clientX-bounds.left}px`);
      card.style.setProperty('--y', `${event.clientY-bounds.top}px`);
    });
  }

  const filters = Array.from(container.querySelectorAll('[data-filter]'));
  const cards = container.querySelectorAll('[data-project]');
  for (const filter of filters) {
    filter.addEventListener('click', () => {
      const category = filter.dataset.filter;
      filters.forEach(button => button.setAttribute('aria-pressed', String(button === filter)));
      cards.forEach(card => { card.hidden = category !== 'All' && card.dataset.category !== category; });
    });
  }
  cards.forEach(card => card.addEventListener('click', () => callbacks.project(card.dataset.project, card)));
  container.querySelectorAll('[data-visit]').forEach(button => {
    button.addEventListener('click', () => callbacks.visit(button.dataset.visit));
  });
  container.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      callbacks.section(link.hash.slice(1));
    });
  });
  return setupSort(container);
}

function setupSort(container) {
  const bars = container.querySelector('.sort-bars');
  const status = container.querySelector('.sort-status');
  const stepButton = container.querySelector('[data-sort-step]');
  const playButton = container.querySelector('[data-sort-play]');
  const shuffleButton = container.querySelector('[data-sort-shuffle]');
  let values = [54, 89, 34, 72, 45, 98, 60, 24];
  let sorted = 1;
  let timer = null;

  function draw(highlight = -1) {
    bars.replaceChildren(...values.map((value, i) => {
      const column = document.createElement('div');
      column.className = i === highlight ? 'has-moved' : i < sorted ? 'is-sorted' : '';
      column.style.setProperty('--height', `${value}%`);
      column.textContent = value;
      return column;
    }));
    stepButton.disabled = playButton.disabled = sorted === values.length;
  }

  const pause = () => {
    clearInterval(timer);
    timer = null;
    playButton.textContent = 'Play';
  };

  function step() {
    if (sorted >= values.length) return pause();
    const value = values[sorted];
    let index = sorted;
    while (index > 0 && values[index - 1] > value) {
      values[index] = values[index - 1];
      index--;
    }
    values[index] = value;
    sorted++;
    status.textContent = sorted === values.length ? 'Sorted.' : `Placed ${value}. First ${sorted} items are in order.`;
    if (sorted === values.length) pause();
    draw(index);
  }

  stepButton.onclick = step;
  playButton.onclick = () => {
    if (timer) return pause();
    playButton.textContent = 'Pause';
    timer = setInterval(step, 530);
  };
  shuffleButton.onclick = () => {
    pause();
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    sorted = 1;
    status.textContent = 'Shuffled. Start with Step or Play.';
    draw();
  };
  status.textContent = 'Ready.';
  draw();
  return pause;
}
