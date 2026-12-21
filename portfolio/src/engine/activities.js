import { spawn } from '../world/worldData.js';

export class Activities {
  constructor(world) {
    this.world = world;
    const road = world.roads.find(item => item.bridge);
    this.courses = {
      road: {
        title: 'Bridge sprint', vehicle: 'coupe', start: spawn, radius: 22,
        gates: [.11, .23, .36, .49, .62, .75, .88, .98].map(fraction => {
          const index = Math.round((road.points.length - 1) * fraction);
          const point = road.points[index], prev = road.points[index - 1];
          return { ...point, angle: Math.atan2(point.y - prev.y, point.x - prev.x), z: world.surfaceAt(point.x, point.y).height + 5.5 };
        }),
      },
      air: {
        title: 'Valley flight', vehicle: 'jet', radius: 43,
        gates: [[-331,760,75], [-307,492,96], [-205,196,137], [102,-106,145], [385,-369,154], [726,-650,154]]
          .map(([x,y,z], i, all) => {
            const prev = all[i - 1] ?? [x,y + 100];
            return { x, y, z: Math.max(z, world.surfaceAt(x, y).height + 35), angle: Math.atan2(y - prev[1], x - prev[0]) };
          }),
      },
    };
    this.found = new Set();
    this.best = {};
    this.run = null;
    this.result = null;
  }

  start(id) {
    this.result = null;
    this.run = { id, index: 0, time: 0, started: false };
  }

  cancel() { this.run = null; }

  step(dt, physics) {
    const actor = physics.actor;
    if (physics.walking || physics.vehicleId === 'cycle') {
      for (const card of this.world.postcards) {
        if (Math.hypot(actor.x - card.x, actor.y - card.y) < 17) this.found.add(card.id);
      }
    }
    const run = this.run;
    if (!run) return;
    if (actor.speed > 2 || run.started) {
      run.started = true;
      run.time += dt;
    }
    const course = this.courses[run.id];
    const next = course.gates[run.index];
    const distance = Math.hypot(actor.x - next.x, actor.y - next.y, run.id === 'air' ? actor.z - next.z : 0);
    if (distance >= course.radius) return;
    run.index++;
    if (run.index === course.gates.length) {
      this.best[run.id] = Math.min(this.best[run.id] ?? Infinity, run.time);
      this.result = { id: run.id, time: run.time, best: this.best[run.id] };
      this.run = null;
    }
  }
}
