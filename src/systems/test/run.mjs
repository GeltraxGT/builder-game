// Systems behaviour test. Run with: node src/systems/test/run.mjs
// Calls the public API the way the game does and asserts literal outcomes.
import { createSystems, defaultState, debugGrant, enableDebug, disableDebug } from '../index.js';

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    passed += 1;
    console.log('ok - ' + label);
  } else {
    failed += 1;
    console.log('FAIL - ' + label);
  }
}

function assertEqual(actual, expected, label) {
  assert(actual === expected, label + ' (got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected) + ')');
}

function memoryStorage() {
  const store = {};
  return {
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => { store[key] = String(value); },
    removeItem: (key) => { delete store[key]; },
  };
}

function freshSystems() {
  return createSystems(defaultState(1337), null, memoryStorage());
}

// Axe recipe: 1 stone, 2 wood, 2 fibre in, hasAxe flag out.
{
  const s = freshSystems();
  s.inventory.add('stone', 1);
  s.inventory.add('wood', 2);
  s.inventory.add('fibre', 2);
  const before = s.crafting.craft('stone-axe');
  assertEqual(before.ok, true, 'axe recipe crafts with exact materials');
  assertEqual(s.state.flags.hasAxe, true, 'axe craft sets hasAxe flag');
  assertEqual(s.inventory.qty('stone'), 0, 'axe craft consumes the stone');
  assertEqual(s.inventory.qty('wood'), 0, 'axe craft consumes the wood');
  assertEqual(s.inventory.qty('fibre'), 0, 'axe craft consumes the fibre');
  const again = s.crafting.craft('stone-axe');
  assertEqual(again.ok, false, 'axe recipe fails cleanly with no materials left');
  assertEqual(again.reason, 'missing stone x1, wood x2, fibre x2', 'axe failure names the missing materials');
}

// Skill gate blocks a recipe until the node is unlocked.
{
  const s = freshSystems();
  s.inventory.add('wood', 4);
  const blocked = s.crafting.craft('plank');
  assertEqual(blocked.ok, false, 'plank recipe blocked without woodworking skill');
  assertEqual(blocked.reason, 'needs skill crafting:woodworking', 'plank block names the missing skill');
  assertEqual(s.inventory.qty('wood'), 4, 'blocked craft consumes nothing');
  s.skills.addXp('crafting', 300);
  s.skills.unlock('crafting', 'knot-tying');
  const unlocked = s.skills.unlock('crafting', 'woodworking');
  assertEqual(unlocked.ok, true, 'woodworking unlocks after knot-tying with a point');
  const made = s.crafting.craft('plank');
  assertEqual(made.ok, true, 'plank recipe crafts after the skill unlock');
  assertEqual(s.inventory.qty('plank'), 1, 'plank craft adds one plank');
}

// Campfire kit needs fire discovery, not just materials.
{
  const s = freshSystems();
  s.inventory.add('wood', 3);
  s.inventory.add('stone', 2);
  s.inventory.add('fibre', 1);
  const blocked = s.crafting.craft('campfire-kit');
  assertEqual(blocked.ok, false, 'campfire kit blocked before fire discovery');
  assertEqual(blocked.reason, 'needs discovery: hasFire', 'campfire block names the missing discovery');
  s.state.flags.hasFire = true;
  const made = s.crafting.craft('campfire-kit');
  assertEqual(made.ok, true, 'campfire kit crafts after fire discovery');
}

// Quest chain advances when its checks pass.
{
  const s = freshSystems();
  assertEqual(s.quests.current(), 'first-wood', 'first quest is punch first wood');
  s.inventory.add('wood', 1);
  const advanced = s.quests.advance();
  assertEqual(advanced, 'first-wood', 'quest advances when wood is held');
  assertEqual(s.quests.isDone('first-wood'), true, 'first quest is marked done');
  assertEqual(s.quests.current(), 'gather-fibre', 'next quest is gather fibre');
  assertEqual(s.state.skills.gathering.xp, 20, 'quest reward grants 20 gathering xp');
}

// Meters drain over time, warmth rises near fire, food restores hunger.
{
  const s = freshSystems();
  s.survival.tick(100);
  assertEqual(s.state.player.hunger, 98, 'hunger drains 2 points over 100 seconds');
  assertEqual(s.state.player.thirst, 97, 'thirst drains 3 points over 100 seconds');
  assertEqual(s.state.player.warmth, 99, 'warmth drains 1 point over 100 seconds without fire');
  s.state.flags.hasFire = true;
  s.state.player.warmth = 50;
  s.survival.tick(10);
  assertEqual(s.state.player.warmth, 55, 'warmth rises 5 points over 10 seconds near fire');
  s.state.player.hunger = 40;
  s.inventory.add('food', 1);
  const ate = s.survival.eat();
  assertEqual(ate.ok, true, 'eating succeeds with food held');
  assertEqual(s.state.player.hunger, 65, 'eating restores 25 hunger');
  assertEqual(s.inventory.qty('food'), 0, 'eating consumes the food');
}

// Save then load round-trips the state exactly.
{
  const store = memoryStorage();
  const s = createSystems(defaultState(1337), null, store);
  s.inventory.add('wood', 7);
  s.inventory.add('stone', 2);
  s.state.flags.hasAxe = true;
  s.state.flags.woodChopped = 12;
  s.state.player.hunger = 73;
  s.state.day = 3;
  s.skills.addXp('gathering', 150);
  const before = JSON.stringify(s.state);
  s.save();
  s.inventory.add('wood', 50);
  s.state.flags.hasAxe = false;
  s.state.day = 9;
  const loaded = s.load();
  assertEqual(loaded.ok, true, 'load succeeds after a save');
  assertEqual(loaded.seed, 1337, 'load reports the saved seed');
  assertEqual(JSON.stringify(s.state), before, 'save then load restores the exact state');
  assertEqual(s.inventory.qty('wood'), 7, 'loaded wood count matches the saved count');
}

// Inventory clamps to stack and weight limits.
{
  const s = freshSystems();
  const heavy = s.inventory.add('stone', 40);
  assertEqual(heavy.added, 30, 'stone add clamps at the 60 carry weight limit');
  assertEqual(heavy.rejected, 10, 'stone add reports the rejected remainder');
  const water = freshSystems().inventory.add('water', 30);
  assertEqual(water.added, 20, 'water add clamps at its stack max of 20');
}

// Debug fast-forward is off by default and never auto-enables.
{
  const s = freshSystems();
  const off = debugGrant(s.state, 1);
  assertEqual(off.ok, false, 'debugGrant refuses while debug is disabled');
  assertEqual(s.state.flags.hasAxe, false, 'disabled debugGrant changes nothing');
  enableDebug();
  const on = debugGrant(s.state, 1);
  assertEqual(on.ok, true, 'debugGrant works after an explicit enable');
  assertEqual(s.state.flags.hasAxe, true, 'stage 1 debug grant sets hasAxe');
  disableDebug();
  const offAgain = debugGrant(s.state, 2);
  assertEqual(offAgain.ok, false, 'debugGrant refuses again after disable');
}

// Core-shaped state (level 0 trees, no points field, dense inventory)
// normalizes cleanly and never stalls the XP loop.
{
  const coreLike = {
    seed: 1337, timeOfDay: 8, day: 1, weather: 'clear',
    player: { pos: [0, 0, 0], stamina: 100, hunger: 100, thirst: 100, warmth: 100, health: 100 },
    inv: { wood: 0, stone: 0, fibre: 0, leaf: 0, food: 0, water: 0, clay: 0, iron: 0, rope: 0, plank: 0, thatch: 0, glass: 0 },
    skills: {
      gathering: { xp: 0, level: 0, unlocked: [] },
      crafting: { xp: 0, level: 0, unlocked: [] },
      building: { xp: 0, level: 0, unlocked: [] },
    },
    quests: {}, buildings: [], flags: { hasFire: false, hasAxe: false },
  };
  const s = createSystems(coreLike, null, memoryStorage());
  assertEqual(s.state.skills.gathering.level, 1, 'core level 0 tree normalizes to level 1');
  assertEqual(s.state.skills.gathering.points, 0, 'core tree gains a points field of 0');
  const gained = s.skills.addXp('gathering', 100);
  assertEqual(gained.level, 2, 'xp on a normalized core tree levels up once');
  assertEqual(gained.gained, 1, 'xp on a normalized core tree grants one point');
}

console.log('---');
console.log('passed: ' + passed + ', failed: ' + failed);
if (failed > 0) process.exit(1);
