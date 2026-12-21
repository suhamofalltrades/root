import * as T from '../vendor/three.module.min.js';
import { groundAt, lakeBounds, lakeEdge, LAND_GRID, LAND_SIZE, roadStrip, runway, terrainHeight, WATERLINE } from './worldData.js';
import { makeBox, makeCircle } from '../engine/bodies.js';

const box = new T.BoxGeometry();
const cylinder = new T.CylinderGeometry(1, 1, 1, 9);
const conifer = new T.ConeGeometry(1, 1, 8);
const stone = new T.IcosahedronGeometry(1, 1);
const grass = new T.ConeGeometry(1, 1, 3);

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function material(color, roughness = .85, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness });
}

function typeSign(label) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#21272a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e9e2d4';
  ctx.strokeRect(9, 9, 494, 110);
  ctx.fillStyle = '#f9f0dc';
  ctx.font = '500 63px Space Grotesk, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 256, 86, 450);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide });
}

export function buildLandscape(scene, world) {
  const random = randomGenerator(2009);
  const m = {
    ground: material('#7d7966'), rock: material('#8a7e70'), leaf: material('#535a48'),
    bark: material('#52463f'), grass: material('#838060'), road: material('#454449'),
    curb: material('#aea69b'), line: material('#dfd4bd'), timber: material('#806553'),
    glass: material('#5e7882', .2, .36), frame: material('#30363a', .52, .24),
    light: new T.MeshBasicMaterial({ color: '#ffe5b4' }),
    water: material('#788792', .19, .18),
  };
  for (const key of ['road', 'curb', 'line']) m[key].side = T.DoubleSide;
  m.ground.vertexColors = true;
  const land = new T.PlaneGeometry(LAND_SIZE, LAND_SIZE, LAND_GRID, LAND_GRID).rotateX(-Math.PI / 2);
  const v = land.attributes.position;
  const colors = [];
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), y = v.getZ(i);
    const h = terrainHeight(x, y);
    v.setY(i, h);
    const shore = lakeEdge(x, y);
    const band = .13 * Math.sin(x * .011 + Math.cos(y * .016)) * Math.cos(y * .013);
    const beach = shore < .16 && shore > -.15 ? .21 : 0;
    const granite = Math.min(Math.max(h - 88, 0) * .001, .32);
    const shade = .83 + band + beach + granite + random() * .045;
    colors.push(shade + beach * .12, shade, shade - beach * .11 + granite * .12);
  }
  land.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  land.computeVertexNormals();
  const terrain = new T.Mesh(land, m.ground);
  terrain.receiveShadow = true;
  scene.add(terrain);
  m.ground.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 terrainPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n terrainPosition=position;');
    shader.fragmentShader = 'varying vec3 terrainPosition;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = terrainPosition.xz;
      float grain = fract(sin(dot(floor(p * 1.3), vec2(78.243, 13.59))) * 43758.53);
      float seams = sin(p.x * .095 + p.y * .052 + sin(p.x * .025));
      diffuseColor.rgb *= .9 + grain * .145 + seams * .028;
    `);
  };

  const waterTime = { value: 0 };
  m.water.onBeforeCompile = shader => {
    shader.uniforms.waterTime = waterTime;
    shader.vertexShader = 'varying vec2 waterXZ;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n waterXZ=position.xz;');
    shader.fragmentShader = 'varying vec2 waterXZ;\n uniform float waterTime;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float a = sin(waterXZ.x *.065 + waterXZ.y *.098 + waterTime * .82 + sin(waterXZ.y *.043 - waterTime * .34));
      float b = sin(waterXZ.x *.24 - waterXZ.y *.069 - waterTime * 1.24);
      float ripple = smoothstep(.42, .98, a * .66 + b * .34);
      diffuseColor.rgb *= .85 + ripple * .22;
      diffuseColor.rgb += vec3(.014,.020,.027) * ripple;
    `);
  };
  const lake = new T.Mesh(new T.PlaneGeometry(lakeBounds.width, lakeBounds.length).rotateX(-Math.PI / 2), m.water);
  lake.position.set(lakeBounds.x, WATERLINE, lakeBounds.y);
  lake.receiveShadow = true;
  scene.add(lake);

  const batches = new Map();
  const dummy = new T.Object3D();
  const shade = new T.Color();
  function add(geo, mat, x, y, z, sx, sy, sz, yaw = 0, bank = 0, tone = 1, cull = true) {
    const tile = cull ? `${Math.floor(x / 450)}:${Math.floor(z / 450)}` : '';
    const key = geo.uuid + mat.uuid + tile;
    if (!batches.has(key)) batches.set(key, { geo, mat, matrices: [], shades: [] });
    const batch = batches.get(key);
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0, yaw, bank);
    dummy.updateMatrix();
    batch.matrices.push(dummy.matrix.clone());
    batch.shades.push(tone);
  }

  function ribbon(surface, key) {
    const { vertices, indices } = surface;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, m[key]);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  for (const road of world.roads) {
    ribbon(road.surface, 'road');
    for (const side of [-1, 1]) {
      ribbon(roadStrip(road, 1.4, side * (road.width / 2 + .55), -.19), 'curb');
    }
    road.points.forEach((point, i, all) => {
      if (!i || i >= all.length - 1) return;
      const after = all[i + 1];
      const dx = after.x - point.x, dz = after.y - point.y;
      const d = Math.hypot(dx, dz);
      const rotation = Math.atan2(dx, dz);
      if (i % 3 === 1 && i > 4 && i < all.length - 5) {
        const nextY = world.surfaceAt(after.x, after.y).height;
        const base = world.surfaceAt(point.x, point.y).height;
        if (Math.abs(nextY - base) < .7) {
          add(box, m.line, point.x, base + .092, point.y, .52, .10, 4.4, rotation);
        }
      }
      if (road.bridge && terrainHeight(point.x, point.y) < WATERLINE + 1.7 && i % 2 === 0) {
        for (const side of [-1, 1]) {
          const x = point.x + side * dz / d * (road.width / 2 + .65);
          const z = point.y - side * dx / d * (road.width / 2 + .65);
          const h = 12.52;
          world.solids.add(makeBox(x, z, h - .36, 5.4, .86, d * 2.07, Math.atan2(dz, dx)));
          add(box, m.frame, x, h + 2.5, z, .39, 4.8, .38);
          add(box, m.timber, x, h + 4.7, z, .64, .57, d * 2.18, rotation);
          if (i % 8 === 0) {
            const base = groundAt(x, z);
            add(box, m.curb, x - side * dz / d * 3.4, (h + base) / 2, z + side * dx / d * 3.4, 2.8, h - base, 3.3, rotation);
          }
        }
      }
    });
  }

  add(box, m.road, runway.x, runway.height + .27, runway.y, runway.width, .56, runway.length);
  for (let z = runway.y - 290; z <= runway.y + 290; z += 24) {
    add(box, m.line, runway.x, runway.height + .62, z, .75, .08, 11);
    for (const side of [-1, 1]) {
      add(box, m.light, runway.x + side * (runway.width / 2 - 1), runway.height + .7, z, .88, .3, .8);
    }
  }
  for (const side of [-1, 1]) for (let i = -4; i <= 4; i++) {
    add(box, m.line, runway.x + i * 3.4, runway.height + .61, runway.y + side * 301, 1.7, .07, 12.5);
  }

  for (const stop of world.stops) {
    const facing = stop.id === 'arrival' ? -.15 : stop.id === 'workshop' ? -.8 : .5;
    const x = stop.x + (stop.id === 'arrival' ? 90 : ['library', 'workshop'].includes(stop.id) ? 58 : -53);
    const z = stop.y - (stop.id === 'arrival' ? 63 : 9);
    const isLookout = ['ridge','lookout'].includes(stop.id);
    const w = isLookout ? 32 : 50;
    const l = isLookout ? 22 : 25;
    const floorHeights = [-1, 1].flatMap(side => [-1, 1].map(edge => groundAt(
      x + Math.cos(facing) * side * w / 2 + Math.sin(facing) * edge * l / 2,
      z - Math.sin(facing) * side * w / 2 + Math.cos(facing) * edge * l / 2,
    )));
    const y = Math.max(groundAt(x, z), ...floorHeights);
    const foundation = y - Math.min(...floorHeights) + 2;
    const h = stop.id === 'library' ? 17 : 10.7;
    const at = (u, a, v) => [x + Math.cos(facing) * u + Math.sin(facing) * v, y + a, z - Math.sin(facing) * u + Math.cos(facing) * v];
    const p = (mat, u, a, v, sx, sy, sz) => add(box, mat, ...at(u, a, v), sx, sy, sz, facing);
    p(m.curb, 0, 1 - foundation / 2, 0, w + 5, foundation, l + 5);
    if (!isLookout) world.solids.add(makeBox(x, z, y - foundation, h + foundation + 1.5, w + 5, l + 5, Math.PI / 2 - facing));
    p(m.frame, 0, h, 0, w + 6, 1.5, l + 6);
    p(m.timber, 0, h - 1, 0, w + 2, .76, l + 2);
    if (!isLookout) {
      p(m.glass, 0, h * .49, 0, w - 4, h - 2, l - 2);
      p(m.timber, 0, h * .49, -3, w - 7, h - 1.8, l - 7);
    }
    for (const face of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const u = (i / 4 - .5) * w;
        p(m.frame, u, h * .49, face * l / 2, .65, h, .75);
        if (isLookout) {
          const [cx,, cy] = at(u, 0, face * l / 2);
          world.solids.add(makeCircle(cx, cy, groundAt(cx, cy), h + foundation, .58));
        }
        if (i < 4) p(m.light, ((i + .5) / 4 - .5) * w, h - 1.8, face * l / 2, w / 4 - .85, .33, .44);
      }
    }
    const sign = new T.Mesh(new T.PlaneGeometry(isLookout ? 19 : 27, isLookout ? 4.75 : 6.75), typeSign(stop.name));
    sign.position.set(...at(0, h - (isLookout ? 1.5 : 2), l / 2 + .7));
    sign.rotation.y = facing;
    scene.add(sign);
  }

  // Trail posts and benches make the walking destinations readable from the approach.
  for (const card of world.postcards) {
    const y = groundAt(card.x, card.y);
    const sign = new T.Mesh(new T.PlaneGeometry(10.5, 2.65), typeSign(card.name));
    sign.position.set(card.x, y + 4.9, card.y + .43);
    scene.add(sign);
    add(box, m.timber, card.x, y + 2.2, card.y, .48, 4.4, .52);
    const bx = card.x + 12, bz = card.y + 7;
    const base = groundAt(bx, bz);
    add(box, m.timber, bx, base + 2.05, bz, 8, .38, 2.6);
    add(box, m.timber, bx, base + 3.38, bz - 1.25, 8, 1.72, .34);
    for (const side of [-1, 1]) add(box, m.frame, bx + side * 2.8, base + .96, bz, .52, 2.1, 2.4);
    world.solids.add(makeBox(bx, bz, base, 4.2, 8, 2.75, 0));
  }

  // Cluster specimens by elevation and distance from water so the shoreline stays open.
  for (let i = 0; i < 3350; i++) {
    const x = (random() - .5) * 5300;
    const z = (random() - .5) * 4900;
    const h = groundAt(x, z);
    const shore = lakeEdge(x, z);
    const station = world.stops.some(stop => Math.hypot(stop.x - x, stop.y - z) < 74);
    const byRunway = Math.abs(x - runway.x) < 45 && Math.abs(z - runway.y) < runway.length / 2 + 15;
    const byPost = world.postcards.some(card => Math.hypot(card.x - x, card.y - z) < 25);
    if (shore < .017 || station || byRunway || byPost || world.roadAt(x, z)) continue;
    const clump = Math.sin(x * .012) * Math.sin(z * .01) + Math.cos(x * .006 + z * .005);
    const yaw = random() * Math.PI * 2;
    const tone = .65 + random() * .47;
    if (shore < .22 || random() < .23 || h > 205) {
      const size = 2 + random() ** 3 * (h > 140 ? 56 : 19);
      if (size > 8 && world.roads.some(road => road.points.some(point =>
        Math.abs(point.x - x) < road.width / 2 + size + 8 && Math.abs(point.y - z) < road.width / 2 + size + 8))) continue;
      add(stone, m.rock, x, h + size * .18, z, size, size * .63, size * .77, yaw, .13, tone);
      if (size > 8 && Math.abs(x) < 1700 && Math.abs(z) < 1460) world.solids.add(makeCircle(x, z, h - size * .18, size * .96, size * .67));
    } else if (clump > -.12 && random() > .42 && h < 260) {
      const size = 8 + random() ** .64 * 29;
      add(cylinder, m.bark, x, h + size * .3, z, size * .048, size * .61, size * .048, yaw, .025, tone);
      add(conifer, m.leaf, x, h + size * .62, z, size * .25, size * .71, size * .21, yaw, .032, tone);
      add(conifer, m.leaf, x + .36, h + size * .83, z, size * .17, size * .54, size * .16, yaw, -.04, tone);
      if (size > 17 && Math.abs(x) < 1700 && Math.abs(z) < 1460) world.solids.add(makeCircle(x, z, h, size * .7, size * .057 + .32));
    } else {
      for (let sprig = 0; sprig < 3; sprig++) {
        const size = 1.8 + random() * 3.6;
        add(grass, m.grass, x + sprig, h + size * .39, z + sprig * .58, size * .3, size, size * .19, yaw, sprig * .14, tone);
      }
    }
  }

  for (const { geo, mat, matrices, shades } of batches.values()) {
    const mesh = new T.InstancedMesh(geo, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
      shade.setScalar(shades[i]);
      mesh.setColorAt(i, shade);
    }
    mesh.castShadow = mat !== m.line && mat !== m.light && mat !== m.grass;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  return { materials: m, waterTime };
}
