import * as T from '../vendor/three.module.min.js';
import { buildLandscape } from './landscape.js';
import { createVehicle, createWalker, GaragePreview } from './garage.js';
import { VEHICLES } from '../data/vehicles.js';
import { groundAt, runway } from './worldData.js';

const unit = new T.BoxGeometry();
const cameraPosition = new T.Vector3();
const cameraFocus = new T.Vector3();
const daylight = {
  sunset: [.62, .19, -.76, 1], rain: [.35, .73, -.58, .08],
  snow: [.42, .39, -.60, .42], sun: [.51, .46, -.65, 1],
  dusk: [.62, .13, -.76, .45], fog: [.54, .42, -.63, .08],
};

function skyMaterial() {
  return new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      sky: { value: new T.Color() }, horizon: { value: new T.Color() },
      sunColor: { value: new T.Color() }, direction: { value: new T.Vector3() },
      intensity: { value: 1 }, time: { value: 0 },
    },
    vertexShader: `
      varying vec3 vSky;
      void main() { vSky = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      varying vec3 vSky;
      uniform vec3 sky, horizon, sunColor, direction;
      uniform float intensity, time;
      void main() {
        vec3 p = normalize(vSky);
        float above = max(p.y, 0.0);
        vec3 color = mix(horizon, sky, pow(above, 0.53));
        float c = dot(p, direction);
        float sun = smoothstep(.99934, .99973, c);
        float halo = pow(max(c, 0.0), 24.0) * .28 + pow(max(c, 0.0), 150.0) * .34;
        float streak1 = sin(p.x * 21.0 + p.z * 18.0 + sin(p.y * 29.0 + time * .02));
        float streak2 = sin(p.y * 66.0 + p.x * 11.0 + sin(p.x * 31.0) * .3);
        float clouds = smoothstep(.32, .94, streak1 * streak2) * exp(-abs(p.y - .26) * 7.0);
        color = mix(color, horizon * 1.12, clouds * (.18 + (1.0 - intensity) * .20));
        color += sunColor * (sun * 1.65 + halo) * intensity;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export class PerspectiveRenderer {
  constructor(canvas, physics, world, theme, context) {
    this.canvas = canvas;
    this.physics = physics;
    this.world = world;
    const debug = context.getExtension('WEBGL_debug_renderer_info');
    const adapter = debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '';
    this.software = /swiftshader|llvmpipe|softpipe/i.test(adapter);
    this.renderer = new T.WebGLRenderer({ canvas, context, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene = new T.Scene();
    this.scene.fog = new T.FogExp2();
    this.camera = new T.PerspectiveCamera(52, 1, .65, 9800);
    this.zoom = 1;
    this.smoothZoom = 1;
    this.phase = 0;
    this.stride = 0;
    this.focus = new T.Vector3();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.sunDirection = new T.Vector3();
    this.light = new T.DirectionalLight();
    this.light.shadow.mapSize.set(this.software ? 512 : 1024, this.software ? 512 : 1024);
    Object.assign(this.light.shadow.camera, { left: -123, right: 123, top: 123, bottom: -123, near: 15, far: 620 });
    this.light.shadow.normalBias = .57;
    this.light.shadow.bias = -.00036;
    this.fill = new T.HemisphereLight();
    this.scene.add(this.light, this.light.target, this.fill);
    this.sky = new T.Mesh(new T.SphereGeometry(6300, 24, 12), skyMaterial());
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -8;
    this.scene.add(this.sky);
    Object.assign(this, buildLandscape(this.scene, world));
    this.person = createWalker();
    this.scene.add(this.person.group);

    this.props = physics.props.map(prop => {
      const mesh = new T.Mesh(unit, new T.MeshStandardMaterial({ color: prop.color, roughness: .9 }));
      mesh.scale.set(prop.sx, prop.sy, prop.sz);
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
      return mesh;
    });
    this.weatherPoints = new Float32Array(360 * 6);
    this.seeds = Array.from({ length: 360 }, () => [Math.random(), Math.random(), Math.random()]);
    const weatherGeometry = new T.BufferGeometry();
    weatherGeometry.setAttribute('position', new T.BufferAttribute(this.weatherPoints, 3).setUsage(T.DynamicDrawUsage));
    this.weather = new T.LineSegments(weatherGeometry, new T.LineBasicMaterial({ transparent: true, depthWrite: false }));
    this.weather.frustumCulled = false;
    this.scene.add(this.weather);

    const routeGeo = new T.BufferGeometry();
    routeGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(1200 * 3), 3).setUsage(T.DynamicDrawUsage));
    this.routeLine = new T.LineSegments(routeGeo, new T.LineBasicMaterial({ transparent: true, opacity: .81 }));
    this.routeLine.frustumCulled = false;
    this.scene.add(this.routeLine);
    this.lastRoute = null;
    this.activities = new T.Group();
    this.scene.add(this.activities);
    this.checkpoints = {};
    const gold = new T.MeshBasicMaterial({ color: '#ffd087', transparent: true });
    const gap = new T.MeshBasicMaterial({ color: '#dfe6f3', transparent: true, opacity: .46 });
    for (const [id, course] of Object.entries(physics.activities.courses)) {
      const collection = new T.Group();
      const radius = id === 'road' ? 9.6 : 22;
      const ring = new T.TorusGeometry(radius, id === 'road' ? .34 : .68, 6, 36, id === 'road' ? Math.PI : Math.PI * 2);
      for (const gate of course.gates) {
        const mesh = new T.Mesh(ring, gap);
        mesh.position.set(gate.x, gate.z, gate.y);
        mesh.rotation.y = -gate.angle - Math.PI / 2;
        collection.add(mesh);
      }
      this.checkpoints[id] = collection;
      this.activities.add(collection);
    }
    const postGeo = new T.OctahedronGeometry(2.15);
    this.postcards = world.postcards.map(card => {
      const marker = new T.Mesh(postGeo, gold);
      const base = world.surfaceAt(card.x, card.y).height + 7.1;
      marker.position.set(card.x, base, card.y);
      this.activities.add(marker);
      return { ...card, marker, base };
    });
    this.gateMaterials = { gold, gap };
    const shadowGeometry = new T.PlaneGeometry(1, 1, 4, 4).rotateX(-Math.PI / 2);
    this.groundShadow = new T.Mesh(shadowGeometry, new T.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      uniforms: { opacity: { value: .32 } },
      vertexShader: `
        varying vec2 tile;
        void main() { tile = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec2 tile;
        uniform float opacity;
        void main() { gl_FragColor = vec4(.06,.046,.056, (1.0-smoothstep(.13,.50,length(tile-.5))) * opacity); }`,
    }));
    this.groundShadow.frustumCulled = false;
    this.scene.add(this.groundShadow);

    this.setTheme(theme);
    this.setEcoMode(this.software);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
  }

  setTheme(theme) {
    this.theme = theme;
    const [x, y, z, intensity] = daylight[theme.weather];
    this.sunDirection.set(x, y, z).normalize();
    const uniforms = this.sky.material.uniforms;
    uniforms.sky.value.set(theme.sky);
    uniforms.horizon.value.set(theme.horizon);
    uniforms.sunColor.value.set(theme.sun);
    uniforms.intensity.value = intensity;
    uniforms.direction.value.copy(this.sunDirection);
    this.scene.fog.color.set(theme.fog);
    this.scene.fog.density = theme.fogDensity;
    this.light.color.set(theme.sun);
    this.light.intensity = theme.sunPower;
    this.fill.color.set(theme.fill);
    this.fill.groundColor.set(theme.ground);
    this.fill.intensity = theme.weather === 'rain' ? 1.7 : 1.45;
    for (const key of ['ground', 'rock', 'leaf', 'water']) this.materials[key].color.set(theme[key]);
    this.materials.grass.color.set(theme.ground).multiplyScalar(1.18);
    this.materials.road.color.set(theme.weather === 'rain' ? '#343d42' : '#45454b');
    this.materials.road.roughness = theme.weather === 'rain' ? .32 : .91;
    this.materials.curb.color.set(theme.weather === 'snow' ? '#bbc4cc' : '#aaa396');
    this.weather.material.color.set(theme.weather === 'rain' ? '#c1d8e0' : theme.weather === 'snow' ? '#f8fafb' : theme.sun);
    this.weather.material.opacity = theme.weather === 'rain' ? .47 : .61;
    this.routeLine.material.color.set(theme.bright);
    this.gateMaterials.gold.color.set(theme.bright);
    this.lastShadow = null;
  }

  setEcoMode(eco) {
    this.eco = eco;
    this.light.castShadow = !eco;
    this.renderer.shadowMap.enabled = !eco;
    if (eco && this.light.shadow.map) {
      this.light.shadow.map.dispose();
      this.light.shadow.map = null;
    }
    this.lastShadow = null;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    const portrait = this.camera.aspect < .88;
    this.camera.fov = portrait ? 64 : 52;
    // Frame the rider above the stacked travel controls on touch phones.
    if (portrait && matchMedia('(pointer: coarse)').matches) this.camera.setViewOffset(w, h, 0, Math.round(h * .105), w, h);
    else this.camera.clearViewOffset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.eco ? 1 : 1.5));
    this.renderer.setSize(w, h, false);
  }

  previewVehicle(canvas, id, theme) {
    return new GaragePreview(canvas, id, theme, this.renderer);
  }

  adjustZoom(delta) {
    this.zoom = T.MathUtils.clamp(this.zoom + delta, .72, 1.48);
  }

  drawRoute() {
    const path = this.physics.path;
    if (this.lastRoute === path && this.lastIndex === this.physics.pathIndex) return;
    const points = this.routeLine.geometry.attributes.position;
    let count = 0;
    for (let i = this.physics.pathIndex; i < path.length - 1 && count < points.count - 1; i += 2) {
      const a = path[i];
      const b = path[i + 1];
      points.setXYZ(count++, a.x, this.world.surfaceAt(a.x, a.y).height + .88, a.y);
      points.setXYZ(count++, b.x, this.world.surfaceAt(b.x, b.y).height + .88, b.y);
    }
    points.needsUpdate = true;
    this.routeLine.geometry.setDrawRange(0, count);
    this.lastRoute = path;
    this.lastIndex = this.physics.pathIndex;
  }

  updateWeather(actor) {
    const kind = this.theme.weather;
    const rain = kind === 'rain';
    const snow = kind === 'snow';
    const warm = kind === 'sun';
    const count = this.reduced.matches || !(rain || snow || warm) ? 0 : this.eco ? 95 : 360;
    const time = this.phase;
    for (let i = 0; i < count; i++) {
      const [a, b, c] = this.seeds[i];
      const x = actor.x + ((a + time * (rain ? .065 : .021)) % 1 - .5) * 260;
      const z = actor.y + (b - .5) * 260;
      const falling = ((c - time * (rain ? .44 : snow ? .067 : -.033)) % 1 + 1) % 1;
      const y = Math.max(groundAt(x, z), -9) + 2 + falling * 133;
      this.weatherPoints.set([x, y, z, x + (rain ? -1.1 : .2), y + (rain ? 8.8 : snow ? .68 : .28), z + (snow ? .58 : .2)], i * 6);
    }
    this.weather.geometry.setDrawRange(0, count * 2);
    if (count) this.weather.geometry.attributes.position.needsUpdate = true;
  }

  updateGroundShadow(car, spec) {
    const previous = this.lastGroundShadow;
    if (previous?.spec === spec && Math.abs(previous.x - car.x) + Math.abs(previous.y - car.y) < .15 &&
        Math.abs(previous.angle - car.angle) < .012 && Math.abs(previous.z - car.z) < .15 && previous.eco === this.eco) return;
    this.lastGroundShadow = { x: car.x, y: car.y, z: car.z, angle: car.angle, spec, eco: this.eco };
    const surface = this.world.surfaceAt(car.x, car.y);
    const height = Math.max(0, car.z - surface.height);
    const scale = 1 + Math.min(.48, height * .011);
    const f = Math.cos(car.angle), s = Math.sin(car.angle);
    const attr = this.groundShadow.geometry.attributes.position;
    const sizeX = spec.width * 1.33 * scale;
    const sizeY = spec.length * 1.19 * scale;
    for (let i = 0; i < attr.count; i++) {
      const fore = (Math.floor(i / 5) / 4 - .5) * sizeY;
      const side = (i % 5 / 4 - .5) * sizeX;
      const x = car.x + f * fore - s * side;
      const y = car.y + s * fore + f * side;
      const under = this.world.surfaceAt(x, y);
      attr.setXYZ(i, x, Math.max(under.height, under.water ? -10 : -Infinity) + .115, y);
    }
    this.groundShadow.material.uniforms.opacity.value = (this.eco ? .51 : .31) * Math.exp(-height * .011);
    attr.needsUpdate = true;
  }

  updateActivities() {
    const { found, run } = this.physics.activities;
    for (const [id, group] of Object.entries(this.checkpoints)) {
      group.visible = run?.id === id;
      if (!group.visible) continue;
      group.children.forEach((gate, i) => {
        gate.visible = i >= run.index && i <= run.index + 2;
        gate.material = i === run.index ? this.gateMaterials.gold : this.gateMaterials.gap;
      });
    }
    for (const { id, marker, base } of this.postcards) {
      marker.visible = !found.has(id);
      marker.position.y = base + Math.sin(this.phase * 1.9) * .7;
      marker.rotation.y = this.phase * .68;
    }
  }

  render(dt) {
    const { car, actor, walker, walking, vehicleId, props } = this.physics;
    if (!this.reduced.matches) this.phase += dt;
    this.waterTime.value = this.phase;
    this.sky.material.uniforms.time.value = this.phase;
    if (vehicleId !== this.lastVehicle) {
      this.vehicle?.dispose();
      this.vehicle = createVehicle(vehicleId);
      this.scene.add(this.vehicle.group);
      this.lastVehicle = vehicleId;
      this.lastShadow = null;
    }
    const spec = VEHICLES[vehicleId];
    this.vehicle.group.position.set(car.x, car.z + .09, car.y);
    this.vehicle.group.rotation.y = -car.angle - Math.PI / 2;
    this.vehicle.update(car, dt, !walking);
    this.updateGroundShadow(car, spec);
    this.updateActivities();

    this.person.group.visible = walking;
    if (walking) {
      this.stride += dt * walker.speed * .24;
      this.person.group.position.set(walker.x, walker.z + .05, walker.y);
      this.person.group.rotation.y = -walker.angle - Math.PI / 2;
      this.person.update(this.stride, this.reduced.matches ? 0 : walker.speed);
    }
    props.forEach((prop, i) => {
      this.props[i].position.set(prop.x, this.world.surfaceAt(prop.x, prop.y).height + prop.sy / 2, prop.y);
      this.props[i].rotation.y = prop.angle;
    });
    this.drawRoute();
    this.updateWeather(actor);

    const angle = walking ? actor.cameraAngle : actor.angle;
    const forward = Math.cos(angle), side = Math.sin(angle);
    const narrow = this.camera.aspect < .86;
    this.smoothZoom = T.MathUtils.lerp(this.smoothZoom, this.zoom, 1 - Math.exp(-dt * 7));
    const flying = !walking && spec.flight;
    const distance = (walking ? 44 : flying ? (spec.flight === 'jet' ? 97 : 57) : vehicleId === 'cycle' ? 56 : narrow ? 86 : 79)
      / this.smoothZoom + (walking ? 0 : actor.speed * .15);
    const shoulder = walking ? -8 : flying ? -9 : narrow ? -13 : -30;
    const x = actor.x - forward * distance - side * shoulder;
    const z = actor.y - side * distance + forward * shoulder;
    const actorY = walking ? this.person.group.position.y : this.vehicle.group.position.y;
    const camY = Math.max(this.world.surfaceAt(x, z).height + 11, actorY + (walking ? 17 : narrow ? 31 : 30) / this.smoothZoom);
    cameraPosition.set(x, camY, z);
    const lead = walking ? 19 : flying ? 29 : 41;
    const offset = walking ? -3 : narrow || flying ? -1 : -21;
    cameraFocus.set(actor.x + forward * lead - side * offset, actorY + (walking ? 7 : narrow ? 5 : 12),
      actor.y + side * lead + forward * offset);
    if (!this.cameraReady || this.camera.position.distanceToSquared(cameraPosition) > 166 ** 2) {
      this.camera.position.copy(cameraPosition);
      this.focus.copy(cameraFocus);
      this.cameraReady = true;
    } else {
      this.camera.position.lerp(cameraPosition, 1 - Math.exp(-dt * (walking ? 5 : 3.4)));
      this.focus.lerp(cameraFocus, 1 - Math.exp(-dt * 5));
    }
    this.camera.position.y = Math.max(this.camera.position.y, this.world.surfaceAt(this.camera.position.x, this.camera.position.z).height + 9);
    this.camera.lookAt(this.focus);
    this.sky.position.copy(this.camera.position);

    const sample = this.lastShadow;
    if (!sample || Math.hypot(sample.x - actor.x, sample.y - actor.y) > 3.8 || Math.abs(sample.angle - actor.angle) > .1) {
      this.lastShadow = { x: actor.x, y: actor.y, angle: actor.angle };
      this.light.target.position.set(actor.x, actorY, actor.y);
      this.light.position.copy(this.light.target.position).addScaledVector(this.sunDirection, 275);
      if (!this.eco) this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}

export function drawMap(ctx, world, physics, theme, w, h, local = false) {
  const { actor, car, walking, path, pathIndex } = physics;
  const b = world.bounds;
  const scale = local ? Math.min(w, h) / 480 : Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
  const midX = local ? actor.x : (b.minX + b.maxX) / 2;
  const midY = local ? actor.y : (b.minY + b.maxY) / 2;
  const x = value => (value - midX) * scale + w / 2;
  const y = value => (value - midY) * scale + h / 2;
  ctx.fillStyle = theme.deep;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = theme.water;
  ctx.globalAlpha = .55;
  ctx.beginPath();
  ctx.ellipse(x(496), y(-241), 460 * scale, 380 * scale, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalAlpha = 1;
  function trace(points, color, width) {
    if (!points.length) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x(points[0].x), y(points[0].y));
    for (const point of points.slice(1)) ctx.lineTo(x(point.x), y(point.y));
    ctx.stroke();
  }
  for (const road of world.roads) trace(road.points, '#a6a8a8', road.bridge ? 1 : 2);
  trace([{ x: runway.x, y: runway.y - runway.length / 2 }, { x: runway.x, y: runway.y + runway.length / 2 }], '#b8b9c2', 2.3);
  const run = physics.activities.run;
  if (run) {
    const gates = physics.activities.courses[run.id].gates.slice(run.index);
    trace(gates, theme.bright, 1.1);
    ctx.fillStyle = theme.bright;
    if (gates.length) ctx.fillRect(x(gates[0].x) - 2, y(gates[0].y) - 2, 4, 4);
  }
  if (local || w >= 380) {
    ctx.fillStyle = theme.bright;
    for (const card of world.postcards) if (!physics.activities.found.has(card.id)) {
      ctx.fillRect(x(card.x) - 1.7, y(card.y) - 1.7, 3.4, 3.4);
    }
  }
  trace(path.slice(pathIndex), theme.bright, 2);
  for (const stop of world.stops) {
    ctx.fillStyle = '#ddd8ce';
    ctx.beginPath();
    ctx.arc(x(stop.x), y(stop.y), 2.5, 0, 2 * Math.PI);
    ctx.fill();
    if (local || w >= 420) {
      ctx.font = '12px Inter, sans-serif';
      ctx.fillText(stop.name, x(stop.x) + 6, y(stop.y) - 6);
    }
  }
  if (walking) {
    ctx.fillStyle = '#adaba7';
    ctx.fillRect(x(car.x) - 2, y(car.y) - 2, 4, 4);
  }
  ctx.save();
  ctx.translate(x(actor.x), y(actor.y));
  ctx.rotate(actor.angle);
  ctx.fillStyle = theme.bright;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, 4.5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-5, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class MapRenderer {
  constructor(canvas, physics, world, theme) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.physics = physics;
    this.world = world;
    this.theme = theme;
  }
  setTheme(theme) { this.theme = theme; }
  setEcoMode(eco) { this.eco = eco; }
  adjustZoom() {}
  render() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    drawMap(this.ctx, this.world, this.physics, this.theme, w, h, true);
  }
}
