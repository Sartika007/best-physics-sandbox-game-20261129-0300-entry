// Bentur Yard — configuration: world size, physics constants, palette and tools.
// One job: every tunable number lives here so the other modules stay logic-only.

export const WORLD = {
  width: 1280,
  height: 800,
  // The playfield floor. The DOM toolbar sits above the canvas; the canvas
  // itself is exactly this size, so world pixels and canvas pixels match.
  floorY: 760,
  leftWall: 8,
  rightWall: 1272,
};

export const PHYSICS = {
  gravity: 1500, // px per second squared, downward at rest
  airDrag: 0.9992, // velocity kept per verlet step (1 = no drag)
  groundFriction: 0.86, // horizontal velocity kept on a floor bounce
  wallFriction: 0.9,
  restitution: 0.32, // bounciness of a particle hitting a static segment
  iterations: 3, // constraint relaxation passes per step
  substeps: 2, // physics steps per rendered frame
  maxParticles: 700,
  maxParts: 160,
  // A constraint snaps when stretched past this multiple of its rest length.
  breakStrain: 1.7,
};

export const PALETTE = {
  skyTop: '#1d2f52',
  skyMid: '#2e4a7a',
  skyBottom: '#5d7ea6',
  hillFar: '#24406b',
  hillNear: '#1b3257',
  floor: '#3a2c22',
  floorTop: '#6b4f35',
  grid: 'rgba(255,255,255,0.05)',
  wood: '#b98a4a',
  woodDark: '#8a6132',
  woodLight: '#d9ab68',
  metal: '#9aa7b5',
  metalDark: '#5f6d7d',
  metalLight: '#cdd7e2',
  rubber: '#2c2f36',
  rubberMark: '#f2c14e',
  balloonRed: '#e5484d',
  balloonBlue: '#3e8ede',
  balloonGold: '#f2c14e',
  bombBody: '#22242a',
  bombFuse: '#f2a541',
  rocketBody: '#e8e8ec',
  rocketFin: '#e5484d',
  rocketFlame: '#ff9d2e',
  rope: '#d8c49a',
  pin: '#f2c14e',
  crateGold: '#f2c14e',
  text: '#f4efe4',
  textDim: '#b9c2cf',
  panel: 'rgba(12,18,32,0.82)',
  panelEdge: 'rgba(244,239,228,0.22)',
  accent: '#f2c14e',
  danger: '#e5484d',
  good: '#57c785',
};

// Every spawnable part: its toolbar label, key, colour and cost in scrap.
// Scrap is the sandbox currency: free play grants a steady trickle so the
// player can always build, and challenges pay a bonus on completion.
export const TOOLS = [
  { id: 'drag', label: 'Grab', key: '1', cost: 0 },
  { id: 'crate', label: 'Crate', key: '2', cost: 10 },
  { id: 'plank', label: 'Plank', key: '3', cost: 8 },
  { id: 'ball', label: 'Ball', key: '4', cost: 6 },
  { id: 'wheel', label: 'Wheel', key: '5', cost: 14 },
  { id: 'balloon', label: 'Balloon', key: '6', cost: 12 },
  { id: 'rocket', label: 'Rocket', key: '7', cost: 20 },
  { id: 'bomb', label: 'Bomb', key: '8', cost: 15 },
  { id: 'rope', label: 'Rope', key: '9', cost: 5 },
  { id: 'pin', label: 'Pin', key: '0', cost: 4 },
  { id: 'erase', label: 'Erase', key: 'x', cost: 0 },
];

export const PART_COST = Object.fromEntries(TOOLS.map((t) => [t.id, t.cost]));

// Challenge contracts: what the player must do, and what it pays.
export const CHALLENGES = [
  {
    id: 'topple',
    name: 'Runtuhkan Menara',
    blurb: 'Knock 8 crates off the platform. You get 3 bombs.',
    target: 8,
    reward: 120,
  },
  {
    id: 'launch',
    name: 'Lontar Kereta',
    blurb: 'Build a cart and drive it past the red flag.',
    target: 1,
    reward: 150,
  },
  {
    id: 'lift',
    name: 'Balon Emas',
    blurb: 'Lift the golden crate above the line and hold it 10s.',
    target: 10,
    reward: 150,
  },
];

export const STARTING_SCRAP = 120;
export const SCRAP_TRICKLE = 2; // scrap per second in free play
