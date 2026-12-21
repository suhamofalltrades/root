export const THEME_STORAGE_KEY = 'portfolio-color';

export const PRESETS = {
  crimson: { name: 'Crimson', color: '#a92442' },
  forest: { name: 'Forest', color: '#397c52' },
  frost: { name: 'Frost', color: '#557fc4' },
  sand: { name: 'Sand', color: '#d29849' },
  dusk: { name: 'Dusk', color: '#8972ab' },
  slate: { name: 'Slate', color: '#808489' },
};

const climates = {
  sunset: { label: 'Crimson sunset', sky: '#583c52', horizon: '#e8a08a', fog: '#ab8c90', sun: '#ffbc99', fill: '#c9b6cc', ground: '#777056', rock: '#877677', leaf: '#53564b', water: '#7b6872', fogDensity: .00036, sunPower: 2.35 },
  rain: { label: 'Rain', sky: '#405b5e', horizon: '#a1b5a7', fog: '#839d91', sun: '#c4daca', fill: '#a0bac5', ground: '#52614a', rock: '#697c72', leaf: '#435b41', water: '#566e62', fogDensity: .00063, sunPower: 1.24 },
  snow: { label: 'Snow', sky: '#4d638e', horizon: '#d1ddec', fog: '#a3b9cf', sun: '#e5eeff', fill: '#bfd1f3', ground: '#9baab4', rock: '#768593', leaf: '#5f747b', water: '#657d9c', fogDensity: .00057, sunPower: 1.78 },
  sun: { label: 'Clear sun', sky: '#557f91', horizon: '#ebc99b', fog: '#b6a289', sun: '#ffe0a4', fill: '#bed0d5', ground: '#8a7954', rock: '#99836e', leaf: '#626347', water: '#527880', fogDensity: .00029, sunPower: 2.67 },
  dusk: { label: 'Violet dusk', sky: '#39364f', horizon: '#c6abc3', fog: '#968ba5', sun: '#e8b6c8', fill: '#a4abd5', ground: '#696572', rock: '#777182', leaf: '#535968', water: '#696b86', fogDensity: .00049, sunPower: 1.72 },
  fog: { label: 'Low fog', sky: '#6d7883', horizon: '#cbd3d2', fog: '#a1afae', sun: '#e1e6de', fill: '#c6d4dc', ground: '#767c72', rock: '#808988', leaf: '#5d6861', water: '#748283', fogDensity: .00087, sunPower: 1.15 },
};

function channels(hex) {
  return [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
}

function mix(a, b, amount) {
  const end = channels(b);
  const blended = channels(a).map((value, i) => Math.round(value + (end[i] - value) * amount));
  return '#' + blended.map(value => value.toString(16).padStart(2, '0')).join('');
}

export function resolveTheme(value) {
  const color = /^#[0-9a-f]{6}$/i.test(value ?? '') ? value.toLowerCase() : PRESETS.crimson.color;
  const [r, g, b] = channels(color).map(channel => channel / 255);
  const max = Math.max(r, g, b);
  const span = max - Math.min(r, g, b);
  let hue = 0;
  if (span > 0) {
    if (max === r) hue = (g - b) / span;
    else if (max === g) hue = (b - r) / span + 2;
    else hue = (r - g) / span + 4;
    hue = (hue * 60 + 360) % 360;
  }
  let weather;
  if (span < Math.max(.08, max * .15)) weather = 'fog';
  else if (hue < 18 || hue >= 315) weather = 'sunset';
  else if (hue < 78) weather = 'sun';
  else if (hue < 173) weather = 'rain';
  else if (hue < 257) weather = 'snow';
  else weather = 'dusk';

  const climate = climates[weather];
  const preset = Object.values(PRESETS).find(item => item.color === color);
  return {
    ...climate, weather, color,
    name: preset?.name ?? 'Custom',
    bright: mix(color, '#fdf5f2', .64),
    deep: mix('#15161a', color, .18),
    sky: mix(climate.sky, color, .15),
    horizon: mix(climate.horizon, color, .14),
    ground: mix(climate.ground, color, .075),
    water: mix(climate.water, color, .16),
  };
}

export function loadTheme() {
  try { return resolveTheme(localStorage.getItem(THEME_STORAGE_KEY)); }
  catch { return resolveTheme(); }
}

export function applyTheme(theme) {
  const root = document.documentElement;
  root.style.setProperty('--accent', theme.bright);
  root.style.setProperty('--theme-color', theme.color);
  root.style.setProperty('--tinted-surface', theme.deep);
  root.dataset.weather = theme.weather;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.deep);
}


export function saveTheme(theme) {
  try { localStorage.setItem(THEME_STORAGE_KEY, theme.color); } catch {}
}

export function watchTheme(update = applyTheme) {
  window.addEventListener('storage', event => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) update(loadTheme());
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) update(loadTheme());
  });
}
