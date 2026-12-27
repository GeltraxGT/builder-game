// Species table. One row per animal species from PLAN.md. Pure data.
// fleeRadius is the distance at which the player triggers a flee. Llamas
// are the approachable species. A slow player may come within slowRadius
// before a llama flees. chaseOnAttack means the animal turns on the player
// briefly when attacked instead of running at once.
export const SPECIES = {
  cow: {
    species: 'cow',
    bodyColor: 0x8a6b4f,
    bellyColor: 0xd9c7a7,
    size: 1.5,
    walkSpeed: 1.1,
    fleeSpeed: 3.2,
    chaseSpeed: 2.5,
    fleeRadius: 8,
    slowRadius: 8,
    grazeBias: 0.5,
    chaseOnAttack: false,
    approachableSlow: false,
    horns: true,
    longNeck: false,
  },
  sheep: {
    species: 'sheep',
    bodyColor: 0xe8e4da,
    bellyColor: 0xcfc9bb,
    size: 0.9,
    walkSpeed: 1.3,
    fleeSpeed: 3.8,
    chaseSpeed: 2.5,
    fleeRadius: 6,
    slowRadius: 6,
    grazeBias: 0.6,
    chaseOnAttack: false,
    approachableSlow: false,
    horns: false,
    longNeck: false,
  },
  pig: {
    species: 'pig',
    bodyColor: 0xe8a0a8,
    bellyColor: 0xd98a92,
    size: 0.9,
    walkSpeed: 1.4,
    fleeSpeed: 4.0,
    chaseSpeed: 2.8,
    fleeRadius: 7,
    slowRadius: 7,
    grazeBias: 0.45,
    chaseOnAttack: false,
    approachableSlow: false,
    horns: false,
    longNeck: false,
  },
  horse: {
    species: 'horse',
    bodyColor: 0x6b4a2f,
    bellyColor: 0x4a3220,
    size: 1.7,
    walkSpeed: 2.0,
    fleeSpeed: 5.5,
    chaseSpeed: 4.5,
    fleeRadius: 10,
    slowRadius: 10,
    grazeBias: 0.4,
    chaseOnAttack: true,
    approachableSlow: false,
    horns: false,
    longNeck: true,
  },
  llama: {
    species: 'llama',
    bodyColor: 0xd9c9a3,
    bellyColor: 0xc4b28a,
    size: 1.3,
    walkSpeed: 1.2,
    fleeSpeed: 3.6,
    chaseSpeed: 2.5,
    fleeRadius: 6,
    slowRadius: 2,
    grazeBias: 0.5,
    chaseOnAttack: false,
    approachableSlow: true,
    horns: false,
    longNeck: true,
  },
};

export const SPECIES_LIST = Object.keys(SPECIES);

// Default herd. At least 5 animals, one of each species.
export const DEFAULT_HERD = ['cow', 'sheep', 'pig', 'horse', 'llama', 'cow', 'sheep', 'horse'];

export function speciesDef(species) {
  return SPECIES[species] || null;
}
