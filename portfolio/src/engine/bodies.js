const TILE = 72;

export function makeBody(x, y, z, height, shape) {
  return { x, y, z, height, ...shape };
}

export function makeBox(x, y, z, height, width, length, angle = 0) {
  return makeBody(x, y, z, height, {
    width: width / 2, length: length / 2, angle, radius: Math.hypot(width, length) / 2,
  });
}

export function makeCircle(x, y, z, height, radius) {
  return makeBody(x, y, z, height, { radius });
}

export class StaticBodies {
  constructor() {
    this.tiles = new Map();
  }

  add(body) {
    const minX = Math.floor((body.x - body.radius) / TILE);
    const maxX = Math.floor((body.x + body.radius) / TILE);
    const minY = Math.floor((body.y - body.radius) / TILE);
    const maxY = Math.floor((body.y + body.radius) / TILE);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) {
      const key = `${x},${y}`;
      if (!this.tiles.has(key)) this.tiles.set(key, []);
      this.tiles.get(key).push(body);
    }
  }

  near(body) {
    const result = new Set();
    const minX = Math.floor((body.x - body.radius) / TILE);
    const maxX = Math.floor((body.x + body.radius) / TILE);
    const minY = Math.floor((body.y - body.radius) / TILE);
    const maxY = Math.floor((body.y + body.radius) / TILE);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) {
      for (const item of this.tiles.get(`${x},${y}`) ?? []) result.add(item);
    }
    return result;
  }
}

function axes(body) {
  const cosine = Math.cos(body.angle);
  const sine = Math.sin(body.angle);
  return [[cosine, sine], [-sine, cosine]];
}

function extent(body, basis, x, y) {
  if (!basis) return body.radius;
  return Math.abs(x * basis[0][0] + y * basis[0][1]) * body.length +
    Math.abs(x * basis[1][0] + y * basis[1][1]) * body.width;
}

// Horizontal SAT contact with height rejection. The normal points from B to A.
export function contact(a, b) {
  if (a.z + a.height <= b.z || b.z + b.height <= a.z) return null;
  const dx = a.x - b.x, dy = a.y - b.y;
  if (dx * dx + dy * dy >= (a.radius + b.radius) ** 2) return null;
  const ap = a.length ? axes(a) : null;
  const bp = b.length ? axes(b) : null;
  if (!ap && !bp) {
    const d = Math.hypot(dx, dy);
    return { nx: d > .0001 ? dx / d : 1, ny: d > .0001 ? dy / d : 0, depth: a.radius + b.radius - d };
  }

  const normals = [...(ap ?? []), ...(bp ?? [])];
  if (!ap || !bp) {
    const box = ap ? a : b;
    const circle = ap ? b : a;
    const basis = ap ?? bp;
    const x = circle.x - box.x, y = circle.y - box.y;
    const u = x * basis[0][0] + y * basis[0][1];
    const v = x * basis[1][0] + y * basis[1][1];
    const closeU = Math.max(-box.length, Math.min(u, box.length));
    const closeV = Math.max(-box.width, Math.min(v, box.width));
    const rx = x - closeU * basis[0][0] - closeV * basis[1][0];
    const ry = y - closeU * basis[0][1] - closeV * basis[1][1];
    const d = Math.hypot(rx, ry);
    if (d > .0001) normals.push([rx / d, ry / d]);
  }

  let result = null;
  for (const [nx, ny] of normals) {
    const displacement = dx * nx + dy * ny;
    const overlap = extent(a, ap, nx, ny) + extent(b, bp, nx, ny) - Math.abs(displacement);
    if (overlap <= 0) return null;
    if (!result || overlap < result.depth) {
      const direction = displacement < 0 ? -1 : 1;
      result = { nx: nx * direction, ny: ny * direction, depth: overlap };
    }
  }
  return result;
}

export function resolveContact(a, b, hit, invA, invB) {
  const { nx, ny, depth } = hit;
  const inverse = invA + invB;
  const offset = (depth + .015) / inverse;
  a.x += nx * offset * invA;
  a.y += ny * offset * invA;
  if (invB) {
    b.x -= nx * offset * invB;
    b.y -= ny * offset * invB;
  }
  const normal = (a.vx - (b.vx ?? 0)) * nx + (a.vy - (b.vy ?? 0)) * ny;
  if (normal < 0) {
    const impulse = -normal / inverse;
    a.vx += nx * impulse * invA;
    a.vy += ny * impulse * invA;
    if (invB) {
      b.vx -= nx * impulse * invB;
      b.vy -= ny * impulse * invB;
    }
  }
  return Math.max(0, -normal);
}
