import { profile } from './data/profile.js';
import { skills } from './data/skills.js';
import { projects } from './data/projects.js';
import { interests } from './data/interests.js';
import { socialLinks } from './data/socials.js';
import { applyTheme, loadTheme, watchTheme } from './data/themes.js';
import { VEHICLES } from './data/vehicles.js';
import { PhysicsWorld } from './engine/physics.js';
import { InputController } from './engine/input.js';
import { sound } from './engine/audio.js';
import { buildWorld } from './world/worldData.js';
import { MapRenderer, PerspectiveRenderer } from './world/perspective.js';
import { HudController } from './ui/hud.js';

for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => sound.unlock(), { once: true, capture: true });
document.addEventListener('click', event => {
  if (event.target.closest('button, summary')) sound.playChime(450, .065);
});
const canvas = document.getElementById('world-canvas');
const theme = loadTheme();
applyTheme(theme);

const world = buildWorld();
const physics = new PhysicsWorld(world);
sound.setTheme(theme.weather);
sound.setVehicle(VEHICLES[physics.vehicleId]);
const context = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
const renderer = context
  ? new PerspectiveRenderer(canvas, physics, world, theme, context)
  : new MapRenderer(canvas, physics, world, theme);
const hud = new HudController({ data: { profile, skills, projects, interests, socialLinks }, world, physics, renderer, theme, sound });
watchTheme(next => hud.setColor(next.color, { persist: false }));

const input = new InputController({
  garage: () => hud.openGarage(),
  appearance: () => hud.openAppearance(),
  walk: () => hud.walk(!physics.walking),
  quality: () => hud.toggleQuality(),
  journal: () => { location.href = './blog.html'; },
  inspect: () => hud.inspect(),
  map: () => hud.openMap(),
  activities: () => hud.openActivities(),
  reset: () => hud.reset(),
  escape: () => {},
});

canvas.addEventListener('wheel', event => {
  if (hud.paused) return;
  event.preventDefault();
  renderer.adjustZoom(event.deltaY > 0 ? -.074 : .074);
}, { passive: false });
let lookPointer = null;
let lookX = 0;
canvas.addEventListener('pointerdown', event => {
  if (!physics.walking || hud.paused || lookPointer !== null) return;
  lookPointer = event.pointerId;
  lookX = event.clientX;
  canvas.setPointerCapture(lookPointer);
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId !== lookPointer || !physics.walking || hud.paused) return;
  physics.walker.cameraAngle += (event.clientX - lookX) * .008;
  lookX = event.clientX;
});
canvas.addEventListener('lostpointercapture', () => { lookPointer = null; });
for (const dialog of [hud.modal, hud.reader]) {
  dialog.addEventListener('close', () => input.clear());
}

let previous = performance.now();
let simTime = 0;
let uiTime = 0;
const tick = 1 / 120;
function frame(now) {
  const dt = Math.min(Math.max((now - previous) / 1000, 0), .067);
  previous = now;
  input.paused = hud.paused;
  if (input.paused) input.clear();
  else {
    const state = input.getState();
    simTime += dt;
    while (simTime >= tick) {
      physics.step(tick, state, sound);
      simTime -= tick;
    }
    if (physics.actor.speed > 2) hud.startExploring();
  }
  uiTime += dt;
  if (uiTime >= .09) {
    hud.update();
    uiTime = 0;
  }
  if (!hud.reader.open && (!hud.modal.open || hud.modal.dataset.view !== 'garage')) renderer.render(dt);
  requestAnimationFrame(frame);
}
renderer.render(tick);
requestAnimationFrame(frame);
const legacySections = { '#contact': 'reader-contact', '#interests': 'reader-about', '#skills': 'reader-about' };
if (Object.hasOwn(legacySections, location.hash)) hud.openReader(null, legacySections[location.hash]);
