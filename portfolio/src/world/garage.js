import * as T from '../vendor/three.module.min.js';
import { VEHICLES } from '../data/vehicles.js';

const box = new T.BoxGeometry();
const tire = new T.CylinderGeometry(1, 1, 1, 24).rotateZ(Math.PI / 2);
const chrome = new T.CylinderGeometry(1, 1, 1, 16).rotateZ(Math.PI / 2);
const tube = new T.CylinderGeometry(1, 1, 1, 12);
const sphere = new T.SphereGeometry(1, 20, 12);
const rim = new T.TorusGeometry(1, .095, 9, 28).rotateY(Math.PI / 2);
const person = { jacket: '#c76058', jeans: '#292c36', skin: '#b98c70', cap: '#38353b', shoes: '#25272b' };
const axisY = new T.Vector3(0, 1, 0);
const direction = new T.Vector3();
const basic = (color) => new T.MeshBasicMaterial({ color });
const standard = (color, metalness = .04, roughness = .78) => new T.MeshStandardMaterial({ color, metalness, roughness });

function piece(parent, geo, mat, x, y, z, sx, sy, sz) {
  const mesh = new T.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function bodyGeometry(w, l, h, rear, front, bevel) {
  const shape = new T.Shape();
  shape.moveTo(-w * front, l * .5);
  shape.lineTo(w * front, l * .5);
  shape.lineTo(w * .49, l * .32);
  shape.lineTo(w * .5, -l * .32);
  shape.lineTo(w * rear, -l * .5);
  shape.lineTo(-w * rear, -l * .5);
  shape.lineTo(-w * .50, -l * .32);
  shape.lineTo(-w * .49, l * .32);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSegments: 2, bevelThickness: bevel * .65, bevelSize: bevel }).rotateX(-Math.PI / 2);
}

function fenderPanel(length, wheelbase, wheelRadius, base, shoulder) {
  const shape = new T.Shape();
  const arch = wheelRadius + .48;
  shape.moveTo(-length / 2, base);
  for (const center of [-wheelbase / 2, wheelbase / 2]) {
    shape.lineTo(center - arch, base);
    for (let i = 1; i <= 14; i++) {
      const angle = Math.PI * (1 - i / 14);
      shape.lineTo(center + Math.cos(angle) * arch, base + Math.sin(angle) * (wheelRadius * 2 + .28 - base));
    }
  }
  shape.lineTo(length / 2, base);
  shape.lineTo(length / 2, shoulder - .22);
  shape.lineTo(length * .37, shoulder);
  shape.lineTo(-length * .37, shoulder);
  shape.lineTo(-length / 2, shoulder - .22);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth: .65, bevelEnabled: false }).rotateY(Math.PI / 2);
}

function windowGeometry(w, l, h, rearSlope, frontSlope) {
  const base = w * .50;
  const upper = w * .415;
  const nose = -l * .50;
  const tail = l * .50;
  const positions = [
    -base, 0, nose, base, 0, nose, base, 0, tail, -base, 0, tail,
    -upper, h, nose + frontSlope, upper, h, nose + frontSlope,
    upper, h, tail - rearSlope, -upper, h, tail - rearSlope,
  ];
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex([0,5,1, 0,4,5, 1,6,2, 1,5,6, 2,7,3, 2,6,7, 3,4,0, 3,7,4, 4,7,6, 4,6,5]);
  geo.computeVertexNormals();
  return geo;
}

function avatarHead(parent, skin, cap, x, y, z) {
  piece(parent, sphere, skin, x, y, z, .93, 1.03, .88);
  piece(parent, sphere, cap, x, y + .60, z + .12, 1.02, .63, .97);
  piece(parent, box, cap, x, y + .32, z - .75, 1.46, .15, .66);
}

function poseRod(mesh, a, b, radius) {
  direction.subVectors(b, a);
  const length = direction.length();
  mesh.position.copy(a).lerp(b, .5);
  mesh.quaternion.setFromUnitVectors(axisY, direction.normalize());
  mesh.scale.set(radius, length, radius);
}

function rod(parent, mat, a, b, radius) {
  const mesh = piece(parent, tube, mat, 0, 0, 0, 1, 1, 1);
  poseRod(mesh, new T.Vector3(...a), new T.Vector3(...b), radius);
  return mesh;
}

function specialty(id, frame, m, unique) {
  const p = (geometry, key, ...args) => piece(frame, geometry, m[key], ...args);
  let phase = 0;
  const spin = [];
  if (id === 'drone') {
    p(sphere, 'paint', 0, 1.69, 0, 2.5, 1.05, 3.1);
    p(box, 'trim', 0, 1.25, .29, 3.6, .66, 4.25);
    p(box, 'roof', 0, 2.48, .32, 1.5, .27, 2.1);
    p(sphere, 'glass', 0, .95, -2.65, .75, .68, .79);
    p(sphere, 'trim', 0, .95, -3.15, .4, .39, .28);
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const x = side * 4.65, z = end * 4.62;
      rod(frame, m.trim, [side * 1.38, 1.47, end * 1.2], [x, 1.9, z], .37);
      p(tube, 'steel', x, 1.98, z, .63, .77, .63);
      p(tube, end < 0 ? 'lamp' : 'red', x, 2.11, z, .65, .14, .65);
      rod(frame, m.trim, [side * 3.64, 1.72, end * 3.8], [side * 3.58, .14, end * 4.34], .17);
      p(box, 'trim', side * 3.58, .10, end * 4.34, .68, .18, 2.24);
      const rotor = new T.Group();
      rotor.position.set(x, 2.63, z);
      frame.add(rotor);
      for (let i = 0; i < 3; i++) {
        const blade = new T.Group();
        blade.rotation.y = i * Math.PI * 2 / 3;
        rotor.add(blade);
        piece(blade, box, m.trim, 0, 0, 1.04, .37, .10, 1.93).rotation.y = .18;
        piece(blade, box, m.roof, 0, 0, 1.95, .31, .12, .22);
      }
      spin.push({ rotor, direction: side * end });
    }
    return (car, dt) => {
      frame.rotation.set(car.pitch, 0, car.roll);
      for (const { rotor, direction: sign } of spin) rotor.rotation.y += dt * (car.airborne ? 39 : 7) * sign;
    };
  }
  if (id === 'jet') {
    p(sphere, 'paint', 0, 4.08, -.55, 2.86, 2.25, 17.0);
    p(sphere, 'trim', 0, 3.95, -13.9, 1.74, 1.37, 4.15);
    p(sphere, 'glass', 0, 5.7, -6.85, 1.64, 1.49, 4.55);
    for (const side of [-1, 1]) {
      const wing = new T.Shape();
      wing.moveTo(side * 1.3, 6);
      wing.lineTo(side * 6.5, .55);
      wing.lineTo(side * 14.5, -6.5);
      wing.lineTo(side * 13.8, -9.35);
      wing.lineTo(side * 2.1, -9.65);
      wing.closePath();
      const geo = new T.ExtrudeGeometry(wing, { depth: .38, bevelEnabled: true, bevelSize: .23, bevelThickness: .13, bevelSegments: 1 }).rotateX(-Math.PI / 2);
      unique.push(geo);
      p(geo, 'paint', 0, 3.79, 0, 1, 1, 1);
      p(box, 'roof', side * 13.2, 4.02, 7.2, 1.7, .47, 3.4);
      p(box, side < 0 ? 'red' : 'lamp', side * 14.6, 4.03, 7.4, .46, .35, .94);
      p(sphere, 'trim', side * 2.06, 4.06, 1.4, .84, .73, 4.75);
      p(tube, 'steel', side * 1.07, 3.99, 13.54, .98, 2.68, .98).rotation.x = Math.PI / 2;
      p(tube, 'trim', side * 1.07, 3.99, 14.97, .69, .13, .69).rotation.x = Math.PI / 2;
      p(box, 'roof', side * 2.39, 4.2, 12.1, 4.8, .39, 2.92).rotation.y = side * -.45;
    }
    const tail = p(box, 'roof', 0, 7.13, 11.82, .56, 5.22, 4.1);
    tail.rotation.x = -.42;
    const wheels = [];
    for (const [x, z] of [[0,-9], [-2.35, 5.8], [2.35,5.8]]) {
      const gear = new T.Group();
      gear.position.set(x, 0, z);
      frame.add(gear);
      rod(gear, m.steel, [0, 1.48, 0], [0, 3.65, .8], .18);
      piece(gear, tire, m.rubber, 0, 1.5, 0, .67, 1.42, 1.42);
      wheels.push(gear);
    }
    return car => {
      frame.rotation.set(car.pitch + (car.airborne ? 0 : car.ground?.pitch ?? 0), 0, car.roll);
      wheels.forEach(gear => { gear.visible = !car.airborne || car.vz < -6; });
    };
  }

  const rider = new T.Group();
  rider.name = 'cycle-rider';
  frame.add(rider);
  const cranks = [];
  const wheels = [];
  const steering = new T.Group();
  steering.position.set(0, 2.24, -3.7);
  frame.add(steering);
  const rear = new T.Group();
  rear.position.set(0, 2.24, 3.7);
  frame.add(rear);
  for (const parent of [steering, rear]) {
    const wheel = new T.Group();
    parent.add(wheel);
    piece(wheel, rim, m.rubber, 0, 0, 0, 2.04, 2.04, 2.04);
    piece(wheel, rim, m.steel, 0, 0, 0, 1.74, 1.96, 1.96);
    piece(wheel, chrome, m.trim, 0, 0, 0, .52, .38, .38);
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      rod(wheel, m.steel, [0, 0, 0], [0, Math.cos(a) * 1.94, Math.sin(a) * 1.94], .055);
    }
    wheels.push(wheel);
  }
  const chain = [0, 2.53, .65], seat = [0, 5.44, 1.55], neck = [0, 5.17, -2.62];
  for (const [a, b] of [[chain, seat], [seat, neck], [neck, chain], [[0,2.24,3.7],chain], [[0,2.24,3.7],seat]]) {
    rod(frame, m.paint, a, b, .15);
  }
  for (const x of [-.22, .22]) rod(steering, m.steel, [x,0,0],[x,3.0,1.08], .12);
  rod(steering, m.trim, [0,3,1.08], [0,4.05,1.22], .12);
  rod(steering, m.trim, [-1.22,4.04,1.13], [1.22,4.04,1.13], .16);
  p(box, 'trim', 0, seat[1] + .14, seat[2], 1.09, .36, 1.46);
  const character = (geo, key, ...args) => piece(rider, geo, m[key], ...args);
  character(sphere, 'jacket', 0, 7.56, .97, 1.10, 1.95, .79).rotation.x = -.49;
  avatarHead(rider, m.skin, m.cap, 0, 8.95, -.32);
  character(box, 'cap', 0, 7.45, 1.65, 1.68, 2.05, .84).rotation.x = -.43;
  p(box, 'red', 0, 5.27, 2.36, .33, .34, .24);
  p(box, 'lamp', 0, 5.05, -3.14, .45, .37, .34);
  for (const side of [-1, 1]) {
    const thigh = character(tube, 'shirt', 0, 0, 0, 1, 1, 1);
    const shin = character(tube, 'shirt', 0, 0, 0, 1, 1, 1);
    const foot = character(box, 'trim', 0, 0, 0, .62, .32, 1.08);
    const pedal = p(box, 'steel', 0, 0, 0, .88, .12, .78);
    const upper = character(tube, 'jacket', 0, 0, 0, 1, 1, 1);
    const forearm = character(tube, 'skin', 0, 0, 0, 1, 1, 1);
    cranks.push({ side, thigh, shin, foot, pedal, upper, forearm });
  }
  const hip = new T.Vector3(), knee = new T.Vector3(), ankle = new T.Vector3();
  const shoulder = new T.Vector3(), elbow = new T.Vector3(), hand = new T.Vector3();
  return (car, dt, occupied = true) => {
    rider.visible = occupied;
    const rolling = (car.vx ?? 0) * Math.cos(car.angle ?? 0) + (car.vy ?? 0) * Math.sin(car.angle ?? 0);
    if (occupied) phase += dt * Math.max(rolling, 0) * .31;
    steering.rotation.y = -car.steer;
    frame.rotation.set(car.ground?.pitch ?? 0, 0, clampValue(car.steer * car.speed * .043, -.49, .49));
    wheels.forEach(wheel => { wheel.rotation.x -= dt * rolling / 2.24; });
    for (const { side, thigh, shin, foot, pedal, upper, forearm } of cranks) {
      const a = phase + (side < 0 ? Math.PI : 0);
      hip.set(side * .53, 6.38, 1.28);
      ankle.set(side * .74, 2.59 + Math.sin(a) * .94, .57 + Math.cos(a) * .94);
      const dy = hip.y - ankle.y, dz = hip.z - ankle.z;
      const length = Math.max(.1, Math.hypot(dy, dz));
      const bend = Math.sqrt(Math.max(.04, 2.44 ** 2 - length * length / 4));
      knee.copy(hip).lerp(ankle, .5);
      knee.y += dz / length * bend;
      knee.z -= dy / length * bend;
      poseRod(thigh, hip, knee, .40);
      poseRod(shin, knee, ankle, .30);
      pedal.position.copy(ankle);
      foot.position.copy(ankle);
      foot.position.y += .21;
      foot.position.z -= .25;
      shoulder.set(side * .98, 8.08, .36);
      const yaw = -car.steer;
      hand.set(side * 1.13 * Math.cos(yaw) + 1.13 * Math.sin(yaw), 6.30,
        -3.7 - side * 1.13 * Math.sin(yaw) + 1.13 * Math.cos(yaw));
      elbow.copy(shoulder).lerp(hand, .53);
      elbow.x += side * .16;
      elbow.y -= .37;
      poseRod(upper, shoulder, elbow, .33);
      poseRod(forearm, elbow, hand, .25);
    }
  };
}

const clampValue = T.MathUtils.clamp;

// The two reference cars share their suspension rig, but have separate bodies and trim.
function referenceRoadCar(id, group, frame, m, unique) {
  const tumbler = id === 'batmobile';
  const spec = VEHICLES[id];
  const p = (geo, key, ...args) => piece(frame, geo, m[key], ...args);
  if (tumbler) {
    m.steel.color.set('#50535a');
    m.glass.color.set('#687278');
  }
  function panel(key, points, mirror = false) {
    const vertices = points.flatMap(([x,y,z]) => [mirror ? -x : x, y, z]);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    const triangles = [];
    for (let i = 2; i < points.length; i++) triangles.push(0, i - 1, i, 0, i, i - 1);
    geometry.setIndex(triangles);
    // Paired planes keep thin trim visible from either side, with a consistent lit face.
    geometry.computeVertexNormals();
    const a = new T.Vector3(...points[0]), b = new T.Vector3(...points[1]), c = new T.Vector3(...points[2]);
    const normal = b.sub(a).cross(c.sub(a)).normalize();
    for (let i = 0; i < geometry.attributes.normal.count; i++) {
      geometry.attributes.normal.setXYZ(i, mirror ? -normal.x : normal.x, normal.y, normal.z);
    }
    unique.push(geometry);
    return p(geometry, key, 0, 0, 0, 1, 1, 1);
  }

  if (tumbler) {
    p(box, 'trim', 0, 3.3, .95, 7.4, 2.00, 26.9);
    p(box, 'trim', 0, 4.25, 8.6, 11, 3.8, 13.5);
    p(box, 'trim', 0, 6.2, .65, 8.7, 6.1, 10.25);
    for (const mirror of [false, true]) {
      const side = mirror ? -1 : 1;
      panel('paint', [[0,4.22,-16],[2.1,4.56,-15.9],[3.8,5.55,-11.6],[.15,6.05,-10.0]], mirror);
      panel('trim', [[0,2.6,-16],[2.1,2.8,-15.9],[2.1,4.56,-15.9],[0,4.22,-16]], mirror);
      panel('paint', [[.15,6.05,-10],[3.8,5.55,-11.6],[5.8,7.15,-6.15],[2.48,7.78,-5.3],[0,7.57,-5.73]], mirror);
      panel('glass', [[.4,7.15,-6.0],[3.4,7.42,-5.93],[3.4,10.1,-2.7],[.36,10.38,-2.4]], mirror);
      panel('paint', [[0,7.57,-5.73],[.48,7.21,-6.02],[.43,10.37,-2.45],[0,10.62,-2.35]], mirror);
      panel('steel', [[3.38,7.42,-5.92],[4.12,7.46,-5.82],[4.17,10.2,-2.45],[3.4,10.11,-2.73]], mirror);
      panel('paint', [[0,10.62,-2.35],[4.17,10.2,-2.45],[4.66,10.18,2.88],[0,10.97,3.2]], mirror);
      panel('glass', [[4.13,9.87,-2.05],[5.72,8.05,-5.06],[6.39,7.74,.34],[4.55,9.98,2.14]], mirror);
      panel('paint', [[5.72,8.05,-5.06],[8.92,6.23,-5.75],[9.25,4.4,1.95],[6.39,7.74,.34]], mirror);
      panel('steel', [[5.72,8.05,-5.06],[6.39,7.74,.34],[4.55,9.98,2.14],[4.66,10.18,2.88],[7.54,7.26,4.38],[8.92,6.23,-5.75]], mirror);
      panel('paint', [[2.5,6.26,-12.25],[4.8,6.34,-11.1],[9.01,5.59,-6.78],[8.92,6.23,-5.75],[5.72,8.05,-5.06]], mirror);
      panel('paint', [[6.39,7.74,.34],[9.25,4.4,1.95],[8.24,3.28,8.5],[5.01,6.74,10.9],[4.66,10.18,2.88]], mirror);
      panel('steel', [[4.66,10.18,2.88],[5.01,6.74,10.9],[7.65,7.28,14.8],[4.67,9.12,13.03]], mirror);
      panel('paint', [[4.8,8.98,6.4],[9.48,9.12,6.55],[9.66,9.07,14.31],[5.75,10.14,15.4]], mirror);
      panel('trim', [[4.6,10.82,9.62],[9.36,10.57,12.67],[9.29,10.47,14.62],[4.55,10.75,11.4]], mirror);
      for (const z of [8.8,13.8]) rod(frame,m.steel,[side*5.8,8.2,z],[side*7.2,10.6,z+.2],.22);
      for (const x of [4.6,5.13]) p(sphere,'lamp',side*x,10.08,-2.75,.15,.13,.12);
      p(box,'red',side*4.04,5.22,15.16,1.1,.23,.19);
      rod(frame,m.steel,[side*1.15,4.7,-13.2],[side*5.6,3.35,-10.2],.43);
      rod(frame,m.trim,[side*1.7,3.0,-11.5],[side*5.75,3.15,-10.2],.44);
      rod(frame,m.steel,[side*3.15,5.1,9.9],[side*7.2,4.1,10.2],.55);
    }
    p(box,'steel',0,8.06,13.11,8.75,.39,2.24).rotation.x = -.19;
  } else {
    const base = bodyGeometry(12.2, 30.6, 1.47, .45, .39, .23);
    unique.push(base);
    p(base,'trim',0,1.41,.08,1,1,1);
    p(box,'trim',0,4.72,.7,8.3,2.0,11.4);
    const fenders = fenderPanel(29.1, spec.wheelbase, spec.tire, 2.05, 4.99);
    unique.push(fenders);
    for (const mirror of [false,true]) {
      const side = mirror ? -1 : 1;
      p(fenders,'paint',side * 6.12-.325,0,0,1,1,1);
      panel('paint', [[0,3.58,-15.62],[5.25,3.63,-15.23],[6.9,4.51,-9.52],[4.45,4.96,-6.45],[0,4.76,-6.05]], mirror);
      panel('trim', [[.09,1.44,-15.87],[5.34,1.37,-15.46],[5.49,2.93,-15.39],[.08,2.77,-15.77]], mirror);
      panel('paint', [[3.18,1.43,-15.72],[4.96,3.63,-15.33],[6.48,2.55,-14.48],[6.31,1.40,-14.83]], mirror);
      panel('trim', [[4.46,2.04,-15.43],[5.6,3.13,-14.96],[6.35,2.54,-14.55],[6.1,1.82,-14.9]], mirror);
      panel('glass', [[4.10,4.46,-13.49],[6.4,4.40,-12.29],[6.45,4.53,-10.7],[5.14,4.64,-11.39]], mirror);
      for (const [a,b] of [[[4.5,4.51,-13.15],[5.61,4.6,-11.86]],[[5.61,4.6,-11.86],[6.2,4.58,-11.91]],[[5.61,4.6,-11.86],[6.11,4.51,-12.65]]]) {
        rod(frame,m.lamp,a.map((n,i)=>i===0?n*side:n),b.map((n,i)=>i===0?n*side:n),.085);
      }
      panel('glass', [[0,4.81,-6.1],[4.50,4.99,-6.38],[3.69,7.08,-2.28],[0,7.33,-2.4]], mirror);
      panel('paint', [[0,7.33,-2.4],[3.69,7.08,-2.28],[3.95,7.09,2.24],[0,7.31,2.67]], mirror);
      panel('glass', [[4.5,4.99,-6.38],[3.69,7.08,-2.28],[3.95,7.09,2.24],[5.50,5.21,4.08]], mirror);
      panel('paint', [[4.5,4.99,-6.38],[5.50,5.21,4.08],[6.13,2.04,2.02],[6.46,2.31,-6.01]], mirror);
      panel('trim', [[5.57,5.27,2.55],[7.03,4.74,5.84],[6.6,2.35,4.28],[6.13,2.04,2.02]], mirror);
      panel('paint', [[3.95,7.09,2.24],[6.05,5.65,4.67],[7.02,5.22,7.69],[7.08,4.64,13.4],[3.88,5.65,12.86]], mirror);
      panel('trim', [[0,7.31,2.67],[3.95,7.09,2.24],[3.88,5.65,12.86],[0,5.78,13.12]], mirror);
      for(let i=0;i<5;i++) p(box,'paint',side*1.82,6.98-i*.27,4.24+i*1.33,3.72,.15,.54).rotation.z=side*-.04;
      panel('paint', [[0,5.78,13.12],[3.88,5.65,12.86],[7.08,4.64,13.4],[6.17,4.0,14.65],[0,4.08,15.02]], mirror);
      p(box,'red',side*4.66,4.22,14.51,2.49,.20,.25).rotation.y=side*.27;
      p(box,'trim',side*3.87,5.17,11.91,.28,1.57,.63);
      p(box,'paint',side*4.59,5.34,-4.41,.66,.32,1.17);
    }
    p(box,'trim',0,6.01,12.25,13.60,.25,1.93).rotation.x=-.12;
    for (const side of [-1,1]) p(box,'trim',side*6.69,6.12,12.25,.17,.51,1.85);
    p(box,'trim',0,2.26,14.95,9.78,.94,.65);
    for(let i=-2;i<=2;i++) p(box,'steel',i*1.36,1.95,14.95,.14,.92,1.14);
  }

  const wheels = [];
  for (const side of [-1,1]) for (const front of [true,false]) {
    const radius = front ? spec.tire : spec.rearTire ?? spec.tire;
    const width = tumbler ? (front ? 3.1 : 4.05) : (front ? 1.92 : 2.36);
    const track = (front ? spec.frontTrack : spec.rearTrack) ?? spec.width * .86;
    const steer = new T.Group(), axle = new T.Group();
    steer.position.set(side * track/2, radius, (front ? -1 : 1) * spec.wheelbase/2);
    group.add(steer); steer.add(axle);
    piece(axle,tire,m.rubber,0,0,0,width,radius,radius);
    piece(axle,chrome,m.trim,side*(width/2+.025),0,0,.15,radius*.73,radius*.73);
    piece(axle,chrome,m.steel,side*(width/2+.14),0,0,.11,radius*.31,radius*.31);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      piece(axle,box,m.steel,side*(width/2+.12),Math.cos(a)*radius*.50,Math.sin(a)*radius*.50,.096,radius*.46,.105).rotation.x=a;
    }
    wheels.push({steer,axle,radius,front});
  }
  return (car, dt) => {
    frame.rotation.x = car.pitch + (car.ground?.pitch ?? 0);
    frame.rotation.z = car.roll + (car.ground?.roll ?? 0);
    const speed=car.vx*Math.cos(car.angle)+car.vy*Math.sin(car.angle);
    wheels.forEach(({steer,axle,radius,front},i)=>{
      steer.rotation.y = front ? -car.steer : 0;
      steer.position.y = radius + (car.ground ? Math.max(tumbler ? -2.25 : -1.25, car.ground.wheels[i] - car.z) : 0);
      axle.rotation.x -= speed*dt/radius;
    });
  };
}

export function createVehicle(id) {
  const v = VEHICLES[id];
  const utility = id === 'truck';
  const group = new T.Group();
  const sprung = new T.Group();
  group.add(sprung);
  const materials = {
    paint: standard(v.paint, .21, .36), roof: standard(v.accent, .1, .44), trim: standard('#272b2f', .15),
    rubber: standard('#191a1a', .03, .97), steel: standard('#9fa6ad', .58, .33), glass: standard('#456170', .51, .20),
    lamp: basic('#f4e8c9'), red: basic('#f04a49'), amber: basic('#ffbe61'),
    shirt: standard(person.jeans), skin: standard(person.skin), jacket: standard(person.jacket), cap: standard(person.cap),
  };
  const unique = [];
  const dispose = () => {
    group.removeFromParent();
    unique.forEach(geometry => geometry.dispose());
    Object.values(materials).forEach(material => material.dispose());
  };
  if (v.flight || id === 'cycle') {
    const update = specialty(id, sprung, materials, unique);
    update({ speed: 0, steer: 0, pitch: 0, roll: 0 }, 0);
    return { group, update, dispose };
  }
  if (id === 'coupe' || id === 'batmobile') {
    return { group, update: referenceRoadCar(id, group, sprung, materials, unique), dispose };
  }
  const body = (...args) => {
    const geo = bodyGeometry(...args);
    unique.push(geo);
    return geo;
  };
  const p = (geo, key, ...args) => piece(sprung, geo, materials[key], ...args);
  const { width: w, length: l, lift, roof, tire: r, wheelbase } = v;
  const shoulder = lift + (utility ? 3.4 : 2.7);
  p(box, 'trim', 0, lift - .62, 0, w * .69, 1.08, l * .98);
  if (utility) {
    p(box, 'trim', 0, 4.58, 0, 5.7, 1.15, l * .83);
    p(box, 'steel', 0, 4.81, -wheelbase / 2, w * .96, .68, .92);
    p(box, 'steel', 0, 4.81, wheelbase / 2, w * .96, .68, .92);
  }
  p(body(w * .72, l - 1.15, shoulder - lift, utility ? .45 : .41, .43, .47), 'paint', 0, lift, 0, 1, 1, 1);
  const crown = r * 2 + .38;
  p(body(w - .96, l - 1.45, Math.max(.38, shoulder - crown), utility ? .44 : .42, .44, .29),
    'paint', 0, crown, 0, 1, 1, 1);
  const fenders = fenderPanel(l - 1.8, wheelbase, r, lift - .17, shoulder);
  unique.push(fenders);
  for (const side of [-1, 1]) p(fenders, 'paint', side * w * .456 - .325, 0, 0, 1, 1, 1);
  const cabLength = l * v.cabin;
  const cabZ = utility ? -.5 : 1.2;
  const rearSlope = 1.05;
  const frontSlope = utility ? 1.6 : 3.65;
  const windows = windowGeometry(w * .86, cabLength, roof, rearSlope, frontSlope);
  unique.push(windows);
  p(windows, 'glass', 0, shoulder, cabZ, 1, 1, 1);
  p(body(w * .66, cabLength - rearSlope - frontSlope, .2, .45, .45, .26),
    utility || id === 'estate' ? 'roof' : 'paint', 0, shoulder + roof, cabZ + (frontSlope - rearSlope) / 2, 1, 1, 1);

  const wheelParts = [];
  for (const side of [-1, 1]) {
    const x = side * w * .478;
    p(box, 'trim', x, lift + .2, 0, .6, .45, l * .55);
    p(box, 'steel', side * w * .506, shoulder - .46, 2.4, .42, .34, 1.22);
    p(box, 'trim', side * w * .44, shoulder + roof * .52, cabZ + 1.6, .31, roof * .94, .62).rotation.z = side * .19;
    p(box, 'trim', side * w * .55, shoulder + roof * .2, cabZ - cabLength * .29, 1.6, .64, 1.27);
    p(box, 'lamp', side * w * .27, shoulder - .81, -l / 2 - .05, w * .235, .84, .34);
    p(box, 'amber', side * w * .388, shoulder - .85, -l / 2 + .24, .48, .64, .37);
    p(box, 'red', side * w * .324, shoulder - .93, l / 2 - .18, w * .19, utility ? 1.1 : .83, .43);
    if (utility || id === 'estate') p(box, 'trim', side * w * .27, shoulder + roof + .48, cabZ, .35, .35, cabLength * .59);
    for (const front of [true, false]) {
      const steer = new T.Group();
      const axle = new T.Group();
      steer.position.set(side * w * .47, r, (front ? -1 : 1) * wheelbase / 2);
      group.add(steer);
      steer.add(axle);
      const tread = utility ? 3.55 : 1.85;
      if (utility) {
        rod(sprung, materials.steel, [side * w * .33, lift + 1, steer.position.z],
          [side * w * .46, r - .45, steer.position.z], .40);
        for (let j = 0; j < 14; j++) {
          const a = j * Math.PI * 2 / 14;
          piece(axle, box, materials.trim, 0, Math.cos(a) * r * .961, Math.sin(a) * r * .961,
            tread * .95, .30, 1.09).rotation.x = a;
        }
      }
      piece(axle, tire, materials.rubber, 0, 0, 0, tread, r, r);
      piece(axle, chrome, materials.steel, side * (tread / 2 + .035), 0, 0, .18, r * .61, r * .61);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * .4;
        piece(axle, box, materials.trim, side * (tread / 2 + .15), Math.cos(angle) * r * .31,
          Math.sin(angle) * r * .31, .08, r * .43, .19).rotation.x = angle;
      }
      wheelParts.push({ steer, axle, front });
    }
  }
  p(box, 'trim', 0, shoulder - 1.22, -l / 2 -.12, w * .56, .95, .26);
  for (let j = -2; j <= 2; j++) p(box, 'steel', j * w * .093, shoulder - 1.18, -l / 2 - .29, .37, .58, .13);
  for (const side of [-1, 1]) {
    const outlet = p(tube, 'steel', side * w * .28, lift - .13, l / 2 + .2, .45, .65, .45);
    outlet.rotation.x = Math.PI / 2;
    p(box, 'trim', side * w * .48, lift + .39, .1, .37, .42, l * .44);
  }
  p(box, 'roof', 0, lift + .91, l / 2 + .02, 2.42, .61, .39);

  return {
    group,
    update(car, dt) {
      sprung.rotation.x = car.pitch + (car.ground?.pitch ?? 0);
      sprung.rotation.z = car.roll + (car.ground?.roll ?? 0);
      const signed = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
      for (let i = 0; i < wheelParts.length; i++) {
        const { steer, axle, front } = wheelParts[i];
        steer.rotation.y = front ? -car.steer : 0;
        steer.position.y = r + (car.ground ? Math.max(utility ? -3.4 : -1.7, car.ground.wheels[i] - car.z) : 0);
        axle.rotation.x -= signed * dt / r;
      }
    },
    dispose,
  };
}

export function createWalker() {
  const group = new T.Group();
  const fabric = standard(person.jacket);
  const denim = standard(person.jeans);
  const skin = standard(person.skin);
  const sole = standard(person.shoes);
  const bag = standard(person.cap);
  piece(group, box, fabric, 0, 6.2, 0, 2.55, 3.55, 1.65);
  avatarHead(group, skin, bag, 0, 9.25, -.18);
  piece(group, box, bag, 0, 6.2, 1.05, 2.14, 2.7, 1.12);
  const limbs = [];
  for (const side of [-1, 1]) {
    const leg = new T.Group();
    leg.position.set(side * .7, 4.64, 0);
    group.add(leg);
    piece(leg, box, denim, 0, -1.95, 0, 1.04, 3.96, 1.12);
    piece(leg, box, sole, 0, -3.91, -.37, 1.04, .65, 1.65);
    const arm = new T.Group();
    arm.position.set(side * 1.55, 7.76, 0);
    group.add(arm);
    piece(arm, box, fabric, 0, -1.32, 0, .82, 2.68, .98);
    piece(arm, box, skin, 0, -2.84, 0, .69, .55, .74);
    limbs.push({ side, leg, arm });
  }
  return {
    group,
    update(phase, speed) {
      const stride = Math.min(speed / 29, 1) * Math.sin(phase);
      for (const { side, leg, arm } of limbs) {
        leg.rotation.x = side * stride * .58;
        arm.rotation.x = -side * stride * .43;
      }
    },
  };
}

export class GaragePreview {
  constructor(canvas, id, theme, renderer) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.renderer = renderer;
    this.target = new T.WebGLRenderTarget(1, 1, {
      colorSpace: T.SRGBColorSpace,
      depthBuffer: true,
    });
    this.frame = 0;
    this.yaw = .69;
    this.pitch = .38;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(35, 1, .5, 240);
    this.scene.add(new T.HemisphereLight('#e5eaf6', '#746e69', 2.6));
    const light = new T.DirectionalLight('#fff2e5', 3.4);
    light.position.set(18, 39, -33);
    const rimLight = new T.DirectionalLight('#abc8f2', 2.5);
    rimLight.position.set(-24, 19, 27);
    this.scene.add(light, rimLight);
    const plinth = new T.CylinderGeometry(22, 24, .8, 64);
    const plinthMaterial = standard(theme.deep, .18, .64);
    this.floor = piece(this.scene, plinth, plinthMaterial, 0, -.45, 0, 1, 1, 1);
    this.observe = new ResizeObserver(() => this.requestRender());
    this.observe.observe(canvas);
    this.select(id);
  }

  select(id) {
    this.id = id;
    this.vehicle?.dispose();
    this.vehicle = createVehicle(id);
    this.scene.add(this.vehicle.group);
    const scale = Math.max(VEHICLES[id].length, VEHICLES[id].width) / 33;
    this.floor.scale.set(scale, 1, scale);
    this.requestRender();
  }

  rotate(yaw, pitch = 0) {
    this.yaw += yaw;
    this.pitch = T.MathUtils.clamp(this.pitch + pitch, .13, 1.14);
    this.requestRender();
  }

  requestRender() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  render() {
    const renderer = this.renderer;
    const ratio = Math.min(window.devicePixelRatio, 1.3);
    const w = Math.min(830, Math.round(this.canvas.clientWidth * ratio));
    const h = Math.min(650, Math.round(this.canvas.clientHeight * ratio));
    if (!w || !h || renderer.getContext().isContextLost()) return;
    if (!this.image || this.image.width !== w || this.image.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.target.setSize(w, h);
      this.image = this.ctx.createImageData(w, h);
      this.pixels = new Uint8Array(w * h * 4);
    }
    this.camera.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera.updateProjectionMatrix();
    const spec = VEHICLES[this.id];
    const radius = Math.max(spec.width * 1.5, spec.length) * (this.camera.aspect < 1.2 ? 2.25 : 1.72);
    const center = spec.height * .34;
    this.camera.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * radius,
      center + Math.sin(this.pitch) * radius, -Math.cos(this.yaw) * Math.cos(this.pitch) * radius);
    this.camera.lookAt(0, center, 0);

    const previousTarget = renderer.getRenderTarget();
    const previousAlpha = renderer.getClearAlpha();
    try {
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, this.camera);
      renderer.readRenderTargetPixels(this.target, 0, 0, w, h, this.pixels);
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.setClearAlpha(previousAlpha);
    }
    // WebGL readback starts at the bottom left. Flip rows for the preview canvas.
    const rowSize = w * 4;
    for (let row = 0; row < h; row++) {
      const bottom = (h - row - 1) * rowSize;
      this.image.data.set(this.pixels.subarray(bottom, bottom + rowSize), row * rowSize);
    }
    this.ctx.putImageData(this.image, 0, 0);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observe.disconnect();
    this.vehicle.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.target.dispose();
  }
}
