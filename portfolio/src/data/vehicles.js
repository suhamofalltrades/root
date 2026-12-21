export const UNITS_PER_METRE = 6.5;
export const DEFAULT_VEHICLE = 'estate';

export const VEHICLES = {
  estate: {
    name: 'Meridian 240', type: 'Everyday car', description: 'A practical estate with predictable handling.',
    paint: '#b63049', accent: '#e4c8b0', length: 31, width: 13.2, tire: 2.23,
    wheelbase: 19, lift: 2.8, roof: 4.15, cabin: .67, mass: 1.45, height: 9.8,
    acceleration: 20, braking: 53, limit: 154, grip: 7.9,
  },
  coupe: {
    name: 'Kestrel V8', type: 'Supercar', description: 'Aventador SV–inspired wedge with a low splitter, deep side intakes, and a fixed rear wing.',
    paint: '#30343a', accent: '#d5dfeb', length: 30.8, width: 14.2, tire: 2.16,
    wheelbase: 18.6, lift: 2.2, roof: 2.85, cabin: .49, mass: 1.34, height: 8,
    acceleration: 34, braking: 66, limit: 208, grip: 10.25,
  },
  batmobile: {
    name: 'Batmobile', type: 'Tumbler', description: 'Faceted armor, exposed front wheels, and oversized rear tires.',
    paint: '#303237', accent: '#697681', length: 32.6, width: 18.8, tire: 3.28,
    wheelbase: 20.4, frontTrack: 11.9, rearTrack: 14.7, rearTire: 4.06,
    mass: 2.8, height: 12.7, acceleration: 24, braking: 57, limit: 165, grip: 7.55,
  },
  truck: {
    name: 'Alder MT-10', type: 'Monster truck', description: 'Oversized tires and long-travel suspension for the quarry.',
    paint: '#cc8035', accent: '#ead2a1', length: 34, width: 18, tire: 4.6,
    wheelbase: 22.1, lift: 7.0, roof: 4.8, cabin: .64, mass: 3.7, height: 16,
    acceleration: 22, braking: 43, limit: 123, grip: 6.6,
  },
  jet: {
    name: 'Cirrus J-12', type: 'Jet', description: 'Build speed on the airstrip, then hold Shift to climb. X lowers the nose.',
    paint: '#c5cfda', accent: '#a72d41', length: 35, width: 30, tire: 1.65,
    wheelbase: 15, mass: 5, height: 11, flight: 'jet',
    acceleration: 36, braking: 49, limit: 260, takeoff: 91,
  },
  drone: {
    name: 'Aster Q4', type: 'Quadcopter', description: 'Hover low to explore. Hold Shift to rise and X to descend.',
    paint: '#ebe0c9', accent: '#af3745', length: 13.8, width: 13.8, mass: .28, height: 3.9, flight: 'drone',
    acceleration: 37, braking: 43, limit: 91,
  },
  cycle: {
    name: 'Ridge 1', type: 'Bicycle', description: 'A trail bike with a rider who steers, leans, and pedals.',
    paint: '#64a192', accent: '#e7d3b0', length: 11.5, width: 4.2, tire: 2.24,
    wheelbase: 7.4, mass: .095, height: 11, acceleration: 15, braking: 36, limit: 75, grip: 6.8,
  },
};

export const isAircraft = id => Boolean(VEHICLES[id]?.flight);
