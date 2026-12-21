import { contact, makeCircle } from './bodies.js';

export function roadClear(world, props, from, to, radius, includeStart = false) {
  const steps = Math.max(1, Math.ceil(Math.hypot(from.x - to.x, from.y - to.y) / 5.5));
  for (let i = includeStart ? 0 : 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const surface = world.surfaceAt(x, y);
    const b = world.bounds;
    if (surface.water || x < b.minX + radius || x > b.maxX - radius || y < b.minY + radius || y > b.maxY - radius) return false;
    const probe = makeCircle(x, y, surface.height, 6, radius);
    for (const obstacle of world.solids.near(probe)) if (contact(probe, obstacle)) return false;
    for (const prop of props) if (contact(probe, prop)) return false;
  }
  return true;
}

export function findDetour(world, props, start, targets, radius) {
  const cell = 10;
  const neighbors = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const costToRoad = point => Math.min(...targets.map(target => distance(point,target.point)));
  const origin = { x:start.x, y:start.y, i:0, j:0, g:0, score:costToRoad(start), prev:null };
  const queue = [origin], best = new Map([['0,0',0]]);
  for (let attempts = 0; queue.length && attempts < 440; attempts++) {
    queue.sort((a,b) => b.score-a.score);
    const current = queue.pop();
    if (current.g !== best.get(`${current.i},${current.j}`)) continue;
    const target = targets.find(target => distance(current,target.point) < 23 &&
      roadClear(world,props,current,target.point,radius,true));
    if (target) {
      const path = [target.point];
      for (let n=current; n.prev; n=n.prev) path.unshift(n);
      const clear = [];
      let anchor=start;
      while (path.length) {
        let i=path.length-1;
        while (i>0 && !roadClear(world,props,anchor,path[i],radius)) i--;
        anchor=path[i]; clear.push(anchor); path.splice(0,i+1);
      }
      return { points:clear, resume:target.index };
    }
    for (const [dx,dy] of neighbors) {
      const i=current.i+dx, j=current.j+dy;
      if (Math.abs(i)>12 || Math.abs(j)>12) continue;
      const key=`${i},${j}`;
      const next={ i,j,x:start.x+i*cell,y:start.y+j*cell,prev:current };
      const surface=world.surfaceAt(next.x,next.y);
      const height=world.surfaceAt(current.x,current.y).height;
      next.g=current.g+Math.hypot(dx,dy)*cell*(surface.paved?1:1.22) + Math.abs(surface.height-height)*.75;
      if (next.g >= (best.get(key)??Infinity) || !roadClear(world,props,current,next,radius)) continue;
      next.score=next.g+costToRoad(next);
      best.set(key,next.g); queue.push(next);
    }
  }
  return null;
}
