// GLOBAL COLLAPSE: 2180 - all balance data lives here. Change numbers, not code.
export const RES = [
  { k: 'cr', n: 'Credits', d: 'Pays for everything and is the only currency on the exchange.' },
  { k: 'pv', n: 'Provisions', d: 'Food, water and medical stock. Infantry live on it.' },
  { k: 'al', n: 'Alloys', d: 'Structural metals for vehicles, hulls and buildings.' },
  { k: 'pe', n: 'Personnel', d: 'Trained people. Every crewed unit and every annexation needs them.' },
  { k: 'dt', n: 'Deuterium', d: 'Fusion fuel for aircraft, ships and heavy industry.' },
  { k: 'pr', n: 'Processors', d: 'Computing hardware for sensors, drones and laboratories.' },
  { k: 'ra', n: 'Rare elements', d: 'Superconductors and optics. All research uses them.' },
];
export const TERRAIN = ['Plains', 'Forest', 'Jungle', 'Desert', 'Mountains', 'Ice', 'Tundra', 'High seas'];
export const CLS = ['inf', 'arm', 'air', 'rot', 'ship', 'sub'];
export const CLSN = ['Infantry', 'Armor', 'Fixed wing', 'Rotary', 'Surface ship', 'Submarine'];
// attack/defence multiplier by unit class [inf, arm] and terrain
export const TERR_MOD = { inf: [1, 1.15, 1.2, .9, 1.2, .85, .9, .35], arm: [1.15, .85, .65, 1.15, .7, .85, .95, .25] };
export const TERR_SPD = { inf: [1, .85, .7, .85, .65, .6, .75], arm: [1.1, .7, .55, 1, .5, .55, .75] };

export const DOCTRINES = {
  aegis: { n: 'Aegis Doctrine', d: 'Precision and sky control. Aircraft and laser defense deal 15% more damage and air research runs 20% faster.', fav: ['air', 'aad'], accent: 0x7fd4c1 },
  bastion: { n: 'Bastion Doctrine', d: 'Mass and armor. Tanks and artillery have 15% more hull and ground vehicles mobilize 15% faster.', fav: ['arm'], accent: 0xe0a458 },
  swarm: { n: 'Swarm Doctrine', d: 'Autonomy and numbers. Drones and infantry cost 20% less and move 10% faster.', fav: ['inf', 'ugv', 'uav'], accent: 0xd1688f },
};

// cost order: cr, pv, al, pe, dt, pr, ra.   Costs and hours are for level 1 and grow with level.
export const BLD = {
  muster: { n: 'Muster Hall', s: 'city', max: 3, h: 3, c: [700, 300, 350, 0, 0, 0, 0], d: 'Mobilizes infantry. Higher levels unlock elite formations.' },
  foundry: { n: 'Vehicle Foundry', s: 'city', max: 4, h: 6, c: [1100, 0, 900, 0, 300, 150, 0], d: 'Mobilizes armor, walkers and support vehicles.' },
  aero: { n: 'Aerodrome', s: 'city', max: 4, h: 6, c: [1200, 0, 700, 0, 550, 200, 0], d: 'Bases and mobilizes aircraft. Higher levels shorten turnaround.' },
  yard: { n: 'Shipyard', s: 'city', coast: 1, max: 4, h: 7, c: [1300, 0, 1100, 0, 450, 150, 0], d: 'Mobilizes warships, repairs fleets and speeds embarkation.' },
  fab: { n: 'Fabrication Complex', s: 'city', max: 5, h: 8, c: [1300, 250, 800, 0, 250, 250, 0], d: '+12% output of every resource in this city per level.' },
  recruit: { n: 'Recruitment Office', s: 'city', max: 3, h: 5, c: [800, 600, 200, 0, 0, 100, 0], d: '+20% personnel and 8% faster mobilization per level.' },
  shelter: { n: 'Civic Shelter', s: 'city', max: 4, h: 6, c: [900, 200, 900, 0, 0, 0, 0], d: 'Defenders take 6% less damage and morale target rises by 4 per level.' },
  clinic: { n: 'Medical Center', s: 'city', max: 4, h: 6, c: [900, 700, 250, 0, 0, 250, 0], d: 'Units in the city recover 1 more hull point per day per level.' },
  lab: { n: 'Research Laboratory', s: 'city', max: 3, h: 10, c: [1600, 0, 400, 0, 200, 700, 250], d: 'Research runs 5% faster per level, nationwide, up to 30%.' },
  launch: { n: 'Launch Complex', s: 'city', max: 3, h: 14, c: [2600, 0, 1400, 0, 1200, 900, 400], day: 5, d: 'Builds and fires strategic missiles and satellites.' },
  outpost: { n: 'Forward Outpost', s: 'prov', max: 3, h: 3, c: [350, 100, 350, 0, 0, 0, 0], d: 'Defenders at the province center take 6% less damage per level.' },
  strip: { n: 'Field Airstrip', s: 'prov', max: 1, h: 4, c: [600, 0, 400, 0, 250, 0, 0], d: 'Aircraft can base and refuel here.' },
  extract: { n: 'Extraction Works', s: 'prov', dep: 1, max: 3, h: 5, c: [700, 100, 450, 0, 150, 0, 0], d: '+30% output of the local deposit per level.' },
  maglev: { n: 'Maglev Link', s: 'prov', max: 2, h: 5, c: [500, 0, 500, 0, 100, 100, 0], d: 'Friendly ground units cross this province 25% faster per level.' },
  dock: { n: 'Pontoon Dock', s: 'prov', coast: 1, max: 1, h: 4, c: [500, 0, 450, 0, 100, 0, 0], d: 'Cuts embarkation and landing time to one hour.' },
};

// a = attack, d = defence, versus [inf, arm, air, rot, ship, sub]
export const UNITS = {
  exo:  { n: 'Exo Infantry', g: 'Infantry', cls: 0, dom: 'land', cap: 1, hp: 15, a: [3, 1.4, .2, .5, .3, 0], d: [4.4, 2.4, .4, .9, .5, 0], spd: 42, sight: 90, ech: 1, c: [450, 480, 160, 420, 0, 0, 0], h: 2.5, req: { muster: 1 }, day: [1, 5, 13], r: [500, 300, 0, 0, 0, 150, 200], rh: 3, d_: 'Powered-frame riflemen. Cheap, steady and best dug in inside a city.' },
  mech: { n: 'Strider Mechanized', g: 'Infantry', cls: 0, dom: 'land', cap: 1, hp: 22, a: [4.2, 2.8, .4, 1.2, .5, 0], d: [5, 3.2, .6, 1.5, .6, 0], spd: 66, sight: 100, ech: 1, c: [800, 420, 520, 380, 140, 60, 0], h: 4, req: { muster: 1, foundry: 1 }, day: [1, 6, 14], r: [800, 200, 400, 0, 200, 200, 250], rh: 5, d_: 'Infantry riding armored walkers. The backbone of any offensive.' },
  mar:  { n: 'Tidebreaker Marines', g: 'Infantry', cls: 0, dom: 'land', cap: 1, hp: 20, a: [4.4, 2.6, .3, .8, 1, 0], d: [4.4, 2.6, .5, 1, 1, 0], spd: 48, sight: 100, ech: 1, sea: 1, c: [900, 520, 420, 420, 120, 80, 40], h: 5, req: { muster: 2 }, day: [3, 8, 16], r: [900, 400, 200, 0, 200, 250, 350], rh: 6, d_: 'Amphibious assault troops. They land in one hour on any shore and fight harder at sea.' },
  spec: { n: 'Ghost Operators', g: 'Infantry', cls: 0, dom: 'land', cap: 0, hp: 16, a: [5.5, 3.4, .3, 1, .5, 0], d: [3, 2, .4, .8, .3, 0], spd: 54, sight: 150, ech: 2, stealth: 1, detect: 100, c: [1100, 420, 260, 300, 60, 260, 90], h: 6, req: { muster: 3 }, day: [4, 10, 18], r: [1200, 300, 0, 0, 100, 500, 450], rh: 8, d_: 'Unseen without scouts or sensors nearby. Raiders and spotters, not occupiers.' },
  scout:{ n: 'Kestrel Scout', g: 'Armor', cls: 1, dom: 'land', cap: 0, hp: 16, a: [2.6, 1.4, .3, .8, .2, 0], d: [2, 1, .4, .8, .2, 0], spd: 92, sight: 190, detect: 130, ech: 1, c: [550, 180, 380, 90, 150, 140, 0], h: 3, req: { foundry: 1 }, day: [1, 5, 13], r: [500, 0, 300, 0, 150, 250, 200], rh: 3, d_: 'Fast eyes on the ground. Reveals hidden units close by.' },
  ugv:  { n: 'Hound UGV Pack', g: 'Armor', cls: 1, dom: 'land', cap: 0, hp: 17, a: [4.2, 1.8, .4, 1, .3, 0], d: [2.8, 1.5, .4, 1, .3, 0], spd: 70, sight: 100, ech: 1, drone: 1, c: [650, 0, 560, 0, 180, 260, 20], h: 3, req: { foundry: 1 }, day: [1, 6, 14], r: [800, 0, 400, 0, 200, 450, 250], rh: 5, d_: 'Autonomous hunters that need no personnel. They cannot hold ground alone.' },
  tank: { n: 'Bulwark Battle Tank', g: 'Armor', cls: 1, dom: 'land', cap: 0, hp: 36, a: [4.6, 6.6, .2, .7, .8, 0], d: [3.6, 5.2, .3, .9, .8, 0], spd: 60, sight: 90, ech: 1, c: [1250, 260, 1150, 260, 420, 160, 60], h: 6, req: { foundry: 2 }, day: [1, 7, 15], r: [1300, 0, 900, 0, 400, 300, 400], rh: 7, d_: 'Railgun-armed main battle tank. Breaks armor in open country and struggles in jungle and mountains.' },
  td:   { n: 'Lancer Tank Hunter', g: 'Armor', cls: 1, dom: 'land', cap: 0, hp: 24, a: [2, 5.6, .2, .9, .6, 0], d: [2.6, 8.4, .3, 1.2, .8, 0], spd: 62, sight: 100, ech: 2, c: [950, 200, 760, 200, 260, 200, 60], h: 5, req: { foundry: 2 }, day: [4, 10, 18], r: [1000, 0, 600, 0, 300, 350, 350], rh: 6, d_: 'Particle-lance ambusher. Put it where enemy armor has to come to you.' },
  arty: { n: 'Longbow Rail Artillery', g: 'Support', cls: 1, dom: 'land', cap: 0, hp: 14, a: [5, 3.6, 0, 0, 2.2, 0], d: [1, .8, .1, .2, .5, 0], spd: 46, sight: 70, range: 130, ech: 3, c: [1050, 220, 820, 220, 300, 240, 80], h: 6, req: { foundry: 2 }, day: [3, 9, 17], r: [1200, 0, 700, 0, 300, 400, 400], rh: 7, d_: 'Fires over the horizon without taking return fire. Keep it behind a screen.' },
  mlrs: { n: 'Hailstorm Launcher', g: 'Support', cls: 1, dom: 'land', cap: 0, hp: 14, a: [4.4, 5.6, 0, 0, 4.6, 0], d: [.8, .8, .1, .2, .5, 0], spd: 58, sight: 70, range: 210, ech: 3, c: [1500, 240, 980, 240, 480, 480, 160], h: 8, req: { foundry: 3 }, day: [6, 12, 20], r: [1700, 0, 900, 0, 500, 700, 600], rh: 9, d_: 'Hypersonic salvo launcher with the longest reach of any ground unit.' },
  aad:  { n: 'Prism Laser Defense', g: 'Support', cls: 1, dom: 'land', cap: 0, hp: 18, a: [.8, .4, 7, 7, .2, 0], d: [1, .8, 9, 9, .4, 0], spd: 62, sight: 90, radar: 260, aa: 130, ech: 2, shield: .22, c: [900, 160, 640, 180, 260, 420, 80], h: 5, req: { foundry: 2 }, day: [1, 7, 15], r: [1000, 0, 500, 0, 250, 500, 350], rh: 6, d_: 'Beam battery that burns aircraft and shoots down missiles over nearby friends.' },
  radar:{ n: 'Argus Sensor Truck', g: 'Support', cls: 1, dom: 'land', cap: 0, hp: 12, a: [0, 0, 0, 0, 0, 0], d: [.6, .4, .3, .3, .1, 0], spd: 70, sight: 120, radar: 480, detect: 260, ech: 3, c: [650, 120, 320, 100, 120, 460, 60], h: 4, req: { foundry: 1 }, day: [1, 7, 15], r: [700, 0, 200, 0, 150, 550, 250], rh: 5, d_: 'Long-range sensor net. Shows contacts far past the front.' },
  gun:  { n: 'Hornet Gunship', g: 'Rotary', cls: 3, dom: 'air', hp: 17, a: [6.6, 2.4, .8, 2, 1.4, .5], d: [2, 1, .8, 1.6, .8, .2], spd: 430, rng: 420, sight: 120, ech: 1, c: [1150, 180, 640, 180, 520, 280, 60], h: 6, req: { aero: 1 }, day: [1, 7, 15], r: [1100, 0, 500, 0, 500, 350, 350], rh: 6, d_: 'Tiltrotor close support. Tears up infantry.' },
  hawk: { n: 'Talon Tank Killer', g: 'Rotary', cls: 3, dom: 'air', hp: 18, a: [2, 7, .6, 2, 2.4, 3], d: [1.2, 2, .6, 1.8, 1, .6], spd: 400, rng: 420, sight: 120, ech: 1, c: [1300, 180, 760, 180, 580, 360, 90], h: 7, req: { aero: 2 }, day: [4, 10, 18], r: [1300, 0, 600, 0, 600, 450, 450], rh: 7, d_: 'Heavy tiltrotor that hunts armor and submarines.' },
  asf:  { n: 'Peregrine Interceptor', g: 'Fixed wing', cls: 2, dom: 'air', hp: 18, a: [.6, .4, 8.4, 8, .6, 0], d: [.4, .4, 6.6, 6, .6, 0], spd: 1700, rng: 1100, sight: 150, radar: 320, ech: 1, c: [1500, 180, 760, 160, 760, 480, 120], h: 7, req: { aero: 1 }, day: [1, 7, 15], r: [1300, 0, 500, 0, 700, 600, 450], rh: 7, d_: 'Owns the sky it patrols. Little use against the ground.' },
  stf:  { n: 'Arclight Strike Jet', g: 'Fixed wing', cls: 2, dom: 'air', hp: 18, a: [5.6, 6, 2, 2, 5.4, .5], d: [.6, .6, 2.6, 2.4, 1.2, 0], spd: 1450, rng: 1200, sight: 130, ech: 1, c: [1750, 180, 860, 180, 860, 560, 160], h: 8, req: { aero: 2 }, day: [3, 9, 17], r: [1600, 0, 600, 0, 800, 700, 550], rh: 8, d_: 'Multi-role attack jet. Good against anything it can reach.' },
  bmb:  { n: 'Nightfall Stealth Bomber', g: 'Fixed wing', cls: 2, dom: 'air', hp: 22, a: [9, 9, .4, .4, 6, 0], d: [.4, .4, 1, 1, .4, 0], spd: 1100, rng: 3800, sight: 100, stealth: 1, siege: 1, ech: 1, c: [3400, 240, 1500, 240, 1500, 1200, 520], h: 14, req: { aero: 4 }, day: [8, 14, 22], r: [3200, 0, 1200, 0, 1500, 1400, 1100], rh: 14, d_: 'Crosses continents unseen and wrecks buildings as well as armies.' },
  uav:  { n: 'Halo Recon Drone', g: 'Fixed wing', cls: 2, dom: 'air', drone: 1, hp: 10, a: [0, 0, 0, 0, 0, 0], d: [0, 0, .5, .5, 0, 0], spd: 650, rng: 1700, sight: 260, radar: 620, detect: 200, ech: 3, c: [800, 0, 340, 0, 320, 560, 80], h: 5, req: { aero: 1 }, day: [1, 7, 15], r: [900, 0, 200, 0, 300, 650, 300], rh: 5, d_: 'High-altitude eyes. Patrol it to lift the fog over a wide area.' },
  cor:  { n: 'Riptide Corvette', g: 'Naval', cls: 4, dom: 'sea', hp: 26, a: [1, .8, 1.4, 1.6, 4.4, 3.4], d: [1, .8, 1.6, 1.8, 4, 4], spd: 74, sight: 150, radar: 260, detect: 110, ech: 1, c: [1100, 160, 880, 200, 440, 240, 0], h: 6, req: { yard: 1 }, day: [1, 7, 15], r: [900, 0, 700, 0, 400, 300, 250], rh: 5, d_: 'Fast patrol ship. Escorts convoys and finds submarines.' },
  dst:  { n: 'Sentinel Destroyer', g: 'Naval', cls: 4, dom: 'sea', hp: 38, a: [2.6, 2.2, 6, 6, 5, 6.4], d: [2, 2, 8, 8, 5, 7.4], spd: 66, sight: 150, radar: 420, detect: 190, aa: 160, shield: .18, range: 90, ech: 2, c: [2000, 220, 1500, 300, 700, 560, 120], h: 10, req: { yard: 2 }, day: [4, 10, 18], r: [1700, 0, 1000, 0, 600, 700, 500], rh: 9, d_: 'Air and submarine defense for the fleet.' },
  cru:  { n: 'Leviathan Cruiser', g: 'Naval', cls: 4, dom: 'sea', hp: 52, a: [6, 6, 1.6, 1.6, 9, 1], d: [4, 4, 2.6, 2.6, 8, 1.4], spd: 58, sight: 140, radar: 340, range: 240, ech: 2, c: [3000, 280, 2300, 380, 1000, 760, 220], h: 14, req: { yard: 3 }, day: [7, 13, 21], r: [2600, 0, 1500, 0, 900, 900, 800], rh: 12, d_: 'Railgun capital ship. Shells coasts from far offshore.' },
  sub:  { n: 'Abyss Attack Submarine', g: 'Naval', cls: 5, dom: 'sea', hp: 26, a: [0, 0, 0, 0, 9.4, 6], d: [0, 0, 0, .4, 5, 5], spd: 56, sight: 110, stealth: 1, detect: 140, ech: 1, c: [1900, 160, 1300, 200, 800, 560, 160], h: 10, req: { yard: 2 }, day: [5, 11, 19], r: [1800, 0, 900, 0, 800, 700, 600], rh: 9, d_: 'Invisible until sensors get close. Deadly to unescorted convoys.' },
  car:  { n: 'Citadel Carrier', g: 'Naval', cls: 4, dom: 'sea', base: 1, hp: 64, a: [0, 0, 1.6, 1.6, 1, .5], d: [1, 1, 4, 4, 3, 1.4], spd: 54, sight: 160, radar: 420, ech: 3, c: [4600, 420, 3400, 700, 1700, 1300, 360], h: 20, req: { yard: 4 }, day: [9, 15, 23], r: [3800, 0, 2200, 0, 1500, 1400, 1100], rh: 16, d_: 'A moving airbase. Fighters, strike jets, rotary and drones can fly from it.' },
  msl:  { n: 'Comet Hypersonic Missile', g: 'Strategic', cls: 2, dom: 'msl', hp: 6, a: [20, 26, 0, 0, 30, 0], d: [0, 0, 0, 0, 0, 0], spd: 6200, rng: 2600, sight: 0, ech: 3, siege: 1, c: [1500, 0, 600, 0, 700, 600, 180], h: 7, req: { launch: 1 }, day: [6, 12, 20], r: [2200, 0, 700, 0, 900, 1000, 800], rh: 11, d_: 'One shot against an army, fleet or city. Laser defense can stop it.' },
  orb:  { n: 'Starfall Kinetic Lance', g: 'Strategic', cls: 2, dom: 'msl', hp: 10, a: [70, 80, 0, 0, 90, 20], d: [0, 0, 0, 0, 0, 0], spd: 16000, rng: 20100, sight: 0, ech: 3, siege: 4, terror: 1, c: [7500, 0, 2600, 0, 3200, 3000, 1500], h: 26, req: { launch: 3 }, day: [14, 20, 28], r: [7000, 0, 2500, 0, 3000, 3400, 2800], rh: 24, d_: 'An orbital strike that levels a city center. The world does not forgive its use.' },
  sat:  { n: 'Overwatch Satellite', g: 'Strategic', cls: 2, dom: 'msl', hp: 6, a: [0, 0, 0, 0, 0, 0], d: [0, 0, 0, 0, 0, 0], spd: 24000, rng: 20100, sight: 0, ech: 3, c: [2200, 0, 500, 0, 900, 1300, 300], h: 10, req: { launch: 1 }, day: [6, 12, 20], r: [2000, 0, 400, 0, 700, 1300, 700], rh: 10, d_: 'Parks over a region for three days and shows everything beneath it.' },
  reb:  { n: 'Insurgent Cell', g: 'Irregular', cls: 0, dom: 'land', cap: 1, hp: 11, a: [2.4, 1.2, .1, .4, 0, 0], d: [2.8, 1.6, .2, .5, 0, 0], spd: 36, sight: 60, ech: 1, hidden: 1, c: [0, 0, 0, 0, 0, 0, 0], h: 0, req: {}, day: [1, 1, 1], r: [0, 0, 0, 0, 0, 0, 0], rh: 0, d_: 'Armed locals.' },
};
// civil programmes: 3 levels each
export const CIV = {
  grid: { n: 'Grid Restoration', d: '+5% output of every resource per level.', day: [1, 7, 15], r: [1400, 200, 400, 0, 200, 400, 350], rh: 7 },
  field: { n: 'Field Medicine', d: 'Units recover 1 hull point per day anywhere on land, per level.', day: [3, 10, 18], r: [1100, 700, 0, 0, 0, 350, 300], rh: 6 },
  civic: { n: 'Civic Resilience', d: '+3 morale target everywhere per level.', day: [1, 8, 16], r: [1200, 600, 0, 0, 0, 300, 300], rh: 6 },
  logi: { n: 'Logistics Networks', d: 'Ground formations move 6% faster per level.', day: [4, 11, 19], r: [1300, 0, 500, 0, 500, 350, 300], rh: 7 },
};
export const MK = ['', 'I', 'II', 'III'];
export const mkMul = m => 1 + (m - 1) * .24, mkHp = m => 1 + (m - 1) * .16;

export const SPEEDS = { std: { n: 'Standard', d: 'One game hour per real hour, like the classic persistent rounds.', x: 1 }, fast: { n: 'Accelerated', d: 'Four times real time.', x: 4 }, blitz: { n: 'Blitz', d: 'One game day per real hour.', x: 24 } };
export const LENGTHS = { short: { n: 'Flashpoint', vp: 350, day: 40 }, normal: { n: 'World War', vp: 700, day: 90 }, long: { n: 'Total Collapse', vp: 1400, day: 200 } };
export const DIFF = { calm: { n: 'Recruit', grace: 6, aggr: .55, eco: .85 }, normal: { n: 'Officer', grace: 4, aggr: 1, eco: 1 }, hard: { n: 'Marshal', grace: 2, aggr: 1.5, eco: 1.2 } };
export const COAL_MAX = 4, COAL_VP = 1.6;
export const BASE_PRICE = [1, 1.6, 2.1, 0, 2.6, 3.2, 4.2]; // credits per unit
