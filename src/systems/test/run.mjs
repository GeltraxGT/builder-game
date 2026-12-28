// Systems behaviour test. Run with: node src/systems/test/run.mjs
// Calls the public API the way the game does and asserts literal outcomes.
import { createSystems, defaultState, debugGrant, enableDebug, disableDebug, SKILL_TREES, LEVEL_THRESHOLDS } from '../index.js';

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

// All eleven trees exist with per-tree XP and levels, and no generic
// points field exists anywhere in the state.
{
  const s = freshSystems();
  assertEqual(SKILL_TREES.length, 11, 'eleven skill trees exist');
  for (const tree of SKILL_TREES) {
    assertEqual(s.state.skills[tree].level, 1, tree + ' starts at level 1');
    assertEqual(s.state.skills[tree].xp, 0, tree + ' starts at 0 xp');
    assert(!('points' in s.state.skills[tree]), tree + ' has no points field');
    assert(!('unlocked' in s.state.skills[tree]), tree + ' has no unlocked list');
  }
  assert(JSON.stringify(s.state).indexOf('points') === -1, 'no points string anywhere in the state');
}

// Level thresholds are cumulative XP: 0, 50, 150, 300, 500, 750,
// 1050, 1400, 1800, 2250 for levels 1 to 10.
{
  assertEqual(JSON.stringify(LEVEL_THRESHOLDS), JSON.stringify([0, 50, 150, 300, 500, 750, 1050, 1400, 1800, 2250]), 'level thresholds match PLAN.md');
  const s = freshSystems();
  const almost = s.skills.addXp('woodcutting', 49);
  assertEqual(almost.level, 1, '49 woodcutting xp is still level 1');
  const leveled = s.skills.addXp('woodcutting', 1);
  assertEqual(leveled.level, 2, '50 woodcutting xp reaches level 2');
  assertEqual(leveled.gained, 1, 'reaching level 2 gains one level');
  assertEqual(JSON.stringify(leveled.unlocked), JSON.stringify([]), 'level 2 unlocks nothing new in woodcutting');
  const maxed = s.skills.addXp('mining', 2250);
  assertEqual(maxed.level, 10, '2250 mining xp reaches level 10');
}

// Per-tree XP gain: doing the thing earns XP in its own tree only.
{
  const s = freshSystems();
  s.skills.award('gathering', 'fibre');
  assertEqual(s.state.skills.gathering.xp, 2, 'gathering fibre grants 2 gathering xp');
  assertEqual(s.state.skills.crafting.xp, 0, 'gathering grants no crafting xp');
  s.skills.award('woodcutting', 'chop');
  assertEqual(s.state.skills.woodcutting.xp, 5, 'an axe chop grants 5 woodcutting xp');
  s.skills.award('survival', 'fire');
  assertEqual(s.state.skills.survival.xp, 3, 'starting a fire grants 3 survival xp');
}

// A level-up unlocks the node for that level, with no points spent.
// The stone axe node is level 1, matching its recipe gate.
{
  const s = freshSystems();
  assertEqual(s.skills.has('woodcutting', 'stone-axe'), true, 'stone axe node is learned at woodcutting level 1');
  s.skills.addXp('woodcutting', 50);
  assertEqual(s.skills.has('woodcutting', 'stone-axe'), true, 'stone axe node stays learned at woodcutting level 2');
  const tooSoon = s.skills.unlock('woodcutting', 'iron-axe');
  assertEqual(tooSoon.ok, false, 'iron axe unlock fails at woodcutting level 2');
  assertEqual(tooSoon.reason, 'needs woodcutting level 3, has level 2', 'iron axe failure names the level needed');
  const learned = s.skills.unlock('woodcutting', 'stone-axe');
  assertEqual(learned.ok, true, 'unlock reports the level-earned node as learned');
}

// Axe recipe: 1 stone, 2 wood, 2 fibre in, hasAxe flag and a 40-use
// stone axe tool out. Crafting a tool grants 10 crafting XP.
{
  const s = freshSystems();
  s.inventory.add('stone', 1);
  s.inventory.add('wood', 2);
  s.inventory.add('fibre', 2);
  const before = s.crafting.craft('stone-axe');
  assertEqual(before.ok, true, 'axe recipe crafts with exact materials');
  assertEqual(s.state.flags.hasAxe, true, 'axe craft sets hasAxe flag');
  assertEqual(s.tools.durability('stone-axe'), 40, 'axe craft grants a stone axe with 40 durability');
  assertEqual(s.state.skills.crafting.xp, 10, 'crafting a tool grants 10 crafting xp');
  assertEqual(s.inventory.qty('stone'), 0, 'axe craft consumes the stone');
  assertEqual(s.inventory.qty('wood'), 0, 'axe craft consumes the wood');
  assertEqual(s.inventory.qty('fibre'), 0, 'axe craft consumes the fibre');
  const again = s.crafting.craft('stone-axe');
  assertEqual(again.ok, false, 'axe recipe fails cleanly with no materials left');
  assertEqual(again.reason, 'missing stone x1, wood x2, fibre x2', 'axe failure names the missing materials');
}

// Recipe gates check tree levels and fail cleanly with a reason.
{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('fibre', 3);
  const blocked = s.crafting.craft('bow');
  assertEqual(blocked.ok, false, 'bow recipe blocked below hunting level 2');
  assertEqual(blocked.reason, 'needs hunting level 2, has level 1', 'bow block names the level needed');
  assertEqual(s.inventory.qty('wood'), 2, 'blocked bow craft consumes nothing');
  s.skills.addXp('hunting', 50);
  assertEqual(s.state.skills.hunting.level, 2, '50 hunting xp reaches level 2');
  const made = s.crafting.craft('bow');
  assertEqual(made.ok, true, 'bow recipe crafts at hunting level 2');
  assertEqual(s.state.flags.hasBow, true, 'bow craft sets hasBow flag');
  assertEqual(s.tools.durability('bow'), 60, 'bow craft grants a bow with 60 durability');
  s.inventory.add('wood', 1);
  s.inventory.add('fibre', 1);
  const arrows = s.crafting.craft('arrows');
  assertEqual(arrows.ok, true, 'arrows craft once a bow is held');
  assertEqual(s.inventory.qty('arrow'), 3, 'arrows craft adds 3 arrows');
}

// Plank crafts at crafting level 1. Campfire kit places a campfire, so
// it needs no fire first. Crafting it returns placesFire for the scene.
{
  const s = freshSystems();
  s.inventory.add('wood', 4);
  const made = s.crafting.craft('plank');
  assertEqual(made.ok, true, 'plank recipe crafts at crafting level 1');
  assertEqual(s.inventory.qty('plank'), 1, 'plank craft adds one plank');
  assertEqual(s.state.skills.crafting.xp, 5, 'crafting a recipe grants 5 crafting xp');
  s.inventory.add('wood', 3);
  s.inventory.add('stone', 2);
  s.inventory.add('fibre', 1);
  const kit = s.crafting.craft('campfire-kit');
  assertEqual(kit.ok, true, 'campfire kit crafts with no fire yet');
  assertEqual(kit.result.placesFire, true, 'campfire kit result places a fire');
}

// Tool durability: each use costs 1, the tool breaks at 0, and a
// repair for half the craft cost restores full durability.
{
  const s = freshSystems();
  s.inventory.add('stone', 1);
  s.inventory.add('wood', 2);
  s.inventory.add('fibre', 2);
  s.crafting.craft('stone-axe');
  for (let i = 0; i < 39; i++) s.tools.use('stone-axe');
  assertEqual(s.tools.durability('stone-axe'), 1, 'stone axe has 1 durability after 39 uses');
  assertEqual(s.tools.usable('stone-axe'), true, 'stone axe is still usable at 1 durability');
  const last = s.tools.use('stone-axe');
  assertEqual(last.ok, true, 'the 40th axe use succeeds');
  assertEqual(last.broken, true, 'the 40th axe use breaks the tool');
  assertEqual(s.tools.durability('stone-axe'), 0, 'stone axe durability is 0 after 40 uses');
  assertEqual(s.tools.usable('stone-axe'), false, 'a broken axe is not usable');
  const again = s.tools.use('stone-axe');
  assertEqual(again.ok, false, 'using a broken axe fails');
  assertEqual(again.reason, 'Stone Axe is broken', 'broken axe failure names the tool');
  const noMats = s.tools.repair('stone-axe');
  assertEqual(noMats.ok, false, 'repair fails without materials');
  assertEqual(noMats.reason, 'missing stone x1, wood x1, fibre x1', 'repair failure names the half craft cost');
  s.inventory.add('stone', 1);
  s.inventory.add('wood', 1);
  s.inventory.add('fibre', 1);
  const repaired = s.tools.repair('stone-axe');
  assertEqual(repaired.ok, true, 'repair succeeds with half the craft cost');
  assertEqual(s.tools.durability('stone-axe'), 40, 'repair restores full durability');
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
  assertEqual(s.state.skills.woodcutting.xp, 20, 'quest reward grants 20 woodcutting xp');
}

// Meters drain per in-game hour: 100 seconds is 4 game hours.
// Hunger drains 4 per hour, thirst 5, warmth 2 in daylight, sleep 4.
{
  const s = freshSystems();
  s.survival.tick(100);
  assertEqual(s.state.player.hunger, 84, 'hunger drains 16 points over 4 game hours');
  assertEqual(s.state.player.thirst, 80, 'thirst drains 20 points over 4 game hours');
  assertEqual(s.state.player.warmth, 92, 'warmth drains 8 points over 4 daylight hours');
  assertEqual(s.state.player.sleep, 84, 'sleep drains 16 points over 4 game hours');
  s.state.flags.hasFire = true;
  s.state.player.warmth = 50;
  s.survival.tick(25);
  assertEqual(s.state.player.warmth, 65, 'warmth rises 15 points over 1 game hour near fire');
  s.state.player.hunger = 40;
  s.inventory.add('food', 1);
  const ate = s.survival.eat();
  assertEqual(ate.ok, true, 'eating succeeds with food held');
  assertEqual(s.state.player.hunger, 65, 'eating restores 25 hunger');
  assertEqual(s.inventory.qty('food'), 0, 'eating consumes the food');
}

// Health drains when a meter is at zero, and regens when fed and watered.
{
  const s = freshSystems();
  s.state.player.hunger = 0;
  s.state.player.thirst = 0;
  s.state.player.health = 80;
  s.survival.tick(25);
  assertEqual(s.state.player.health, 67, 'health drains 13 points over 1 hour with hunger and thirst at zero');
  s.state.player.hunger = 80;
  s.state.player.thirst = 80;
  s.state.player.health = 80;
  s.survival.tick(25);
  assertEqual(s.state.player.health, 83, 'health regens 3 points over 1 hour when fed and watered');
}

// Sleep: a bed restores 80, rough sleep restores 30 with a 20 warmth
// penalty, and at sleep 0 stamina regen halves.
{
  const s = freshSystems();
  s.state.player.sleep = 20;
  s.state.player.warmth = 80;
  const rough = s.survival.sleep('rough');
  assertEqual(rough.ok, true, 'rough sleep succeeds');
  assertEqual(rough.restored, 30, 'rough sleep restores 30 sleep');
  assertEqual(s.state.player.sleep, 50, 'rough sleep raises sleep to 50');
  assertEqual(s.state.player.warmth, 60, 'rough sleep costs 20 warmth on waking');
  s.state.flags.hasBed = true;
  s.state.player.sleep = 20;
  const bed = s.survival.sleep('bed');
  assertEqual(bed.ok, true, 'bed sleep succeeds with a bed');
  assertEqual(bed.restored, 80, 'bed sleep restores 80 sleep');
  assertEqual(s.state.player.sleep, 100, 'bed sleep raises sleep to 100');
  assertEqual(s.state.flags.sleptInBed, true, 'bed sleep sets the slept in bed flag');
  const noBed = freshSystems().survival.sleep('bed');
  assertEqual(noBed.ok, false, 'bed sleep fails without a bed');
  assertEqual(noBed.reason, 'needs a bed', 'bed sleep failure names the missing bed');
  const tired = freshSystems();
  tired.state.player.sleep = 0;
  tired.state.player.stamina = 0;
  tired.survival.tick(10);
  assertEqual(tired.state.player.stamina, 40, 'stamina regen halves to 40 over 10 seconds at sleep 0');
  const rested = freshSystems();
  rested.state.player.stamina = 0;
  rested.survival.tick(10);
  assertEqual(rested.state.player.stamina, 80, 'stamina regens 80 over 10 seconds when rested');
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
  s.state.player.sleep = 60;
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
  assertEqual(s.state.skills.gathering.level, 3, 'loaded gathering level is 3 after 150 xp');
}

// A version 1 save with generic points loads and normalizes to the
// version 2 shape with no points field.
{
  const store = memoryStorage();
  const s = createSystems(defaultState(1337), null, store);
  const oldPayload = {
    version: 1, savedAt: 1, seed: 1337,
    state: {
      seed: 1337, timeOfDay: 8, day: 2, weather: 'clear',
      player: { pos: { x: 0, y: 0, z: 0 }, stamina: 100, hunger: 90, thirst: 90, warmth: 90, health: 100 },
      inv: { wood: 3 },
      skills: {
        gathering: { xp: 100, level: 2, points: 2, unlocked: ['keen-eye'] },
        crafting: { xp: 0, level: 1, points: 0, unlocked: [] },
        building: { xp: 0, level: 1, points: 0, unlocked: [] },
        hunting: { xp: 0, level: 1, points: 0, unlocked: [] },
      },
      quests: {}, buildings: [], flags: { hasFire: false, hasAxe: false },
    },
  };
  store.setItem('builder-game-save-v1', JSON.stringify(oldPayload));
  const loaded = s.load();
  assertEqual(loaded.ok, true, 'version 1 save loads');
  assert(!('points' in s.state.skills.gathering), 'loaded gathering tree has no points field');
  assert(!('unlocked' in s.state.skills.gathering), 'loaded gathering tree has no unlocked list');
  assertEqual(s.state.skills.gathering.level, 2, 'loaded gathering level stays 2');
  assertEqual(s.state.skills.butchering.level, 1, 'loaded state gains a butchering tree at level 1');
  assertEqual(s.state.player.sleep, 100, 'loaded state gains a sleep meter at 100');
}

// Inventory clamps to stack and weight limits. Stone weighs 0.5 in
// fix round 3, so 50 stone weighs 25 and fits the 60 cap; iron at
// 3.0 still clamps on weight.
{
  const s = freshSystems();
  const stones = s.inventory.add('stone', 40);
  assertEqual(stones.added, 40, '40 stone at 0.5 each fits the 60 carry weight limit');
  assertEqual(s.inventory.weight(), 20, '40 stone weighs 20');
  const heavy = s.inventory.add('iron', 40);
  assertEqual(heavy.added, 13, 'iron add clamps at the 60 carry weight limit');
  assertEqual(heavy.rejected, 27, 'iron add reports the rejected remainder');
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
  assertEqual(s.state.flags.hasAxe, false, 'honest stage 1 debug grant never sets hasAxe');
  assertEqual(s.state.inv.wood, 5, 'honest stage 1 debug grant gives axe materials');
  assertEqual(s.state.inv.stone, 3, 'honest stage 1 debug grant gives stone');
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
  assert(!('points' in s.state.skills.gathering), 'core tree gains no points field');
  assertEqual(s.state.skills.hunting.level, 1, 'core state gains a hunting tree at level 1');
  assertEqual(s.state.skills.butchering.level, 1, 'core state gains a butchering tree at level 1');
  const gained = s.skills.addXp('gathering', 100);
  assertEqual(gained.level, 2, 'xp on a normalized core tree levels up once');
  assertEqual(gained.gained, 1, 'xp on a normalized core tree gains one level');
}

// Spear recipe: 2 wood, 1 stone tip, 1 rope in, hasSpear flag and a
// 20-use spear tool out.
{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('stone', 1);
  s.inventory.add('rope', 1);
  const made = s.crafting.craft('wooden-spear');
  assertEqual(made.ok, true, 'spear recipe crafts with wood, stone tip, and rope');
  assertEqual(s.state.flags.hasSpear, true, 'spear craft sets hasSpear flag');
  assertEqual(s.tools.durability('wooden-spear'), 20, 'spear craft grants a spear with 20 durability');
  assertEqual(s.inventory.qty('wood'), 0, 'spear craft consumes the wood');
  assertEqual(s.inventory.qty('rope'), 0, 'spear craft consumes the rope');
}

// Tracking grants 5 hunting XP. A kill grants 25 hunting XP and
// butchering XP, and drops scale with the Butchering level.
{
  const s = freshSystems();
  const tracked = s.hunting.trackAnimal();
  assertEqual(tracked.ok, true, 'tracking an animal succeeds');
  assertEqual(s.state.flags.trackedAnimal, true, 'tracking sets the footprint flag');
  assertEqual(s.state.skills.hunting.xp, 5, 'tracking grants 5 hunting xp');
  const noWeapon = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(noWeapon.ok, false, 'hunting fails without a spear');
  assertEqual(noWeapon.reason, 'needs a wooden spear', 'hunt failure names the missing spear');
  s.inventory.add('wood', 2);
  s.inventory.add('stone', 1);
  s.inventory.add('rope', 1);
  s.crafting.craft('wooden-spear');
  const kill = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(kill.ok, true, 'spear hunt succeeds with a spear held');
  assertEqual(kill.drops.meat, 1, 'rabbit drops 1 meat at butchering level 1');
  assertEqual(kill.drops.hide, 1, 'rabbit drops 1 hide at butchering level 1');
  assertEqual(kill.drops.bone, 1, 'rabbit drops 1 bone at butchering level 1');
  assertEqual(s.inventory.qty('meat_raw'), 1, 'rabbit hunt adds 1 raw meat');
  assertEqual(s.inventory.qty('hide'), 1, 'rabbit hunt adds 1 hide');
  assertEqual(s.state.flags.animalsHunted, 1, 'rabbit hunt counts one animal hunted');
  assertEqual(s.state.skills.hunting.xp, 30, 'one track and one kill grant 30 hunting xp');
  assertEqual(s.state.skills.butchering.xp, 5, 'skinning the kill grants 5 butchering xp');
  assertEqual(s.tools.durability('wooden-spear'), 19, 'one hunt costs 1 spear durability');
  s.skills.addXp('butchering', 145);
  assertEqual(s.state.skills.butchering.level, 3, '150 butchering xp reaches level 3');
  const deer = s.hunting.huntAnimal('deer', 'spear');
  assertEqual(deer.ok, true, 'deer hunt succeeds at butchering level 3');
  assertEqual(deer.drops.meat, 3, 'butchering level 3 gives full deer meat yield');
  assertEqual(deer.drops.hide, 2, 'butchering level 3 gives full deer hide yield');
  assertEqual(deer.drops.bone, 2, 'butchering level 3 gives full deer bone yield');
}

// Hunting level 5 halves the stamina cost of a hunt, and a set trap
// holds passive prey at no stamina cost but never dangerous prey.
// Farm animals are not huntable, and a wolf is huntable only when one
// is present in the live herd.
{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('stone', 1);
  s.inventory.add('rope', 1);
  s.crafting.craft('wooden-spear');
  const cow = s.hunting.huntAnimal('cow', 'spear');
  assertEqual(cow.ok, false, 'hunting a cow fails, cows are farm animals');
  const sheep = s.hunting.huntAnimal('sheep', 'spear');
  assertEqual(sheep.ok, false, 'hunting a sheep fails, sheep are farm animals');
  s.hunting.setHerdChecker(() => 0);
  const wolf = s.hunting.huntAnimal('wolf', 'spear');
  assertEqual(wolf.ok, false, 'hunting a wolf fails while no wolf is in the valley');
  s.hunting.setHerdChecker((species) => (species === 'wolf' ? 1 : 0));
  const wolfHere = s.hunting.huntAnimal('wolf', 'spear');
  assertEqual(wolfHere.ok, true, 'hunting a wolf succeeds once a wolf is in the valley');
}

{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('stone', 1);
  s.inventory.add('rope', 1);
  s.crafting.craft('wooden-spear');
  s.state.player.stamina = 5;
  const tired = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(tired.ok, false, 'spear hunt fails with only 5 stamina');
  assertEqual(tired.reason, 'needs 10 stamina, has 5', 'stamina failure names the cost and the stamina held');
  s.skills.addXp('hunting', 500);
  assertEqual(s.state.skills.hunting.level, 5, '500 hunting xp reaches level 5');
  const quiet = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(quiet.ok, true, 'hunting level 5 halves the spear stamina cost to 5');
  assertEqual(s.state.player.stamina, 0, 'level 5 hunt spends the remaining 5 stamina');
}
{
  const s = freshSystems();
  s.inventory.add('wood', 2);
  s.inventory.add('stone', 1);
  s.inventory.add('rope', 1);
  s.crafting.craft('wooden-spear');
  s.state.player.stamina = 5;
  s.skills.addXp('hunting', 150);
  s.inventory.add('fibre', 1);
  const trap = s.hunting.setTrap();
  assertEqual(trap.ok, true, 'a trap sets at hunting level 3 with fibre');
  assertEqual(s.state.flags.trapsSet, 1, 'setting a trap counts one trap set');
  const trapped = s.hunting.huntAnimal('rabbit', 'spear');
  assertEqual(trapped.ok, true, 'trapped hunt of passive prey costs no stamina');
  assertEqual(s.state.player.stamina, 5, 'trapped hunt spends no stamina on passive prey');
  assertEqual(s.state.flags.trapsSet, 0, 'the trap is spent by the hunt');
  s.state.player.stamina = 9;
  const boar = s.hunting.huntAnimal('boar', 'spear');
  assertEqual(boar.ok, false, 'a trap never zeroes the cost on dangerous prey');
  assertEqual(boar.reason, 'needs 10 stamina, has 9', 'dangerous hunt failure names the full cost');
}

// Raw meat harms, cooked meat restores hunger. Cooking needs fire
// and Cooking level 1. Tanning needs Butchering level 3 and fire.
// Leather clothing needs Crafting level 3 and halves warmth drain.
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
  assertEqual(s.state.player.hunger, 55, 'raw meat restores 5 hunger');
  assertEqual(s.state.player.health, 70, 'raw meat costs 10 health');
  s.state.flags.hasFire = true;
  s.inventory.add('meat_raw', 1);
  const made = s.crafting.craft('cooked-meat');
  assertEqual(made.ok, true, 'cooked meat crafts at a campfire');
  assertEqual(s.inventory.qty('meat_cooked'), 1, 'cooking adds 1 cooked meat');
  assertEqual(s.state.flags.meatCooked, 1, 'cooking counts one cooked meal');
  assertEqual(s.state.skills.cooking.xp, 3, 'cooking meat grants 3 cooking xp');
  const cooked = s.survival.eatMeat('meat_cooked');
  assertEqual(cooked.ok, true, 'eating cooked meat succeeds');
  assertEqual(s.state.player.hunger, 90, 'cooked meat restores 35 hunger');
  assertEqual(s.state.player.health, 70, 'cooked meat costs no health');
}
{
  const s = freshSystems();
  s.state.flags.hasFire = true;
  s.inventory.add('hide', 1);
  const tooEarly = s.crafting.craft('leather');
  assertEqual(tooEarly.ok, false, 'tanning blocked below butchering level 3');
  assertEqual(tooEarly.reason, 'needs butchering level 3, has level 1', 'tanning block names the level needed');
  s.skills.addXp('butchering', 150);
  const tanned = s.crafting.craft('leather');
  assertEqual(tanned.ok, true, 'hide tans into leather at butchering level 3');
  assertEqual(s.inventory.qty('leather'), 1, 'tanning adds 1 leather');
  s.inventory.add('leather', 1);
  const tooEarlyClothing = s.crafting.craft('leather-clothing');
  assertEqual(tooEarlyClothing.ok, false, 'leather clothing blocked below crafting level 3');
  s.skills.addXp('crafting', 150);
  const clothed = s.crafting.craft('leather-clothing');
  assertEqual(clothed.ok, true, 'leather clothing crafts at crafting level 3');
  assertEqual(s.state.flags.hasLeatherClothing, true, 'leather clothing sets the warmth flag');
  s.state.flags.hasFire = false;
  s.state.player.warmth = 100;
  s.survival.tick(100);
  assertEqual(s.state.player.warmth, 96, 'leather clothing halves warmth drain over 4 game hours');
}
{
  const s = freshSystems();
  s.state.flags.hasBoneKnife = false;
  s.inventory.add('bone', 1);
  s.inventory.add('wood', 1);
  const tooEarly = s.crafting.craft('bone-knife');
  assertEqual(tooEarly.ok, false, 'bone knife blocked below butchering level 4');
  s.skills.addXp('butchering', 300);
  const knife = s.crafting.craft('bone-knife');
  assertEqual(knife.ok, true, 'bone knife crafts at butchering level 4');
  assertEqual(s.state.flags.hasBoneKnife, true, 'bone knife sets hasBoneKnife flag');
}

// Food spoilage: raw meat 2 days, cooked meat 4 days, berries 3 days,
// smoked meat 10 days.
{
  const s = freshSystems();
  s.inventory.add('meat_raw', 2);
  s.inventory.add('meat_cooked', 1);
  s.inventory.add('crop_berry', 1);
  s.inventory.add('meat_smoked', 1);
  assertEqual(s.spoilage.daysLeft('meat_raw'), 2, 'raw meat keeps 2 days when stored');
  assertEqual(s.spoilage.daysLeft('meat_smoked'), 10, 'smoked meat keeps 10 days when stored');
  s.state.day = 3;
  const spoiled = s.spoilage.checkSpoilage();
  assertEqual(JSON.stringify(spoiled), JSON.stringify(['meat_raw']), 'raw meat spoils on day 3');
  assertEqual(s.inventory.qty('meat_raw'), 0, 'spoiled raw meat leaves the inventory');
  assertEqual(s.inventory.qty('meat_cooked'), 1, 'cooked meat survives day 3');
  assertEqual(s.inventory.qty('crop_berry'), 1, 'berries survive day 3');
  s.state.day = 4;
  s.spoilage.checkSpoilage();
  assertEqual(s.inventory.qty('crop_berry'), 0, 'berries spoil on day 4');
  assertEqual(s.inventory.qty('meat_cooked'), 1, 'cooked meat survives day 4');
  s.state.day = 5;
  s.spoilage.checkSpoilage();
  assertEqual(s.inventory.qty('meat_cooked'), 0, 'cooked meat spoils on day 5');
  assertEqual(s.inventory.qty('meat_smoked'), 1, 'smoked meat survives day 5');
  s.state.day = 11;
  s.spoilage.checkSpoilage();
  assertEqual(s.inventory.qty('meat_smoked'), 0, 'smoked meat spoils on day 11');
}

// Water: raw river water restores 25 thirst with a 20 percent
// sickness chance. Boiled water restores 30 with no sickness risk.
{
  const s = freshSystems();
  s.state.player.thirst = 50;
  s.state.player.health = 80;
  s.inventory.add('water', 2);
  const sick = s.survival.drink('water', 0.1);
  assertEqual(sick.ok, true, 'drinking raw water succeeds');
  assertEqual(sick.sick, true, 'a roll under 0.2 makes raw water sickening');
  assertEqual(s.state.player.thirst, 75, 'raw water restores 25 thirst');
  assertEqual(s.state.player.health, 75, 'sick water costs 5 health');
  assertEqual(s.state.flags.sick, true, 'sick water sets the sick flag');
  const clean = s.survival.drink('water', 0.5);
  assertEqual(clean.sick, false, 'a roll above 0.2 keeps raw water safe');
  assertEqual(s.state.player.thirst, 100, 'raw water restores 25 thirst again');
  s.state.flags.hasFire = true;
  s.skills.addXp('survival', 50);
  s.inventory.add('water', 1);
  const boiled = s.crafting.craft('boiled-water');
  assertEqual(boiled.ok, true, 'boiled water crafts at survival level 2 with fire');
  assertEqual(s.inventory.qty('water_boiled'), 1, 'boiling adds 1 boiled water');
  s.state.player.thirst = 50;
  const drank = s.survival.drink('water_boiled');
  assertEqual(drank.ok, true, 'drinking boiled water succeeds');
  assertEqual(drank.sick, false, 'boiled water never sickens');
  assertEqual(s.state.player.thirst, 80, 'boiled water restores 30 thirst');
}

// Farming: till, plant, water, and harvest after growth days.
// Berries take 2 days. Compost speeds growth by 1 day.
{
  const s = freshSystems();
  const tilled = s.farming.tillPlot();
  assertEqual(tilled.ok, true, 'tilling a plot succeeds');
  assertEqual(s.state.skills.farming.xp, 3, 'tilling grants 3 farming xp');
  s.inventory.add('seed_berry', 1);
  const planted = s.farming.plantSeed(tilled.plot.id, 'seed_berry');
  assertEqual(planted.ok, true, 'planting berries succeeds');
  assertEqual(s.state.flags.cropsPlanted, 1, 'planting counts one crop planted');
  const early = s.farming.harvestPlot(tilled.plot.id);
  assertEqual(early.ok, false, 'harvest fails before the crop grows');
  assertEqual(early.reason, 'crop needs 2 more day(s)', 'early harvest names the days left');
  s.inventory.add('water', 1);
  const watered = s.farming.waterPlot(tilled.plot.id);
  assertEqual(watered.ok, true, 'watering a plot succeeds');
  s.state.day = 3;
  const harvested = s.farming.harvestPlot(tilled.plot.id);
  assertEqual(harvested.ok, true, 'berries harvest after 2 days');
  assertEqual(harvested.qty, 2, 'harvest yields 2 berries');
  assertEqual(s.state.skills.farming.xp, 15, 'till plant water harvest grant 15 farming xp');
  const tilled2 = s.farming.tillPlot();
  s.inventory.add('seed_berry', 1);
  s.farming.plantSeed(tilled2.plot.id, 'seed_berry');
  s.skills.addXp('farming', 150);
  s.inventory.add('leaf', 2);
  s.inventory.add('fibre', 2);
  const composted = s.crafting.craft('compost');
  assertEqual(composted.ok, true, 'compost crafts at farming level 3');
  const applied = s.farming.applyCompost(tilled2.plot.id);
  assertEqual(applied.ok, true, 'compost applies to a planted plot');
  s.state.day = 4;
  const fast = s.farming.harvestPlot(tilled2.plot.id);
  assertEqual(fast.ok, true, 'composted berries harvest 1 day early');
}

// Fishing: a cast needs a rod and costs 1 durability, a catch needs
// bait and grants 10 fishing XP.
{
  const s = freshSystems();
  const noRod = s.fishing.cast();
  assertEqual(noRod.ok, false, 'casting fails without a fishing rod');
  s.inventory.add('wood', 2);
  s.inventory.add('fibre', 2);
  s.crafting.craft('fishing-rod');
  assertEqual(s.tools.durability('fishing-rod'), 30, 'fishing rod grants 30 durability');
  const cast = s.fishing.cast();
  assertEqual(cast.ok, true, 'casting succeeds with a rod');
  assertEqual(s.state.skills.fishing.xp, 3, 'casting grants 3 fishing xp');
  assertEqual(s.tools.durability('fishing-rod'), 29, 'one cast costs 1 rod durability');
  const noBait = s.fishing.catchFish();
  assertEqual(noBait.ok, false, 'catching fails without bait');
  s.inventory.add('fibre', 1);
  s.crafting.craft('bait');
  assertEqual(s.inventory.qty('bait'), 2, 'bait crafts 2 per craft');
  const early = s.fishing.catchFish();
  assertEqual(early.ok, false, 'catching fails before the bite, 5 to 15 seconds after the cast');
  assertEqual(early.reason, 'no bite yet', 'early catch names the missing bite');
  s.state.flags.fishingCastAt = Date.now() - 20000;
  const caught = s.fishing.catchFish();
  assertEqual(caught.ok, true, 'catching succeeds with bait');
  assertEqual(caught.qty, 1, 'one catch adds 1 raw fish');
  assertEqual(s.state.flags.fishCaught, 1, 'catching counts one fish caught');
  assertEqual(s.state.skills.fishing.xp, 15, 'cast bait and catch grant 15 fishing xp');
}

// Cooking: stew needs Cooking 2, bread needs Cooking 2 and Farming 2,
// smoked meat needs Cooking 3 and keeps 10 days.
{
  const s = freshSystems();
  s.state.flags.hasFire = true;
  s.inventory.add('meat_cooked', 1);
  s.inventory.add('crop_berry', 1);
  s.inventory.add('water', 1);
  const earlyStew = s.crafting.craft('stew');
  assertEqual(earlyStew.ok, false, 'stew blocked below cooking level 2');
  s.skills.addXp('cooking', 50);
  const stew = s.crafting.craft('stew');
  assertEqual(stew.ok, true, 'stew crafts at cooking level 2');
  assertEqual(s.inventory.qty('stew'), 1, 'stew craft adds 1 stew');
  s.inventory.add('crop_wheat', 2);
  s.inventory.add('water', 1);
  const earlyBread = s.crafting.craft('bread');
  assertEqual(earlyBread.ok, false, 'bread blocked below farming level 2');
  s.skills.addXp('farming', 50);
  const bread = s.crafting.craft('bread');
  assertEqual(bread.ok, true, 'bread crafts at cooking 2 and farming 2');
  s.inventory.add('meat_raw', 1);
  s.inventory.add('wood', 1);
  const earlySmoke = s.crafting.craft('smoked-meat');
  assertEqual(earlySmoke.ok, false, 'smoked meat blocked below cooking level 3');
  s.skills.addXp('cooking', 100);
  const smoked = s.crafting.craft('smoked-meat');
  assertEqual(smoked.ok, true, 'smoked meat crafts at cooking level 3');
  assertEqual(s.spoilage.daysLeft('meat_smoked'), 10, 'smoked meat keeps 10 days');
}

// Hunting quest chain advances in order after fire discovery, now
// followed by the fishing, farming, and sleep quests. advance()
// re-evaluates every unfinished quest, so one call grants credit for
// all conditions already true.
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
  s.state.flags.fishCaught = 1;
  s.state.flags.cropsPlanted = 1;
  s.state.flags.sleptInBed = true;
  const first = s.quests.advance();
  assertEqual(first, 'first-wood', 'one advance call returns the first quest completed');
  const done = s.quests.list().filter((q) => q.done).length;
  assertEqual(done, 15, 'one advance call completes all 15 quests whose conditions are true');
  assertEqual(s.quests.isDone('craft-spear'), true, 'craft spear quest is done');
  assertEqual(s.quests.isDone('track-animal'), true, 'track animal quest is done');
  assertEqual(s.quests.isDone('hunt-first'), true, 'hunt first animal quest is done');
  assertEqual(s.quests.isDone('cook-meat'), true, 'cook meat quest is done');
  assertEqual(s.quests.isDone('craft-leather-clothing'), true, 'craft leather clothing quest is done');
  assertEqual(s.quests.isDone('hunt-dangerous'), true, 'hunt dangerous animal quest is done');
  assertEqual(s.quests.isDone('catch-fish'), true, 'catch fish quest is done');
  assertEqual(s.quests.isDone('plant-crop'), true, 'plant crop quest is done');
  assertEqual(s.quests.isDone('sleep-through-night'), true, 'sleep through night quest is done');
  assertEqual(s.quests.current(), 'build-lean-to', 'next quest after the survival chain is build a lean-to');
}

// Fix round 3: a craft that cannot fit the result consumes nothing,
// the axe quest completes with exactly the recipe amounts, and health
// 0 sets the dead flag with a cause.
{
  const s = freshSystems();
  s.inventory.add('stone', 55);
  s.inventory.add('fibre', 3);
  const rope = s.crafting.craft('rope');
  assertEqual(rope.ok, true, 'rope crafts with 55 stone in the pack');
  assertEqual(s.inventory.qty('rope'), 1, 'rope appears after the craft');
  assertEqual(s.inventory.qty('fibre'), 0, 'rope craft consumes the 3 fibre');
  const s2 = freshSystems();
  s2.state.inv = { stone: 1, wood: 2, fibre: 2 };
  const axe = s2.crafting.craft('stone-axe');
  assertEqual(axe.ok, true, 'axe crafts with exactly the recipe amounts');
  assertEqual(s2.state.flags.hasAxe, true, 'axe craft sets hasAxe');
  const advanced = s2.quests.advance();
  assertEqual(s2.quests.isDone('craft-axe'), true, 'axe quest completes with exactly the recipe amounts');
  const s3 = freshSystems();
  s3.state.player.health = 1;
  s3.state.player.hunger = 0;
  s3.state.player.thirst = 0;
  s3.state.player.warmth = 0;
  s3.survival.tick(3600);
  assertEqual(s3.state.flags.dead, true, 'health 0 sets the dead flag');
  assertEqual(s3.state.flags.deathCause, 'thirst', 'death cause names the meter at zero');
  const back = s3.survival.respawn();
  assertEqual(back.ok, true, 'respawn works after death');
  assertEqual(s3.state.flags.dead, false, 'respawn clears the dead flag');
  assertEqual(s3.state.player.health, 50, 'respawn restores 50 health');
  // A fifth of every stack, at least 1 from a small stack. The old
  // floor(qty * 0.2) took 0 from every stack of 4 or less.
  const s4 = freshSystems();
  s4.state.inv = { wood: 3, stone: 1, fibre: 10 };
  s4.state.flags.dead = true;
  s4.survival.respawn();
  assertEqual(s4.state.inv.wood, 2, 'respawn takes 1 from a stack of 3');
  assertEqual(s4.state.inv.stone, undefined, 'respawn takes the only stone');
  assertEqual(s4.state.inv.fibre, 8, 'respawn takes a fifth of a stack of 10');
}

console.log('---');
console.log('passed: ' + passed + ', failed: ' + failed);
if (failed > 0) process.exit(1);
