import * as T from '../vendor/three.module.min.js';
import { StaticBodies } from '../engine/bodies.js';

export const LAND_SIZE = 6200;
export const LAND_GRID = 275;
const STRIDE = LAND_GRID + 1;
const CELL_SIZE = LAND_SIZE / LAND_GRID;
export const runway = { x: -331, y: 797, width: 58, length: 647, height: 39 };
export const takeoffSpawn = { x: runway.x, y: 1074, angle: -Math.PI / 2 };
export const WATERLINE = -10;
export const bounds = { minX: -1850, maxX: 1780, minY: -1710, maxY: 1420 };
export const spawn = { x: -96, y: 227, angle: -1.68 };
const lake = { x: 496, y: -241, rx: 468, ry: 399 };
export const lakeBounds = { x: lake.x, y: lake.y, width: 1180, length: 1010 };

export function lakeEdge(x, y) {
  const nx = (x - lake.x) / lake.rx;
  const nz = (y - lake.y + Math.sin(nx * 4.2) * 42) / lake.ry;
  const a = Math.atan2(nz, nx);
  return Math.hypot(nx, nz) - (1 + .105 * Math.cos(a * 3.0 + .5) + .061 * Math.sin(a * 6.0));
}

export function terrainHeight(x, y) {
  const shore = lakeEdge(x, y);
  const land = T.MathUtils.smoothstep(shore, -.02, .54);
  const hills = Math.sin(x * .0036 + y * .0017) * 19 + Math.cos(y * .0054 - x * .0024) * 18
    + Math.sin(x * .014 - y * .007) * 3.4 + Math.cos(y * .026 + x * .012) * 1.7;
  const west = T.MathUtils.smoothstep(-x, 440, 2040) * T.MathUtils.smoothstep(-y, -25, 1320);
  const north = T.MathUtils.smoothstep(-y, 760, 2600);
  const east = T.MathUtils.smoothstep(x, 850, 2400);
  const ridges = (west * 276 + north * 540 + east * 240)
    * (.43 + .57 * (1 - Math.abs(Math.sin(x * .0026 + y * .0011))) ** 1.7);
  const farDetail = (west + north + east) * (Math.sin(x * .021 + y * .015) * 11 + Math.cos(y * .033) * 7);
  const shoreHeight = WATERLINE + (shore < 0 ? Math.max(shore, -.65) * 58 : Math.min(shore, .52) * 43);
  const elevation = shoreHeight + land * (26 + hills + ridges + farDetail);
  const runwayDistance = Math.max(Math.abs(x - runway.x) - 45, Math.abs(y - runway.y) - 344);
  return T.MathUtils.lerp(runway.height, elevation, T.MathUtils.smoothstep(runwayDistance, 0, 75));
}

const heights = new Float32Array(STRIDE * STRIDE);
for (let y = 0; y <= LAND_GRID; y++) for (let x = 0; x <= LAND_GRID; x++) {
  heights[y * STRIDE + x] = terrainHeight(x * CELL_SIZE - LAND_SIZE / 2, y * CELL_SIZE - LAND_SIZE / 2);
}

export function groundAt(x, y) {
  const u = (x + LAND_SIZE / 2) / CELL_SIZE;
  const v = (y + LAND_SIZE / 2) / CELL_SIZE;
  const i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= LAND_GRID || j >= LAND_GRID) return terrainHeight(x, y);
  const dx = u - i, dy = v - j;
  const k = j * STRIDE + i;
  const b = heights[k + STRIDE], d = heights[k + 1];
  return dx + dy <= 1
    ? heights[k] * (1 - dx - dy) + b * dy + d * dx
    : heights[k + STRIDE + 1] * (dx + dy - 1) + b * (1 - dx) + d * (1 - dy);
}

export function roadStrip(road, width, offset = 0, lift = 0, columns = Math.ceil(width / 4)) {
  const vertices = [];
  const indices = [];
  const rows = road.points;
  for (let i = 0; i < rows.length; i++) {
    const point = rows[i];
    const before = rows[Math.max(0, i - 1)], after = rows[Math.min(rows.length - 1, i + 1)];
    const angle = Math.atan2(after.y - before.y, after.x - before.x);
    for (let j = 0; j <= columns; j++) {
      const shift = offset + (j / columns - .5) * width;
      const x = point.x - Math.sin(angle) * shift;
      const y = point.y + Math.cos(angle) * shift;
      const land = groundAt(x, y);
      vertices.push(x, (road.bridge ? Math.max(11, land) : land) + 1.52 + lift, y);
      if (i && j) {
        const k = vertices.length / 3 - 1;
        indices.push(k - columns - 2, k - columns - 1, k - 1, k - columns - 1, k, k - 1);
      }
    }
  }
  return { vertices, indices };
}

export function buildWorld() {
  const stops = [
    { id: 'arrival', name: 'Arrival', x: -99, y: 158, kind: 'station', title: 'Suham Dutta', text: 'I’m learning how software works from the operating system up.' },
    { id: 'workshop', name: 'Workshop', x: -652, y: -267, kind: 'workshop', title: 'Projects', text: 'Experiments in systems, tooling, and the web.' },
    { id: 'ridge', name: 'Ridgeline', x: -555, y: -930, kind: 'ridge', title: 'What I’m exploring', text: 'Operating systems, programming languages, and the tools I use to understand them.' },
    { id: 'library', name: 'Lake Library', x: 955, y: -575, kind: 'library', title: 'Writing', text: 'Short notes on making things and learning as I go.' },
    { id: 'lookout', name: 'South Lookout', x: 745, y: 555, kind: 'lookout', title: 'Sorting lab', text: 'Step through insertion sort and watch the ordered portion grow.' },
  ];

  const edges = [
    [0, 1, [[-245, 100], [-525, 27], [-612, -98]]],
    [1, 2, [[-771, -418], [-753, -636], [-661, -810]]],
    [2, 3, [[-277, -1037], [115, -1085], [513, -1003], [773, -811]]],
    [3, 4, [[1125, -353], [1155, -12], [1029, 277], [901, 453]]],
    [4, 0, [[504, 643], [268, 605], [91, 466], [-61, 347]]],
    [0, 3, [[-45, -60], [123, -242], [422, -353], [713, -426]], true],
  ];
  const roads = edges.map(([from, to, middle, bridge]) => {
    const start = stops[from];
    const end = stops[to];
    const path = [[start.x, start.y], ...middle, [end.x, end.y]];
    const curve = new T.CatmullRomCurve3(path.map(([x, z]) => new T.Vector3(x, 0, z)));
    const points = curve.getSpacedPoints(Math.ceil(curve.getLength() / 9)).map(({ x, z }) => ({ x, y: z }));
    const road = { from, to, width: bridge ? 33 : 36, points, bridge: !!bridge };
    road.surface = roadStrip(road, road.width);
    return road;
  });

  const buckets = new Map();
  const cell = 36;
  for (const road of roads) {
    const { vertices, indices } = road.surface;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      const ax = vertices[a], ay = vertices[a + 2];
      const bx = vertices[b], by = vertices[b + 2];
      const cx = vertices[c], cy = vertices[c + 2];
      const determinant = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(determinant) < .00001) continue;
      const triangle = { road, ax, ay, bx, by, cx, cy, az: vertices[a + 1], bz: vertices[b + 1], cz: vertices[c + 1], determinant };
      for (let x = Math.floor(Math.min(ax, bx, cx) / cell); x <= Math.floor(Math.max(ax, bx, cx) / cell); x++) {
        for (let y = Math.floor(Math.min(ay, by, cy) / cell); y <= Math.floor(Math.max(ay, by, cy) / cell); y++) {
          const id = `${x},${y}`;
          if (!buckets.has(id)) buckets.set(id, []);
          buckets.get(id).push(triangle);
        }
      }
    }
  }

  function roadAt(x, y) {
    if (Math.abs(x - runway.x) <= runway.width / 2 && Math.abs(y - runway.y) <= runway.length / 2) {
      return { h: runway.height + .55, runway: true };
    }
    const nearby = buckets.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) ?? [];
    let result = null;
    for (const { ax, ay, bx, by, cx, cy, az, bz, cz, determinant, road } of nearby) {
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / determinant;
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / determinant;
      const w = 1 - u - v;
      if (u < -.00001 || v < -.00001 || w < -.00001) continue;
      const h = u * az + v * bz + w * cz;
      if (!result || h > result.h) result = { h, road };
    }
    return result;
  }

  const surfaceAt = (x, y) => {
    const road = roadAt(x, y);
    const land = groundAt(x, y);
    return { height: Math.max(road?.h ?? land, land), paved: !!road, water: !road && land < WATERLINE + .18 };
  };

  function route(x, y, id) {
    const destination = stops.findIndex(stop => stop.id === id);
    if (destination < 0) return [];
    let nearest = null;
    let best = Infinity;
    for (const road of roads) {
      road.points.forEach((point, index) => {
        const distance = Math.hypot(x - point.x, y - point.y);
        if (distance < best) {
          best = distance;
          nearest = { road, index };
        }
      });
    }
    const distances = stops.map(() => Infinity);
    const paths = stops.map(() => []);
    const visited = new Set();
    const { road, index } = nearest;
    distances[road.from] = index;
    distances[road.to] = road.points.length - 1 - index;
    paths[road.from] = road.points.slice(0, index + 1).reverse();
    paths[road.to] = road.points.slice(index);
    while (!visited.has(destination)) {
      const next = distances.reduce((min, distance, i) => !visited.has(i) && (min < 0 || distance < distances[min]) ? i : min, -1);
      visited.add(next);
      for (const edge of roads) {
        if (edge.from !== next && edge.to !== next) continue;
        const onward = edge.from === next ? edge.to : edge.from;
        const cost = distances[next] + edge.points.length - 1;
        if (cost >= distances[onward]) continue;
        const extension = edge.from === next ? edge.points : [...edge.points].reverse();
        distances[onward] = cost;
        paths[onward] = paths[next].concat(extension.slice(1));
      }
    }
    return paths[destination];
  }

  const solids = new StaticBodies();
  const props = [
    { x: -152, y: 115, sx: 5.3, sy: 6.4, sz: 5.3, color: '#716350' },
    { x: -152, y: 127, sx: 5.8, sy: 4.2, sz: 6, color: '#9b8d72' },
    { x: -634, y: -216, sx: 5, sy: 5, sz: 5, color: '#8a775f' },
  ];
  const postcards = [
    { id: 'shore', name: 'Lakeshore', x: -6, y: 36 },
    { id: 'pines', name: 'Pine grove', x: -840, y: -501 },
    { id: 'ridge', name: 'High pass', x: -420, y: -1115 },
    { id: 'library', name: 'East bluff', x: 1072, y: -550 },
    { id: 'lookout', name: 'South lawn', x: 685, y: 638 },
  ];
  return { stops, roads, solids, props, bounds, surfaceAt, route, roadAt, postcards };
}
