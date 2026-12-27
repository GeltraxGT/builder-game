// Animal state machine. Pure functions over plain records. No THREE.
// States: idle, wander, graze, flee, chase. This is the domain model, so
// the rules live here and the mesh code in index.js only renders them.
//
// Animal record: { id, species, state, stateTime, pos: {x, y, z},
//   target: {x, z} | null, heading, phase, def } where def is the species
// row from species.js.
//
// Context: { dt, playerPos: {x, z} | null, playerSpeed, attacked, rng,
//   walkable(x, z), home: {x, z, r} }. walkable defaults to always true.
// rng defaults to Math.random. attacked is set by the caller for one tick
// when this animal was hit.
//
// Wandering uses a NavMesh-lite simplification, stated plainly. There is no
// navmesh. A wander target is picked inside the home radius, the animal
// walks straight at it, and each step is checked against walkable(x, z)
// plus a slope cap. A blocked step picks a new heading. That is the whole
// avoidance model until a real navmesh lands.

export const IDLE_TIME = [2, 5];
export const GRAZE_TIME = [3, 6];
export const FLEE_TIME = 3;
export const CHASE_TIME = 3;
export const MAX_SLOPE = 1.5;

function pickTime(rng, [lo, hi]) {
  return lo + rng() * (hi - lo);
}

function dist2d(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

function fleeRadiusFor(animal, playerSpeed) {
  const def = animal.def;
  if (def.approachableSlow && playerSpeed < 1.5) return def.slowRadius;
  return def.fleeRadius;
}

// Move one step toward (tx, tz). Returns 'moved', 'arrived', or 'blocked'.
export function stepToward(animal, tx, tz, speed, dt, ctx) {
  const dx = tx - animal.pos.x;
  const dz = tz - animal.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.5) return 'arrived';
  const step = Math.min(d, speed * dt);
  const nx = animal.pos.x + (dx / d) * step;
  const nz = animal.pos.z + (dz / d) * step;
  if (ctx.walkable && !ctx.walkable(nx, nz)) return 'blocked';
  animal.pos.x = nx;
  animal.pos.z = nz;
  animal.heading = Math.atan2(dx, dz);
  animal.phase = (animal.phase || 0) + dt * speed * 2.2;
  return 'moved';
}

function pickWanderTarget(animal, ctx) {
  const home = ctx.home || { x: 0, z: 0, r: 40 };
  const a = ctx.rng() * Math.PI * 2;
  const r = Math.sqrt(ctx.rng()) * home.r;
  return { x: home.x + Math.cos(a) * r, z: home.z + Math.sin(a) * r };
}

// One tick. Mutates the animal record. Returns a list of event strings
// such as 'flee' or 'graze' for the caller to render or log.
export function stepAnimal(animal, ctx) {
  const events = [];
  const dt = ctx.dt > 0 ? ctx.dt : 0;
  const rng = ctx.rng || Math.random;
  animal.stateTime = (animal.stateTime || 0) + dt;

  const playerPos = ctx.playerPos || null;
  if (playerPos) {
    const d = dist2d(animal.pos.x, animal.pos.z, playerPos.x, playerPos.z);
    const radius = fleeRadiusFor(animal, ctx.playerSpeed || 0);
    if (animal.state !== 'flee' && animal.state !== 'chase') {
      if (ctx.attacked) {
        if (animal.def.chaseOnAttack) {
          animal.state = 'chase';
          animal.stateTime = 0;
          events.push('chase');
        } else {
          animal.state = 'flee';
          animal.stateTime = 0;
          events.push('flee');
        }
      } else if (d < radius) {
        animal.state = 'flee';
        animal.stateTime = 0;
        events.push('flee');
      }
    }
  }

  switch (animal.state) {
    case 'idle': {
      if (animal.stateTime > animal.idleFor) {
        if (rng() < animal.def.grazeBias) {
          animal.state = 'graze';
          animal.stateTime = 0;
          animal.grazeFor = pickTime(rng, GRAZE_TIME);
          events.push('graze');
        } else {
          animal.state = 'wander';
          animal.stateTime = 0;
          animal.target = pickWanderTarget(animal, { ...ctx, rng });
          events.push('wander');
        }
      }
      break;
    }
    case 'wander': {
      if (!animal.target) animal.target = pickWanderTarget(animal, { ...ctx, rng });
      const res = stepToward(animal, animal.target.x, animal.target.z, animal.def.walkSpeed, dt, ctx);
      if (res === 'arrived') {
        animal.state = 'idle';
        animal.stateTime = 0;
        animal.idleFor = pickTime(rng, IDLE_TIME);
        animal.target = null;
        events.push('idle');
      } else if (res === 'blocked') {
        animal.target = pickWanderTarget(animal, { ...ctx, rng });
        events.push('retarget');
      }
      break;
    }
    case 'graze': {
      if (animal.stateTime > animal.grazeFor) {
        animal.state = 'idle';
        animal.stateTime = 0;
        animal.idleFor = pickTime(rng, IDLE_TIME);
        events.push('idle');
      }
      break;
    }
    case 'flee': {
      if (playerPos) {
        const dx = animal.pos.x - playerPos.x;
        const dz = animal.pos.z - playerPos.z;
        const d = Math.hypot(dx, dz) || 1;
        const away = { x: animal.pos.x + (dx / d) * 10, z: animal.pos.z + (dz / d) * 10 };
        stepToward(animal, away.x, away.z, animal.def.fleeSpeed, dt, ctx);
        const nowD = dist2d(animal.pos.x, animal.pos.z, playerPos.x, playerPos.z);
        if (animal.stateTime > FLEE_TIME || nowD > animal.def.fleeRadius * 1.8) {
          animal.state = 'graze';
          animal.stateTime = 0;
          animal.grazeFor = pickTime(rng, GRAZE_TIME);
          events.push('graze');
        }
      } else {
        animal.state = 'idle';
        animal.stateTime = 0;
        animal.idleFor = pickTime(rng, IDLE_TIME);
      }
      break;
    }
    case 'chase': {
      if (playerPos) {
        stepToward(animal, playerPos.x, playerPos.z, animal.def.chaseSpeed, dt, ctx);
      }
      if (animal.stateTime > CHASE_TIME) {
        animal.state = 'flee';
        animal.stateTime = 0;
        events.push('flee');
      }
      break;
    }
    default: {
      animal.state = 'idle';
      animal.stateTime = 0;
      animal.idleFor = pickTime(rng, IDLE_TIME);
      break;
    }
  }
  return events;
}

// Fresh animal record. pos is a plain {x, y, z} object.
export function freshAnimal(id, species, def, x, z, y, rng) {
  const r = rng || Math.random;
  return {
    id,
    species,
    def,
    state: 'idle',
    stateTime: 0,
    idleFor: pickTime(r, IDLE_TIME),
    grazeFor: pickTime(r, GRAZE_TIME),
    pos: { x, y, z },
    target: null,
    heading: r() * Math.PI * 2,
    phase: 0,
    hp: 10,
    tame: 0,
  };
}
