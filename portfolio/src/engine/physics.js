import { angleDiff, clamp, lerp } from './math.js';
import { DEFAULT_VEHICLE, VEHICLES } from '../data/vehicles.js';
import { spawn, takeoffSpawn } from '../world/worldData.js';
import { contact, makeBox, makeCircle, resolveContact } from './bodies.js';
import { findDetour, roadClear } from './detour.js';
import { Activities } from './activities.js';

const approach = (value, target, maximum) => value + clamp(target - value, -maximum, maximum);
const blend = (dt, rate) => 1 - Math.exp(-dt * rate);

export class PhysicsWorld {
  constructor(world) {
    this.world = world;
    this.vehicleId = DEFAULT_VEHICLE;
    this.car = {};
    this.walker = {};
    this.walking = false;
    this.props = world.props.map(prop => ({ ...prop, vx: 0, vy: 0, angle: 0 }));
    this.activities = new Activities(world);
    this.reset();
  }

  get actor() { return this.walking ? this.walker : this.car; }

  get spec() { return VEHICLES[this.vehicleId]; }
  get airborne() { return this.car.airborne; }

  resetVehicle(position) {
    Object.assign(this.car, position, {
      vx: 0, vy: 0, vz: 0, speed: 0, steer: 0, pitch: 0, roll: 0, slip: 0,
      airborne: false, z: this.world.surfaceAt(position.x, position.y).height,
    });
    this.updateGround(this.car, this.spec);
  }

  reset() {
    this.vehicleId = DEFAULT_VEHICLE;
    this.resetVehicle(spawn);
    Object.assign(this.walker, spawn, { vx: 0, vy: 0, speed: 0, cameraAngle: spawn.angle, z: this.car.z });
    this.walking = false;
    this.cancelRoute();
    this.activities.cancel();
    this.activities.result = null;
    this.props.forEach((prop, i) => Object.assign(prop, this.world.props[i], { vx: 0, vy: 0, angle: 0 }));
  }

  startActivity(id) {
    const course = this.activities.courses[id];
    if (!course) return;
    this.selectVehicle(course.vehicle);
    if (course.start) this.resetVehicle(course.start);
    this.activities.start(id);
  }

  cancelRoute() {
    this.path = [];
    this.destination = null;
    this.routeBlocked = false;
    this.arrived = null;
    this.pathIndex = 0;
    this.routeReverse = false;
    this.avoidance = { cooldown: 0, stalled: 0, backup: 0, path: null, attempts: 0 };
  }

  goTo(id) {
    this.routeBlocked = false;
    const actor = this.actor;
    if (!this.walking && this.spec.flight) {
      const target = this.world.stops.find(stop => stop.id === id);
      this.path = target ? [{ x: actor.x, y: actor.y }, target] : [];
    } else this.path = this.world.route(actor.x, actor.y, id);
    this.pathIndex = 0;
    this.routeReverse = false;
    this.avoidance = { cooldown: 0, stalled: 0, backup: 0, path: null, attempts: 0 };
    this.destination = this.path.length ? id : null;
    this.arrived = null;
  }

  setWalking(walking) {
    if (this.walking === walking) return true;
    if (walking && this.airborne) return false;
    const car = this.car;
    if (walking) {
      const side = { x: -Math.sin(car.angle), y: Math.cos(car.angle) };
      const step = this.spec.width / 2 + 5;
      const offsets = [step, -step, step + 6, -step - 6];
      const offset = offsets.find(d => {
        const x = car.x + side.x * d, y = car.y + side.y * d;
        const surface = this.world.surfaceAt(x, y);
        const body = makeCircle(x, y, surface.height, 10.5, 2.55);
        return !surface.water && ![...this.world.solids.near(body)].some(solid => contact(body, solid));
      });
      if (offset === undefined) return false;
      Object.assign(this.walker, { x: car.x + side.x * offset, y: car.y + side.y * offset,
        angle: car.angle, cameraAngle: car.angle, vx: 0, vy: 0, speed: 0 });
      this.walker.z = this.world.surfaceAt(this.walker.x, this.walker.y).height;
      Object.assign(car, { vx: 0, vy: 0, speed: 0, steer: 0, pitch: 0, roll: 0 });
    }
    this.cancelRoute();
    this.activities.cancel();
    this.walking = walking;
    return true;
  }

  selectVehicle(id) {
    if (!Object.hasOwn(VEHICLES, id)) return;
    const movingAircraft = this.airborne;
    const former = this.vehicleId;
    this.walking = false;
    this.cancelRoute();
    this.activities.cancel();
    this.activities.result = null;
    this.vehicleId = id;
    const location = id === 'jet' ? takeoffSpawn : movingAircraft || former === 'jet' ? spawn : this.car;
    this.resetVehicle(location);
  }

  guide(actor, input, dt) {
    if (Math.abs(input.throttle) > .08 || Math.abs(input.steer) > .08 || input.brake || input.boost || input.descend) {
      if (this.destination || this.arrived) this.cancelRoute();
      return null;
    }
    if (!this.destination) return null;
    const end = this.path.at(-1);
    const remaining = Math.hypot(actor.x - end.x, actor.y - end.y);
    if (!this.walking && this.spec.flight) {
      const drone = this.spec.flight === 'drone';
      const targetAngle = Math.atan2(end.y - actor.y, end.x - actor.x);
      const diff = angleDiff(actor.angle, targetAngle);
      const floor = this.world.surfaceAt(actor.x, actor.y).height;
      const ahead = this.world.surfaceAt(actor.x + Math.cos(actor.angle) * 105, actor.y + Math.sin(actor.angle) * 105).height;
      const level = Math.max(floor, ahead) + (drone && remaining < 70 ? 12 : drone ? 69 : 105);
      if (remaining < (drone ? 19 : 68) && (!drone || actor.speed < 18)) {
        const stop = this.destination;
        this.cancelRoute();
        this.arrived = stop;
        return drone ? { throttle: 0, steer: 0, descend: true } : { throttle: .25, steer: 0 };
      }
      return {
        steer: this.airborne || drone ? clamp(diff * 1.34, -1, 1) : 0,
        throttle: drone ? Math.min(.94, remaining / 87) * Math.max(.09, Math.cos(diff)) : 1,
        boost: actor.z < level - 3 && (!drone || remaining > 30), descend: drone && actor.z > level + 8,
      };
    }
    if (remaining < (this.walking ? 5 : 12) && actor.speed < 8) {
      const stop = this.destination;
      this.cancelRoute();
      this.arrived = stop;
      actor.vx = actor.vy = 0;
      return null;
    }
    let nearest = Infinity;
    const until = Math.min(this.path.length, this.pathIndex + 7);
    const start = this.pathIndex;
    for (let i = start; i < until; i++) {
      const point = this.path[i];
      const distance = Math.hypot(actor.x - point.x, actor.y - point.y);
      if (distance < nearest) {
        this.pathIndex = i;
        nearest = distance;
      }
    }
    const distanceLeft = (this.path.length - this.pathIndex - 1) * 8.8;
    const lookAhead = this.walking ? 1 : 3 + Math.floor(actor.speed / 30);
    const index = Math.min(this.path.length - 1, this.pathIndex + lookAhead);
    const state = this.avoidance;
    const groundCar = !this.walking;
    let point = this.path[index];
    if (groundCar) {
      state.cooldown -= dt;
      state.stalled = actor.speed < 2.8 && remaining > 15 ? state.stalled + dt : 0;
      if (state.backup > 0) {
        state.backup -= dt;
        return { throttle: -.76, steer: state.turn, brake: false, maneuver: true };
      }
      if (state.path?.points.length && Math.hypot(actor.x-state.path.points[0].x, actor.y-state.path.points[0].y) < 13) {
        state.path.points.shift();
        if (!state.path.points.length) {
          this.pathIndex = state.path.resume;
          state.path = null;
        }
      }
      const width = this.spec.width / 2 + 1.9;
      const candidates = this.path.slice(this.pathIndex + 2, this.pathIndex + 20)
        .map((point,i) => ({point,index:this.pathIndex+2+i})).reverse();
      if (!candidates.length) candidates.push({point:end,index:this.path.length-1});
      const probe = state.path?.points[0] ?? this.path[Math.min(this.path.length - 1,this.pathIndex+2)];
      if (state.path) {
        const distance = Math.hypot(actor.x - probe.x, actor.y - probe.y);
        if (probe !== state.bestPoint || distance < state.bestDistance - 2.2) {
          state.bestPoint = probe;
          state.bestDistance = distance;
          state.wait = 0;
        } else state.wait += dt;
        if (state.wait > 4.2) state.stalled = Math.max(state.stalled, 1.36);
      }
      if (state.cooldown <= 0) {
        state.cooldown = .38;
        const props = this.props.map(prop => this.propBody(prop));
        const centerline = this.path.slice(this.pathIndex + 1, this.pathIndex + 16);
        const blocked = !state.path && centerline.some(node =>
          !roadClear(this.world, props, node, node, this.spec.width / 2 + .45, true));
        if (blocked || state.stalled > 1.35) {
          const detour = findDetour(this.world, props, actor, candidates, width + 2.6);
          if (detour && !state.path) {
            state.path = detour;
            state.stalled = 0;
          } else if (state.stalled > 1.35) {
            if (state.attempts >= 10) {
              this.cancelRoute();
              this.routeBlocked = true;
              return { throttle:0, steer:0, brake:true };
            }
            state.stalled = 0;
            state.path = null;
            state.backup = 1.35 + Math.min(1.1,state.attempts*.20);
            const side = angleDiff(actor.angle,Math.atan2(probe.y-actor.y,probe.x-actor.x)) < 0 ? 1 : -1;
            state.turn = state.attempts++ % 2 ? -side : side;
            return { throttle: -.76, steer: state.turn, brake: false, maneuver: true };
          }
        }
      }
      point = state.path?.points[0] ?? point;
    }
    const angle = Math.atan2(point.y - actor.y, point.x - actor.x);
    if (this.walking) return { angle, speed: Math.min(51, Math.max(remaining, distanceLeft) * 4.2) };
    const diff = angleDiff(actor.angle, angle);
    const reverse = Math.abs(diff) > (state.path ? (this.routeReverse ? 1.28 : 1.88) : (this.routeReverse ? 1.36 : 1.92));
    this.routeReverse = reverse;
    const steeringDiff = reverse ? angleDiff(actor.angle + Math.PI, angle) : diff;
    const speed = Math.min(reverse ? 23 : state.path ? 30 : 69 / (1 + Math.abs(steeringDiff) * 1.45),
      Math.sqrt(2 * 18 * Math.max(Math.max(remaining, distanceLeft) - 8, 1)));
    return {
      throttle: (reverse ? -1 : 1) * clamp((speed - actor.speed) / (state.path ? 7 : 13), .07, .82),
      steer: clamp(steeringDiff * (reverse ? -2.45 : 2.45), -1, 1),
      brake: actor.speed > speed + 3,
      maneuver: Boolean(state.path),
    };
  }

  step(dt, input, sound) {
    const actor = this.actor;
    const guided = this.guide(actor, input, dt);
    const before = { x: actor.x, y: actor.y };
    if (this.walking) this.stepWalking(actor, input, guided, dt);
    else if (this.spec.flight) this.stepFlight(actor, guided ?? input, dt);
    else this.stepDriving(actor, guided ?? input, dt);
    actor.x += actor.vx * dt;
    actor.y += actor.vy * dt;
    this.stepProps(dt);
    this.resolvePosition(actor, before, sound);
    actor.speed = Math.hypot(actor.vx, actor.vy);

    const surface = this.world.surfaceAt(actor.x, actor.y);
    if (this.walking) actor.z = surface.height;
    else if (this.spec.flight) {
      const floor = this.spec.flight === 'jet' && !surface.water
        ? this.groundSamples(actor, this.spec).center : surface.height;
      const landing = surface.water ? Math.max(floor, -9.8) : floor;
      if (actor.z <= landing) {
        const hardLanding = actor.airborne && actor.vz < -21;
        actor.z = landing;
        actor.vz = 0;
        actor.airborne = surface.water;
        if (hardLanding) {
          actor.vx *= .66; actor.vy *= .66;
          sound?.playBump(.62);
        }
      }
      if (this.spec.flight === 'jet' && !actor.airborne) this.updateGround(actor, this.spec);
    } else this.updateGround(actor, this.spec, dt);

    const gate = this.activities.run?.index;
    const visited = this.activities.found.size;
    this.activities.step(dt, this);
    if ((gate !== undefined && gate !== this.activities.run?.index) || visited !== this.activities.found.size) {
      sound?.playChime(660, .24);
    }
    if (sound) {
      if (this.walking || this.vehicleId === 'cycle') sound.silenceEngine();
      else sound.updateEngine(actor.speed / this.spec.limit);
    }
  }

  groundSamples(car, spec) {
    const f = Math.cos(car.angle), s = Math.sin(car.angle);
    const wheelbase = spec.wheelbase ?? 1;
    const width = spec.tire && spec.width > 5 ? spec.width * .47 : 0;
    const front = (spec.frontTrack ?? width * 2) / 2;
    const rear = (spec.rearTrack ?? width * 2) / 2;
    const floor = (fore, side) => this.world.surfaceAt(car.x + f * fore - s * side, car.y + s * fore + f * side).height;
    const wheels = [
      floor(wheelbase / 2, -front), floor(-wheelbase / 2, -rear),
      floor(wheelbase / 2, front), floor(-wheelbase / 2, rear),
    ];
    const [fl, rl, fr, rr] = wheels;
    const middle = (fl + fr + rl + rr) / 4;
    const pitch = Math.atan2((fl + fr - rl - rr) / 2, wheelbase);
    const roll = front + rear ? Math.atan2((fr + rr - fl - rl) / 2, front + rear) : 0;
    return {
      wheels, pitch: clamp(pitch, -.52, .52), roll: clamp(roll, -.44, .44),
      center: Math.max(middle, floor(0, 0) - .24, Math.max(...wheels) - (this.vehicleId === 'truck' ? 2.8 : 1.45)),
    };
  }

  updateGround(car, spec, dt = 0) {
    const previous = car.ground;
    car.ground = this.groundSamples(car, spec);
    const support = car.ground.center + .045;
    if (!dt || !previous) {
      car.z = support;
      car.vz = 0;
      return;
    }
    // Unsprung tires follow their contact patches. The chassis can unload over a crest.
    const descending = car.vz - 63.75 * dt;
    const next = car.z + descending * dt;
    if (next <= support) {
      car.vz = clamp((support - car.z) / dt, 0, this.vehicleId === 'truck' ? 22 : 14);
      car.z = support;
    } else {
      car.vz = descending;
      car.z = next;
      const rate = 1 - Math.exp(-dt * 5);
      car.ground.pitch = lerp(previous.pitch, car.ground.pitch, rate);
      car.ground.roll = lerp(previous.roll, car.ground.roll, rate);
    }
  }

  stepFlight(car, input, dt) {
    const { flight, acceleration, takeoff, limit } = this.spec;
    const drone = flight === 'drone';
    const lift = Number(!!input.boost) - Number(!!input.descend);
    if (drone) {
      car.angle += input.steer * dt * 1.67;
      const speed = input.brake ? 0 : input.throttle * (input.throttle < 0 ? limit * .39 : limit);
      car.vx = lerp(car.vx, Math.cos(car.angle) * speed, blend(dt, .66));
      car.vy = lerp(car.vy, Math.sin(car.angle) * speed, blend(dt, .66));
      car.vz = lerp(car.vz, lift * 33, blend(dt, 3.4));
      car.roll = lerp(car.roll, -input.steer * .29 * Math.min(car.speed / 36, 1), blend(dt, 4.6));
      car.pitch = lerp(car.pitch, input.throttle * -.25, blend(dt, 4.2));
    } else {
      const wantsLift = lift > 0 && car.speed >= takeoff;
      if (wantsLift) car.airborne = true;
      const banking = input.steer * (car.airborne ? .68 : .11);
      car.roll = lerp(car.roll, -banking, blend(dt, 3.8));
      car.steer = lerp(car.steer, input.steer * .42, blend(dt, 5));
      const yawRate = car.airborne ? banking * .84 * clamp(car.speed / 110, .3, 1.3)
        : Math.tan(car.steer) * car.speed / 20;
      car.angle += clamp(yawRate, -.9, .9) * dt;
      const throttle = clamp(input.throttle, 0, 1);
      const drag = 3 + car.speed * car.speed * .00041 + (input.brake || input.throttle < -.2 ? 31 : 0);
      const speed = clamp(car.speed + (throttle * acceleration - drag) * dt, 0, limit);
      car.vx = Math.cos(car.angle) * speed;
      car.vy = Math.sin(car.angle) * speed;
      const stall = car.speed < takeoff * .81;
      const climb = !car.airborne ? 0 : stall ? -29 : lift * (lift > 0 ? 43 : 38);
      car.vz = lerp(car.vz, climb, blend(dt, 2.1));
      car.pitch = lerp(car.pitch, car.airborne ? clamp(car.vz / Math.max(speed, 46), -.34, .32) : 0, blend(dt, 4.5));
    }
    car.z = Math.min(car.z + car.vz * dt, 420);
    if (drone && car.z > this.world.surfaceAt(car.x, car.y).height + .9) car.airborne = true;
  }

  stepWalking(actor, input, guided, dt) {
    const forward = actor.cameraAngle;
    const length = Math.hypot(input.throttle, input.steer);
    const angle = guided?.angle ?? forward + Math.atan2(input.steer, input.throttle);
    const speed = guided?.speed ?? Math.min(length, 1) * (input.boost ? 73 : 51);
    actor.vx = lerp(actor.vx, Math.cos(angle) * speed, blend(dt, 10));
    actor.vy = lerp(actor.vy, Math.sin(angle) * speed, blend(dt, 10));
    if (speed > .5) actor.angle += angleDiff(actor.angle, angle) * blend(dt, 12);
    if (guided) actor.cameraAngle += angleDiff(actor.cameraAngle, angle) * blend(dt, 2.5);
  }

  stepDriving(car, input, dt) {
    const spec = VEHICLES[this.vehicleId];
    const surface = this.world.surfaceAt(car.x, car.y);
    const groundGrip = surface.water ? .25 : surface.paved ? 1 : this.vehicleId === 'truck' ? .78 : .54;
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    let forward = car.vx * fx + car.vy * fy;
    let sideways = car.vy * fx - car.vx * fy;
    const speed = Math.abs(forward);
    const braking = input.brake || (input.throttle < -.06 && forward > 2.5) || (input.throttle > .06 && forward < -2.5);
    const limit = surface.paved ? spec.limit : spec.limit * .63;
    const slope = (this.world.surfaceAt(car.x + fx * 4, car.y + fy * 4).height -
      this.world.surfaceAt(car.x - fx * 4, car.y - fy * 4).height) / 8;
    const drag = 1.45 + (surface.paved ? 0 : 3.5) + speed * speed * .00048;
    const torque = spec.acceleration * (1 - .48 * Math.min(speed / limit, 1)) * Math.sqrt(groundGrip);
    const gas = braking ? 0 : input.throttle * torque * (input.throttle < 0 ? .88 : 1);
    let next = approach(forward, 0, (braking ? spec.braking * (.4 + groundGrip * .6) : drag) * dt);
    if (!braking) next += (gas - clamp(slope, -.36, .36) * (speed > 2.5 || gas ? 24 : 0)) * dt;
    next = clamp(next, -(this.vehicleId === 'cycle' ? 23 : surface.paved ? 32 : 23), Math.max(limit, forward - 13 * dt));
    if (next > limit) next = approach(next, limit, 13 * dt);

    const steeringLimit = (input.maneuver ? .84 : .49) / (1 + (speed / 64) ** 1.6);
    car.steer = lerp(car.steer, input.steer * steeringLimit, blend(dt, 6.8));
    const yaw = clamp(next / spec.wheelbase * Math.tan(car.steer), -1.19, 1.19) * dt * Math.sqrt(groundGrip);
    car.angle += yaw;
    sideways = sideways * Math.exp(-dt * spec.grip * groundGrip) - Math.sin(yaw) * next * (.2 + .31 * (1 - groundGrip));
    const dx = Math.cos(car.angle);
    const dy = Math.sin(car.angle);
    car.vx = dx * next - dy * sideways;
    car.vy = dy * next + dx * sideways;
    car.pitch = lerp(car.pitch, clamp((next - forward) / dt * .0014, -.11, .12), blend(dt, 6));
    car.roll = lerp(car.roll, clamp(yaw / dt * -.10 * Math.min(speed / 39, 1), -.10, .10), blend(dt, 5.5));
    car.slip = sideways;
  }

  actorBody(actor, spec = this.spec, walking = this.walking) {
    const floor = this.world.surfaceAt(actor.x, actor.y).height;
    if (walking) return makeCircle(actor.x, actor.y, floor, 10.5, 2.55);
    const z = Math.max(actor.z, floor - .2) - .2;
    const wheelAllowance = this.vehicleId === 'truck' ? 2.6 : spec.flight || this.vehicleId === 'cycle' ? 0 : 1.3;
    return makeBox(actor.x, actor.y, z, spec.height, spec.width + wheelAllowance, spec.length * .94, actor.angle);
  }

  propBody(prop) {
    return Object.assign(makeBox(prop.x, prop.y, this.world.surfaceAt(prop.x, prop.y).height, prop.sy,
      prop.sx, prop.sz, -prop.angle + Math.PI / 2), { vx: prop.vx, vy: prop.vy });
  }

  stepProps(dt) {
    for (const prop of this.props) {
      if (Math.abs(prop.vx) + Math.abs(prop.vy) < .03) continue;
      const nx = prop.x + prop.vx * dt, ny = prop.y + prop.vy * dt;
      if (this.world.surfaceAt(nx, ny).water) {
        prop.vx = prop.vy = 0;
        continue;
      }
      Object.assign(prop, { x: nx, y: ny });
      const body = this.propBody(prop);
      for (const solid of this.world.solids.near(body)) {
        const hit = contact(body, solid);
        if (hit) resolveContact(body, solid, hit, 1, 0);
      }
      for (const other of this.props) {
        if (other === prop) continue;
        const next = this.propBody(other);
        const hit = contact(body, next);
        if (hit) {
          resolveContact(body, next, hit, 1 / prop.sy, 1 / other.sy);
          Object.assign(other, { x: next.x, y: next.y, vx: next.vx, vy: next.vy });
        }
      }
      const friction = Math.exp(-dt * 3.8);
      Object.assign(prop, { x: body.x, y: body.y, vx: body.vx * friction, vy: body.vy * friction });
    }
  }

  resolvePosition(actor, before, sound) {
    const body = this.actorBody(actor);
    body.vx = actor.vx;
    body.vy = actor.vy;
    const bounds = this.world.bounds;
    const radius = body.radius;
    const limitX = clamp(body.x, bounds.minX + radius, bounds.maxX - radius);
    const limitY = clamp(body.y, bounds.minY + radius, bounds.maxY - radius);
    if (limitX !== body.x) body.vx = 0;
    if (limitY !== body.y) body.vy = 0;
    Object.assign(body, { x: limitX, y: limitY });

    const mass = this.walking ? .08 : this.spec.mass;
    let impact = 0;
    for (let iteration = 0; iteration < 3; iteration++) {
      let changed = false;
      const candidates = this.world.solids.near(body);
      if (this.walking) candidates.add(this.actorBody(this.car, this.spec, false));
      for (const solid of candidates) {
        const hit = contact(body, solid);
        if (!hit) continue;
        impact = Math.max(impact, resolveContact(body, solid, hit, 1 / mass, 0));
        changed = true;
      }
      for (const prop of this.props) {
        const target = this.propBody(prop);
        const hit = contact(body, target);
        if (!hit) continue;
        const movable = ![...this.world.solids.near(target)].some(solid => contact(target, solid));
        impact = Math.max(impact, resolveContact(body, target, hit, 1 / mass, movable ? 1 / .13 : 0));
        if (movable && !this.world.surfaceAt(target.x, target.y).water) {
          Object.assign(prop, { x: target.x, y: target.y, vx: target.vx, vy: target.vy });
        }
        changed = true;
      }
      if (!changed) break;
    }
    if ((this.walking || !this.spec.flight || this.spec.flight === 'jet' && !this.airborne) &&
        this.world.surfaceAt(body.x, body.y).water) {
      if (!this.world.surfaceAt(body.x, before.y).water) {
        body.y = before.y;
        body.vy = 0;
      } else if (!this.world.surfaceAt(before.x, body.y).water) {
        body.x = before.x;
        body.vx = 0;
      } else {
        Object.assign(body, { ...before, vx: 0, vy: 0 });
      }
    }

    Object.assign(actor, { x: body.x, y: body.y, vx: body.vx, vy: body.vy });
    if (impact > 19 && !this.walking) {
      actor.pitch = Math.min(actor.pitch + impact * .0007, .12);
      sound?.playBump(Math.min(impact / 135, .75));
    }
  }
}
