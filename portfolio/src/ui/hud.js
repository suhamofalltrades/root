import { PRESETS, applyTheme, resolveTheme, saveTheme } from '../data/themes.js';
import { UNITS_PER_METRE, VEHICLES } from '../data/vehicles.js';
import { drawMap } from '../world/perspective.js';
import { buildReader, esc } from './reader.js';

const byId = id => document.getElementById(id);

export class HudController {
  constructor({ data, world, physics, renderer, theme, sound }) {
    Object.assign(this, { data, world, physics, renderer, theme, sound });
    this.modal = byId('modal-backdrop');
    this.reader = byId('reader-overlay');
    this.body = byId('modal-body');
    this.title = byId('modal-title');
    this.minimap = byId('minimap-canvas');
    this.lastTelemetry = '';
    this.cleanupModal = null;
    this.stopSort = buildReader(byId('reader-content'), data, world, {
      project: (id, opener) => this.openProject(id, opener),
      section: id => this.readerSection(id),
      visit: id => {
        this.reader.close();
        this.startRoute(id);
      },
    });
    const nav = byId('hud-nav');
    for (const stop of world.stops) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = stop.name;
      button.dataset.stop = stop.id;
      button.onclick = () => this.startRoute(stop.id);
      nav.append(button);
    }
    this.stopButtons = [...nav.children];
    this.bind();
    this.update();
  }

  get paused() { return this.modal.open || this.reader.open; }

  bind() {
    const click = (id, callback) => { byId(id).onclick = event => callback(event.currentTarget); };
    click('btn-reader', opener => this.openReader(opener));
    click('btn-reader-close', () => this.reader.close());
    click('btn-garage', opener => this.openGarage(opener));
    click('btn-theme', opener => this.openAppearance(opener));
    click('btn-drive', () => this.walk(false));
    click('btn-intro-walk', () => this.walk(true));
    click('btn-drive-mode', () => this.walk(false));
    click('btn-walk', () => this.walk(true));
    click('btn-help', opener => this.openControls(opener));
    click('btn-activities', opener => this.openActivities(opener));
    click('btn-map', opener => this.openMap(opener));
    click('btn-inspect', opener => this.inspect(opener));
    click('btn-cancel-route', () => {
      this.physics.cancelRoute();
      this.physics.activities.cancel();
      this.update();
    });
    click('modal-close', () => this.modal.close());
    this.modal.addEventListener('close', () => {
      this.cleanupModal?.();
      this.cleanupModal = null;
      if (this.modalOpener?.isConnected && this.modalOpener !== document.body) {
        this.modalOpener.focus({ preventScroll: true });
      }
      this.modalOpener = null;
    });
    this.reader.addEventListener('close', () => {
      this.stopSort();
      if (this.readerOpener?.isConnected) this.readerOpener.focus({ preventScroll: true });
      this.readerOpener = null;
    });
    for (const link of this.reader.querySelectorAll('.reader-bar a[href^="#"]')) {
      link.addEventListener('click', event => {
        event.preventDefault();
        this.readerSection(link.hash.slice(1));
      });
    }
    this.modal.addEventListener('click', event => {
      if (event.target !== this.modal) return;
      const rect = this.modal.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) this.modal.close();
    });
  }

  startExploring(focus = false) {
    const intro = byId('field-intro');
    if (!intro.inert) {
      document.body.classList.add('is-exploring');
      intro.inert = true;
    }
    if (focus) byId('world-canvas').focus({ preventScroll: true });
  }

  walk(mode) {
    if (mode !== this.physics.walking) {
      if (!this.physics.setWalking(mode)) {
        this.openModal('Step out', '<p>Land on level ground before stepping out.</p>');
        return;
      }
      this.sound.silenceEngine();
    }
    this.startExploring(true);
    this.update();
  }

  startRoute(id) {
    this.physics.activities.cancel();
    this.physics.activities.result = null;
    this.physics.goTo(id);
    this.sound.playChime(540, .15);
    this.startExploring();
    this.update();
  }

  reset() {
    this.physics.reset();
    this.renderer.cameraReady = false;
    document.body.classList.remove('is-exploring');
    byId('field-intro').inert = false;
    this.update();
  }

  openReader(opener = document.activeElement, section) {
    if (!this.reader.open) {
      this.readerOpener = opener;
      this.reader.showModal();
      this.sound.silenceEngine();
      byId('btn-reader-close').focus({ preventScroll: true });
    }
    const canvas = byId('reader-map');
    drawMap(canvas.getContext('2d'), this.world, this.physics, this.theme, canvas.width, canvas.height);
    if (section) this.readerSection(section);
  }

  readerSection(id) {
    const target = byId(id);
    if (!target || !this.reader.contains(target)) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }

  openModal(title, html, opener = document.activeElement) {
    this.cleanupModal?.();
    this.cleanupModal = null;
    this.modal.dataset.view = '';
    this.title.textContent = title;
    this.body.innerHTML = html;
    if (!this.modal.open) {
      this.modalOpener = opener;
      this.modal.showModal();
    }
    this.sound.silenceEngine();
    byId('modal-close').focus({ preventScroll: true });
  }

  openGarage(opener) {
    let selected = this.physics.vehicleId;
    this.openModal('Garage', `
      <div class="garage-layout">
        <div class="garage-stage">
          <canvas class="garage-preview" id="garage-preview" aria-label="Interactive view of the selected vehicle"></canvas>
          <div class="garage-orbit">
            <button type="button" id="garage-left" aria-label="Rotate model left">←</button>
            <button type="button" id="garage-right" aria-label="Rotate model right">→</button>
          </div>
        </div>
        <div class="garage-options" aria-label="Vehicles">
          ${Object.entries(VEHICLES).map(([id, car]) => `<button type="button" data-car="${id}" aria-pressed="${id === selected}"><i style="--paint:${car.paint}"></i><span>${esc(car.name)}<small>${esc(car.type)}</small></span></button>`).join('')}
        </div>
        <div class="garage-info" id="garage-info"></div>
        <button type="button" class="button-primary" id="garage-confirm">Select vehicle</button>
      </div>`, opener);
    this.modal.dataset.view = 'garage';
    const canvas = byId('garage-preview');
    const preview = this.renderer.previewVehicle?.(canvas, selected, this.theme);
    if (!preview) {
      canvas.replaceWith(Object.assign(document.createElement('p'), { className: 'garage-fallback', textContent: 'The 3D preview needs WebGL.' }));
      this.body.querySelector('.garage-orbit').hidden = true;
    }
    const choices = [...this.body.querySelectorAll('[data-car]')];
    const update = () => {
      const car = VEHICLES[selected];
      byId('garage-info').innerHTML = `<p>${esc(car.description)}</p><span>${Math.round(car.limit / UNITS_PER_METRE * 3.6)} km/h top speed</span>`;
      byId('garage-confirm').textContent = selected === 'jet' ? 'Go to airstrip' :
        selected === 'drone' ? 'Use drone' : selected === 'cycle' ? 'Ride bicycle' : 'Drive this car';
      choices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.car === selected)));
    };
    choices.forEach(button => {
      button.onclick = () => {
        if (selected === button.dataset.car) return;
        selected = button.dataset.car;
        preview?.select(selected);
        update();
      };
    });
    byId('garage-left').onclick = () => preview?.rotate(-.41);
    byId('garage-right').onclick = () => preview?.rotate(.41);
    let anchor = null;
    canvas.onpointerdown = event => {
      anchor = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointermove = event => {
      if (!anchor) return;
      preview?.rotate((event.clientX - anchor.x) * .013, (event.clientY - anchor.y) * .009);
      anchor = { x: event.clientX, y: event.clientY };
    };
    canvas.onlostpointercapture = () => { anchor = null; };
    byId('garage-confirm').onclick = () => {
      this.physics.selectVehicle(selected);
      this.sound.setVehicle(VEHICLES[selected]);
      this.modalOpener = byId('world-canvas');
      this.modal.close();
      this.startExploring(true);
      this.update();
    };
    this.cleanupModal = () => preview?.dispose();
    update();
  }

  setColor(color, { persist = true, syncText = true } = {}) {
    this.theme = resolveTheme(color);
    applyTheme(this.theme);
    this.renderer.setTheme(this.theme);
    this.sound.setTheme(this.theme.weather);
    if (persist) saveTheme(this.theme);
    if (this.modal.open && this.modal.dataset.view === 'appearance') {
      byId('theme-color').value = this.theme.color;
      if (syncText) byId('theme-value').value = this.theme.color;
      byId('weather-description').textContent = this.theme.label;
      for (const button of this.body.querySelectorAll('[data-color]')) {
        button.setAttribute('aria-pressed', String(button.dataset.color === this.theme.color));
      }
    }
    this.drawMinimap();
    const canvas = byId('reader-map');
    drawMap(canvas.getContext('2d'), this.world, this.physics, this.theme, canvas.width, canvas.height);
  }

  toggleQuality() {
    this.renderer.setEcoMode(!this.renderer.eco);
    const button = byId('btn-quality');
    if (button) button.textContent = this.renderer.eco ? 'Graphics: Eco' : 'Graphics: High';
  }

  openAppearance(opener) {
    this.openModal('Appearance', `
      <div class="appearance">
        <div class="color-field">
          <label for="theme-color">Theme color</label>
          <div><input type="color" id="theme-color" value="${this.theme.color}"><input type="text" id="theme-value" aria-label="Hex color" maxlength="7" spellcheck="false" value="${this.theme.color}"></div>
        </div>
        <p class="weather-readout" id="weather-description" role="status">${this.theme.label}</p>
        <div class="presets" aria-label="Color presets">
          ${Object.values(PRESETS).map(preset => `<button type="button" data-color="${preset.color}" style="--swatch:${preset.color}"><i></i>${preset.name}</button>`).join('')}
        </div>
        <div class="settings-row">
          <button type="button" id="btn-audio" aria-pressed="${this.sound.enabled}">Sound: ${this.sound.enabled ? 'On' : 'Off'}</button>
          <button type="button" id="btn-quality">Graphics: ${this.renderer.eco ? 'Eco' : 'High'}</button>
        </div>
      </div>`, opener);
    this.modal.dataset.view = 'appearance';
    const picker = byId('theme-color');
    const hex = byId('theme-value');
    const presets = [...this.body.querySelectorAll('[data-color]')];
    const change = (color, syncText = true) => this.setColor(color, { syncText });
    presets.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.color === this.theme.color));
      button.onclick = () => change(button.dataset.color);
    });
    picker.oninput = () => change(picker.value);
    hex.oninput = () => {
      const trimmed = hex.value.trim().replace(/^#/, '');
      if (/^[0-9a-f]{6}$/i.test(trimmed)) change('#' + trimmed, false);
    };
    hex.onchange = () => { hex.value = this.theme.color; };
    byId('btn-audio').onclick = event => {
      const enabled = this.sound.toggle();
      event.currentTarget.textContent = enabled ? 'Sound: On' : 'Sound: Off';
      event.currentTarget.setAttribute('aria-pressed', String(enabled));
    };
    byId('btn-quality').onclick = () => this.toggleQuality();
  }

  openActivities(opener) {
    const activities = this.physics.activities;
    this.openModal('Activities', `
      <div class="activity-grid">
        <button type="button" data-activity="road"><strong>Bridge sprint</strong><span>Drive through eight gates in the Kestrel.</span>${activities.best.road ? `<small>Best ${activities.best.road.toFixed(1)} s</small>` : ''}</button>
        <button type="button" data-activity="air"><strong>Valley flight</strong><span>Take off and navigate six rings through the valley.</span>${activities.best.air ? `<small>Best ${activities.best.air.toFixed(1)} s</small>` : ''}</button>
      </div>
      <section class="postcard-list">
        <h3>Trail stops <small>${activities.found.size}/${this.world.postcards.length}</small></h3>
        <p>Follow the diamond markers on foot or by bicycle.</p>
        <ul>${this.world.postcards.map(card => `<li>${esc(card.name)} <span>${activities.found.has(card.id) ? 'Visited' : 'To visit'}</span></li>`).join('')}</ul>
      </section>`, opener);
    this.body.querySelectorAll('[data-activity]').forEach(button => {
      button.onclick = () => {
        this.physics.startActivity(button.dataset.activity);
        this.sound.setVehicle(VEHICLES[this.physics.vehicleId]);
        this.renderer.cameraReady = false;
        this.modalOpener = byId('world-canvas');
        this.modal.close();
        this.startExploring(true);
        this.update();
      };
    });
  }

  openControls(opener) {
    this.openModal('Controls', `
      <dl class="key-list">
        <div><dt>Move</dt><dd>WASD / arrow keys</dd></div>
        <div><dt>Brake</dt><dd>Space</dd></div>
        <div><dt>Bicycle reverse</dt><dd>Hold S after stopping</dd></div>
        <div><dt>Run on foot</dt><dd>Shift</dd></div>
        <div><dt>Climb / descend</dt><dd>Shift / X</dd></div>
        <div><dt>Activities</dt><dd>G</dd></div>
        <div><dt>Switch drive / walk</dt><dd>F</dd></div>
        <div><dt>Garage / Appearance</dt><dd>V / T</dd></div>
        <div><dt>Map / Open nearby stop</dt><dd>M / E</dd></div>
        <div><dt>Look around on foot</dt><dd>Drag the world view</dd></div>
        <div><dt>Camera distance</dt><dd>Scroll</dd></div>
      </dl>
      <button type="button" id="btn-reset-world">Return to Arrival</button>`, opener);
    byId('btn-reset-world').onclick = () => {
      this.reset();
      this.modal.close();
    };
  }

  openMap(opener) {
    this.openModal('Map', `<canvas id="full-map" width="650" height="350" aria-hidden="true"></canvas>
      <div class="map-stops">${this.world.stops.map(stop => `<button type="button" data-route="${stop.id}">${esc(stop.name)} →</button>`).join('')}</div>`, opener);
    const canvas = byId('full-map');
    drawMap(canvas.getContext('2d'), this.world, this.physics, this.theme, canvas.width, canvas.height);
    this.body.querySelectorAll('[data-route]').forEach(button => {
      button.onclick = () => {
        this.modal.close();
        this.startRoute(button.dataset.route);
      };
    });
  }

  inspect(opener) {
    const stop = this.nearestStop;
    if (!stop) return this.openMap(opener);
    const actions = {
      arrival: '<button type="button" class="button-primary" data-reader-section="">Read portfolio →</button>',
      workshop: '<button type="button" class="button-primary" data-reader-section="reader-work">See the projects →</button>',
      ridge: '<button type="button" class="button-primary" data-reader-section="reader-about">See what I’m learning →</button>',
      library: '<a class="button-primary" href="./blog.html">Read the journal →</a>',
      lookout: '<button type="button" class="button-primary" data-reader-section="reader-lab">Open the lab →</button>',
    };
    this.openModal(stop.title, `<p class="sheet-lead">${esc(stop.text)}</p>${actions[stop.id]}`, opener);
    const action = this.body.querySelector('[data-reader-section]');
    if (action) action.onclick = () => {
      this.modal.close();
      this.openReader(opener, action.dataset.readerSection);
    };
  }

  openProject(id, opener) {
    const project = this.data.projects.find(item => item.id === id);
    if (!project) return;
    this.openModal(project.title, `
      <p class="sheet-lead">${esc(project.description)}</p>
      <div class="case-tech">${project.technologies.map(tech => `<span>${esc(tech)}</span>`).join('')}</div>
      ${project.notes ? `<h3>Under the hood</h3><p>${esc(project.notes)}</p>` : ''}
      ${project.liveUrl ? `<a class="button-primary" href="${esc(project.liveUrl)}">Open project →</a>` : ''}`, opener);
  }

  drawMinimap() {
    drawMap(this.minimap.getContext('2d'), this.world, this.physics, this.theme, this.minimap.width, this.minimap.height);
  }

  update() {
    const { actor, vehicleId, walking, destination, arrived } = this.physics;
    document.body.classList.toggle('is-walking', walking);
    let nearest = null;
    let min = 80;
    for (const stop of this.world.stops) {
      const distance = Math.hypot(actor.x - stop.x, actor.y - stop.y);
      if (distance < min) { nearest = stop; min = distance; }
    }
    this.nearestStop = nearest;
    const target = this.world.stops.find(stop => stop.id === destination);
    const finished = this.world.stops.find(stop => stop.id === arrived);
    const speed = Math.round(actor.speed / UNITS_PER_METRE * 3.6);
    const spec = VEHICLES[vehicleId];
    const flying = !walking && spec.flight;
    const { run, result, found, courses } = this.physics.activities;
    const course = run ? courses[run.id] : null;
    const activity = byId('activity-time');
    activity.hidden = !run;
    if (run) activity.textContent = `${run.time.toFixed(1)} s`;
    const flight = byId('hud-flight');
    flight.hidden = !flying;
    if (flying) {
      const ground = this.world.surfaceAt(actor.x, actor.y).height;
      const alt = Math.max(0, Math.round((actor.z - ground) / UNITS_PER_METRE));
      const label = spec.flight === 'jet' && !actor.airborne
        ? 'W throttle · Shift lift off at 50 km/h'
        : `${alt} m above ground`;
      const controls = spec.flight === 'jet'
        ? 'A/D bank · Shift climb · X descend · S/Space brake'
        : 'W/S forward/back · A/D yaw · Shift climb · X descend · Space stop';
      if (flight.dataset.label !== label || flight.dataset.controls !== controls) {
        flight.dataset.label = label;
        flight.dataset.controls = controls;
        flight.innerHTML = `<strong>${label}</strong><span>${controls}</span><small>Stick to steer and throttle · Climb / Descend to change height</small>`;
      }
    }
    const key = `${nearest?.id}|${destination}|${arrived}|${walking}|${vehicleId}|${speed}|${run?.id}|${run?.index}|${result?.time}|${found.size}|${this.physics.routeBlocked}`;
    if (this.lastTelemetry !== key) {
      this.lastTelemetry = key;
      byId('hud-location').textContent = nearest?.name ?? 'In the valley';
      byId('hud-vehicle').textContent = walking ? 'On foot' : VEHICLES[vehicleId].name;
      byId('hud-speed').innerHTML = `${speed} <small>km/h</small>`;
      byId('btn-drive-mode').setAttribute('aria-pressed', String(!walking));
      byId('btn-drive-mode').textContent = walking ? 'Return' : flying ? 'Fly' : vehicleId === 'cycle' ? 'Ride' : 'Drive';
      byId('btn-walk').setAttribute('aria-pressed', String(walking));
      byId('touch-action').dataset.mode = walking ? 'walk' : flying ? 'flight' : 'drive';
      byId('touch-action').textContent = walking ? 'Run' : flying ? 'Climb' : 'Brake';
      byId('touch-descend').hidden = !flying;
      const status = this.physics.routeBlocked ? 'Route blocked · steer or choose another stop' : run ? `${course.title} · ${run.index}/${course.gates.length}`
        : result ? `${courses[result.id].title} · ${result.time.toFixed(1)} s`
        : target ? `En route to ${target.name}` : finished ? `${flying === 'jet' && actor.airborne ? 'Over' : 'Arrived at'} ${finished.name}`
        : nearest?.name ?? (walking || vehicleId === 'cycle' ? `Trail stops · ${found.size}/${this.world.postcards.length}` : 'Choose a stop');
      if (byId('route-status').textContent !== status) byId('route-status').textContent = status;
      byId('btn-cancel-route').hidden = !target && !run;
      byId('btn-inspect').hidden = !nearest || !!target || !!run;
      for (const button of this.stopButtons) {
        button.classList.toggle('is-next', button.dataset.stop === destination);
        if (button.dataset.stop === nearest?.id) button.setAttribute('aria-current', 'location');
        else button.removeAttribute('aria-current');
      }
    }
    this.drawMinimap();
  }
}
