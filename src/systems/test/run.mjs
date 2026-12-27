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
  assertEqual(s.state.skills.hunting.level, 1, 'core state gains a hunting tree at level 1');
  assertEqual(s.state.skills.hunting.points, 0, 'core hunting tree gains a points field of 0');
  const gained = s.skills.addXp('gathering', 100);
  assertEqual(gained.level, 2, 'xp on a normalized core tree levels up once');
  assertEqual(gained.gained, 1, 'xp on a normalized core tree grants one point');
}

// Spear recipe: 2 wood, 1 stone tip, 1 rope in, hasSpear flag out.
{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('stone', 1);
  s.inventory.add('rope', 1);
  const made = s.crafting.craft('wooden-spear');
  assertEqual(made.ok, true, 'spear recipe crafts with wood, stone tip, and rope');
  assertEqual(s.state.flags.hasSpear, true, 'spear craft sets hasSpear flag');
  assertEqual(s.inventory.qty('wood'), 0, 'spear craft consumes the wood');
  assertEqual(s.inventory.qty('rope'), 0, 'spear craft consumes the rope');
}

// Bow recipe is gated on the hunting bow skill, arrows need a bow.
{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('fibre', 3);
  const blocked = s.crafting.craft('bow');
  assertEqual(blocked.ok, false, 'bow recipe blocked without the bow skill');
  assertEqual(blocked.reason, 'needs skill hunting:bow', 'bow block names the missing skill');
  assertEqual(s.inventory.qty('wood'), 2, 'blocked bow craft consumes nothing');
  const noBow = s.crafting.craft('arrows');
  assertEqual(noBow.ok, false, 'arrows blocked without a bow');
  assertEqual(noBow.reason, 'needs discovery: hasBow', 'arrows block names the missing bow');
  s.skills.addXp('hunting', 1000);
  assertEqual(s.skills.unlock('hunting', 'tracking').ok, true, 'tracking unlocks with a point');
  assertEqual(s.skills.unlock('hunting', 'stealth').ok, true, 'stealth unlocks after tracking');
  assertEqual(s.skills.unlock('hunting', 'bow').ok, true, 'bow unlocks after stealth with two points');
  const made = s.crafting.craft('bow');
  assertEqual(made.ok, true, 'bow recipe crafts after the bow skill unlock');
  assertEqual(s.state.flags.hasBow, true, 'bow craft sets hasBow flag');
  s.inventory.add('wood', 1);
  s.inventory.add('fibre', 1);
  const arrows = s.crafting.craft('arrows');
  assertEqual(arrows.ok, true, 'arrows craft once a bow is held');
  assertEqual(s.inventory.qty('arrow'), 3, 'arrows craft adds 3 arrows');
}

// Tracking sets the footprint flag, hunting drops meat, hide, bone,
// and butchery adds 1 meat and 1 hide.
{
  const s = freshSystems();
  const tracked = s.hunting.trackAnimal();
  assertEqual(tracked.ok, true, 'tracking an animal succeeds');
  assertEqual(s.state.flags.trackedAnimal, true, 'tracking sets the footprint flag');
  assertEqual(s.state.skills.hunting.xp, 10, 'tracking grants 10 hunting xp');
  const noWeapon = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(noWeapon.ok, false, 'hunting fails without a spear');
  assertEqual(noWeapon.reason, 'needs a wooden spear', 'hunt failure names the missing spear');
  s.state.flags.hasSpear = true;
  const kill = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(kill.ok, true, 'spear hunt succeeds with a spear held');
  assertEqual(kill.drops.meat, 1, 'rabbit drops 1 meat');
  assertEqual(kill.drops.hide, 1, 'rabbit drops 1 hide');
  assertEqual(kill.drops.bone, 1, 'rabbit drops 1 bone');
  assertEqual(s.inventory.qty('meat_raw'), 1, 'rabbit hunt adds 1 raw meat');
  assertEqual(s.inventory.qty('hide'), 1, 'rabbit hunt adds 1 hide');
  assertEqual(s.state.flags.animalsHunted, 1, 'rabbit hunt counts one animal hunted');
  s.skills.addXp('hunting', 1000);
  assertEqual(s.skills.unlock('hunting', 'tracking').ok, true, 'tracking unlocks for the butchery check');
  assertEqual(s.skills.unlock('hunting', 'butchery').ok, true, 'butchery unlocks after tracking');
  const deer = s.hunting.huntAnimal('deer', 'spear');
  assertEqual(deer.ok, true, 'deer hunt succeeds with butchery unlocked');
  assertEqual(deer.drops.meat, 4, 'butchery adds 1 meat to deer drops');
  assertEqual(deer.drops.hide, 3, 'butchery adds 1 hide to deer drops');
  assertEqual(deer.drops.bone, 2, 'butchery leaves deer bone drops unchanged');
}

// Stealth halves the stamina cost of a hunt, trapper removes the
// cost on passive prey but never on dangerous prey.
{
  const s = freshSystems();
  s.state.flags.hasSpear = true;
  s.state.player.stamina = 5;
  const tired = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(tired.ok, false, 'spear hunt fails with only 5 stamina');
  assertEqual(tired.reason, 'needs 10 stamina, has 5', 'stamina failure names the cost and the stamina held');
  s.skills.addXp('hunting', 1000);
  s.skills.unlock('hunting', 'tracking');
  s.skills.unlock('hunting', 'stealth');
  const quiet = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(quiet.ok, true, 'stealth halves the spear stamina cost to 5');
  assertEqual(s.state.player.stamina, 0, 'stealth hunt spends the remaining 5 stamina');
}
{
  const s = freshSystems();
  s.state.flags.hasSpear = true;
  s.state.player.stamina = 5;
  s.skills.addXp('hunting', 1000);
  s.skills.unlock('hunting', 'tracking');
  s.skills.unlock('hunting', 'stealth');
  s.skills.unlock('hunting', 'trapper');
  const trapped = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(trapped.ok, true, 'trapper hunt of passive prey costs no stamina');
  assertEqual(s.state.player.stamina, 5, 'trapper hunt spends no stamina on passive prey');
  s.state.player.stamina = 4;
  const boar = s.hunting.huntAnimal('boar', 'spear');
  assertEqual(boar.ok, false, 'trapper never zeroes the cost on dangerous prey');
  assertEqual(boar.reason, 'needs 5 stamina, has 4', 'dangerous hunt failure names the stealth-halved cost');
}

// Raw meat harms, cooked meat restores hunger. Cooking needs fire,
// tanning needs fire, leather clothing halves warmth drain.
{
  const s = freshSystems();
  s.state.player.hunger = 50;
  s.state.player.health = 80;
  s.inventory.add('meat_raw', 1);
  const blocked = s.crafting.craft('cooked-meat');
  assertEqual(blocked.ok, false, 'cooking meat blocked before fire discovery');
  assertEqual(blocked.reason, 'needs discovery: hasFire', 'cooking block names the missing discovery');
  const raw = s.survival.eatMeat('meat_raw');
  assertEqual(raw.ok, true, 'eating raw meat succeeds but harms');
  assertEqual(s.state.player.hunger, 40, 'raw meat costs 10 hunger');
  assertEqual(s.state.player.health, 75, 'raw meat costs 5 health');
  s.state.flags.hasFire = true;
  s.inventory.add('meat_raw', 1);
  const made = s.crafting.craft('cooked-meat');
  assertEqual(made.ok, true, 'cooked meat crafts at a campfire');
  assertEqual(s.inventory.qty('meat_cooked'), 1, 'cooking adds 1 cooked meat');
  assertEqual(s.state.flags.meatCooked, 1, 'cooking counts one cooked meal');
  const cooked = s.survival.eatMeat('meat_cooked');
  assertEqual(cooked.ok, true, 'eating cooked meat succeeds');
  assertEqual(s.state.player.hunger, 70, 'cooked meat restores 30 hunger');
  assertEqual(s.state.player.health, 75, 'cooked meat costs no health');
}
{
  const s = freshSystems();
  s.state.flags.hasFire = true;
  s.inventory.add('hide', 1);
  const tanned = s.crafting.craft('leather');
  assertEqual(tanned.ok, true, 'hide tans into leather at the campfire');
  assertEqual(s.inventory.qty('leather'), 1, 'tanning adds 1 leather');
  s.inventory.add('leather', 1);
  const clothed = s.crafting.craft('leather-clothing');
  assertEqual(clothed.ok, true, 'leather clothing crafts from 2 leather');
  assertEqual(s.state.flags.hasLeatherClothing, true, 'leather clothing sets the warmth flag');
  s.state.flags.hasFire = false;
  s.state.player.warmth = 100;
  s.survival.tick(100);
  assertEqual(s.state.player.warmth, 99.5, 'leather clothing halves warmth drain over 100 seconds');
}
{
  const s = freshSystems();
  s.state.flags.hasBoneKnife = false;
  s.inventory.add('bone', 1);
  s.inventory.add('wood', 1);
  const knife = s.crafting.craft('bone-knife');
  assertEqual(knife.ok, true, 'bone knife crafts from bone and wood');
  assertEqual(s.state.flags.hasBoneKnife, true, 'bone knife sets hasBoneKnife flag');
}

// Hunting quest chain advances in order after fire discovery.
{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('fibre', 3);
  s.inventory.add('stone', 1);
  s.state.flags.hasAxe = true;
  s.state.flags.woodChopped = 10;
  s.state.flags.hasFire = true;
  s.state.flags.hasSpear = true;
  s.state.flags.trackedAnimal = true;
  s.state.flags.animalsHunted = 1;
  s.state.flags.meatCooked = 1;
  s.state.flags.hasLeatherClothing = true;
  s.state.flags.dangerousHunted = 1;
  let advanced = 0;
  for (let i = 0; i < 12; i++) {
    if (s.quests.advance()) advanced += 1;
    else break;
  }
  assertEqual(advanced, 12, 'quest chain advances through all early and hunting quests');
  assertEqual(s.quests.isDone('craft-spear'), true, 'craft spear quest is done');
  assertEqual(s.quests.isDone('track-animal'), true, 'track animal quest is done');
  assertEqual(s.quests.isDone('hunt-first'), true, 'hunt first animal quest is done');
  assertEqual(s.quests.isDone('cook-meat'), true, 'cook meat quest is done');
  assertEqual(s.quests.isDone('craft-leather-clothing'), true, 'craft leather clothing quest is done');
  assertEqual(s.quests.isDone('hunt-dangerous'), true, 'hunt dangerous animal quest is done');
  assertEqual(s.quests.current(), 'build-lean-to', 'next quest after the hunting chain is build a lean-to');
}

console.log('---');
console.log('passed: ' + passed + ', failed: ' + failed);
if (failed > 0) process.exit(1);
