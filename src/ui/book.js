// The Codex. The skill tree presented as an in-game book, not a flat panel.
// The flat skill data model underneath stays in data.js and in the systems
// skill tables. This file is only the presentation: chapters, pages, XP
// progress, a recipes section, and a bestiary.
// Safe-open: the world pauses while the book is open (main.js skips the
// clock and the survival tick when the book is the current screen), and
// the header says so. The Pause button still opens the pause panel.
import { BESTIARY, RECIPES, SKILL_TREES, TREE_CATALOG, XP_THRESHOLDS, formatCost, hasTreeLevel, seasonLabel, treeLevel, treeXp, xpToNextLevel } from './data.js';
import { animateIn, flipPage, pulse } from './motion.js';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function button(label, onClick, cls = 'bg-btn') {
  const btn = el('button', cls, label);
  btn.type = 'button';
  btn.addEventListener('click', onClick);
  return btn;
}

const CHAPTERS = [
  { id: 'cover', name: 'Cover', icon: '📖' },
  ...TREE_CATALOG.map((t) => ({ id: t.id, name: t.name, icon: t.icon })),
  { id: 'recipes', name: 'Recipes', icon: '📜' },
  { id: 'bestiary', name: 'Bestiary', icon: '🐾' },
];

function treeState(state, tree) {
  return (state && state.skills && state.skills[tree]) || { xp: 0, level: 0, points: 0, unlocked: [] };
}

function nextXpThreshold(state, tree, skillsApi) {
  const level = treeState(state, tree).level || 0;
  if (skillsApi && typeof skillsApi.xpForLevel === 'function') return skillsApi.xpForLevel(level + 1);
  // PLAN thresholds are cumulative XP. Level 1 needs 0, level 2 needs 50.
  // XP_THRESHOLDS is indexed by level minus 1, so the next level is at
  // index level.
  const next = XP_THRESHOLDS[level];
  return next === undefined ? null : next;
}

export function createBook(root, state, systems, callbacks) {
  const overlay = el('div', 'bg-book-overlay');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Codex');
  const book = el('div', 'bg-book');
  const head = el('div', 'bg-book-head');
  head.append(el('h2', 'bg-book-title', 'The Codex'));
  head.append(el('p', 'bg-book-safe', 'The world waits while you read.'));
  const pauseBtn = button('⏸ Pause game', () => { callbacks.openPause(); }, 'bg-btn bg-close');
  const closeBtn = button('✕ Close', () => close(), 'bg-btn bg-close');
  closeBtn.setAttribute('aria-label', 'Close the codex');
  head.append(pauseBtn, closeBtn);
  book.append(head);
  const celebration = el('div', 'bg-celebration');
  celebration.setAttribute('aria-live', 'polite');
  book.append(celebration);
  let celebrationTimer = null;
  function showLevelUp(treeName, level, unlocks) {
    celebration.textContent = `🎉 ${treeName} reached level ${level}!${unlocks ? ` Unlocked: ${unlocks}` : ''}`;
    celebration.classList.add('is-visible');
    if (celebrationTimer) clearTimeout(celebrationTimer);
    celebrationTimer = setTimeout(() => celebration.classList.remove('is-visible'), 5000);
    if (openState) render();
  }

  const tabs = el('div', 'bg-book-tabs');
  CHAPTERS.forEach((chapter) => {
    tabs.append(button(`${chapter.icon} ${chapter.name}`, () => open(chapter.id), 'bg-btn bg-chip'));
  });
  book.append(tabs);

  const spread = el('div', 'bg-book-spread');
  const leftPage = el('div', 'bg-book-page bg-book-left');
  const rightPage = el('div', 'bg-book-page bg-book-right');
  spread.append(leftPage, rightPage);
  book.append(spread);

  const nav = el('div', 'bg-book-nav');
  const prevBtn = button('← Previous page', () => step(-1), 'bg-btn');
  const pageLabel = el('span', 'bg-book-page-label', 'Cover');
  const nextBtn = button('Next page →', () => step(1), 'bg-btn');
  nav.append(prevBtn, pageLabel, nextBtn);
  book.append(nav);
  overlay.append(book);
  root.append(overlay);

  let current = 'cover';
  let openState = false;

  function chapterIndex(id) {
    return CHAPTERS.findIndex((c) => c.id === id);
  }

  function step(direction) {
    const next = CHAPTERS[(chapterIndex(current) + direction + CHAPTERS.length) % CHAPTERS.length];
    open(next.id, direction);
  }

  function markTabs() {
    Array.from(tabs.children).forEach((tab, i) => tab.classList.toggle('is-active', CHAPTERS[i].id === current));
    pageLabel.textContent = CHAPTERS[chapterIndex(current)].name;
  }

  // A node is learned when the tree reaches its levelRequired. There are
  // no generic skill points and no Learn button in the rewrite.
  function nodeCard(node, treeId) {
    const level = treeLevel(state, treeId);
    const isLearned = level >= Number(node.levelRequired || 1);
    const card = el('div', 'bg-card bg-skill');
    if (isLearned) card.classList.add('is-unlocked');
    card.append(el('div', 'bg-card-name', `${node.name}  ·  Level ${node.levelRequired}`));
    card.append(el('div', 'bg-card-sub', node.desc || ''));
    if (node.effect) card.append(el('div', 'bg-card-sub', `Unlocks: ${node.effect}`));
    if (node.merits && node.merits.length) {
      const merits = el('ul', 'bg-merits');
      node.merits.forEach((m) => merits.append(el('li', '', m)));
      card.append(el('div', 'bg-card-sub', 'Merits:'), merits);
    }
    if (node.demerits && node.demerits.length) {
      const demerits = el('ul', 'bg-demerits');
      node.demerits.forEach((m) => demerits.append(el('li', '', m)));
      card.append(el('div', 'bg-card-sub', 'Demerits:'), demerits);
    }
    if (isLearned) {
      card.append(el('div', 'bg-unlocked', 'Learned'));
    } else {
      card.append(el('div', 'bg-locked', `Locked: reach ${treeId} level ${node.levelRequired}`));
    }
    return card;
  }

  function renderTreePage(treeId, animate = true) {
    const tree = SKILL_TREES[treeId];
    const catalog = TREE_CATALOG.find((t) => t.id === treeId);
    const t = (state && state.skills && state.skills[treeId]) || { xp: 0, level: 1 };
    const xp = treeXp(state, treeId);
    const level = treeLevel(state, treeId);
    const toNext = xpToNextLevel(xp, level);
    leftPage.replaceChildren();
    leftPage.append(el('h3', 'bg-tree-title', `${tree ? tree.icon : ''} ${tree ? tree.name : treeId}`));
    if (catalog) leftPage.append(el('p', 'bg-card-sub', catalog.desc));
    leftPage.append(el('p', 'bg-card-sub', `Level ${level}.`));
    if (toNext === null) {
      leftPage.append(el('p', 'bg-card-sub', `${xp} XP. Max level reached.`));
    } else {
      leftPage.append(el('p', 'bg-card-sub', `${xp} XP. ${toNext} XP to level ${level + 1}.`));
    }
    const track = el('div', 'bg-bar-track');
    const fill = el('div', 'bg-bar-fill');
    const floor = XP_THRESHOLDS[level - 1] || 0;
    const ceiling = XP_THRESHOLDS[level] || floor + 1;
    const pct = toNext === null ? 100 : Math.min(100, Math.round(((xp - floor) / (ceiling - floor)) * 100));
    fill.style.width = `${pct}%`;
    track.append(fill);
    leftPage.append(track);
    if (catalog && catalog.xpInfo) leftPage.append(el('p', 'bg-card-sub', `XP by doing: ${catalog.xpInfo}`));
    const nodes = tree ? tree.nodes : [];
    const learned = nodes.filter((n) => level >= Number(n.levelRequired || 1));
    const nextNodes = nodes.filter((n) => Number(n.levelRequired || 1) === level + 1);
    leftPage.append(el('p', 'bg-card-sub', `Skills learned: ${learned.length} of ${nodes.length}.`));
    if (nextNodes.length) {
      leftPage.append(el('div', 'bg-card-sub', 'What the next level unlocks:'));
      const nextList = el('ul', 'bg-merits');
      nextNodes.forEach((n) => nextList.append(el('li', '', `${n.name}: ${n.effect || n.desc || ''}`)));
      leftPage.append(nextList);
    } else if (level >= 10) {
      leftPage.append(el('p', 'bg-card-sub', 'Max level reached. Nothing further to unlock.'));
    } else {
      leftPage.append(el('p', 'bg-card-sub', 'The next level unlocks nothing new in this tree.'));
    }
    rightPage.replaceChildren();
    if (!nodes.length) {
      rightPage.append(el('p', 'bg-card-sub', catalog ? catalog.desc : ''));
      rightPage.append(el('p', 'bg-card-sub', 'XP is earned by doing. This tree levels up on its own as you practise it.'));
      rightPage.append(el('p', 'bg-locked', 'No skills designed for this chapter yet.'));
      return;
    }
    nodes.forEach((node, i) => {
      const card = nodeCard(node, treeId);
      card.dataset.stagger = '';
      rightPage.append(card);
      if (animate) animateIn(card, i);
    });
  }


  function recipeDiscovered(recipe) {
    const gates = [];
    if (recipe.needsSkill) gates.push(recipe.needsSkill);
    if (recipe.needsSkills) gates.push(...recipe.needsSkills);
    return gates.every((g) => {
      if (g.node) return hasSkillLegacy(state, g.tree, g.node);
      return hasTreeLevel(state, g.tree, g.level);
    });
  }

  function hasSkillLegacy(stateArg, tree, node) {
    const t = stateArg && stateArg.skills && stateArg.skills[tree];
    return Boolean(t && (t.unlocked || []).includes(node));
  }

  function recipeLockText(recipe) {
    const gates = [];
    if (recipe.needsSkill) gates.push(recipe.needsSkill);
    if (recipe.needsSkills) gates.push(...recipe.needsSkills);
    if (!gates.length) return 'Undiscovered';
    return 'needs ' + gates.map((g) => (g.node ? `${g.tree}:${g.node}` : `${g.tree} level ${g.level}`)).join(' and ');
  }

  function renderRecipesPage(animate = true) {
    leftPage.replaceChildren();
    leftPage.append(el('h3', 'bg-tree-title', '📜 Recipes'));
    leftPage.append(el('p', 'bg-card-sub', 'Every recipe you have discovered. A recipe is discovered when its skill is learned, or when it needs no skill. Undiscovered recipes name the skill that unlocks them.'));
    const crafting = systems && systems.crafting;
    const recipes = (crafting && typeof crafting.list === 'function') ? crafting.list() : RECIPES;
    const discovered = recipes.filter((r) => recipeDiscovered(r));
    leftPage.append(el('p', 'bg-card-sub', `${discovered.length} of ${recipes.length} recipes discovered.`));
    rightPage.replaceChildren();
    recipes.forEach((recipe, i) => {
      const isDiscovered = recipeDiscovered(recipe);
      const card = el('div', 'bg-card');
      card.dataset.stagger = '';
      if (!isDiscovered) card.classList.add('is-locked');
      card.append(el('div', 'bg-card-name', recipe.name));
      if (isDiscovered) {
        card.append(el('div', 'bg-card-sub', `Needs: ${formatCost(recipe.needs)}`));
        if (recipe.unlocks) card.append(el('div', 'bg-card-sub', `Unlocks: ${recipe.unlocks}`));
        card.append(el('div', 'bg-card-sub', `Time: ${recipe.timeSec || 0}s`));
      } else {
        card.append(el('div', 'bg-locked', `Undiscovered: ${recipeLockText(recipe)}`));
      }
      rightPage.append(card);
      if (animate) animateIn(card, i);
    });
  }

  function renderBestiaryPage(animate = true) {
    leftPage.replaceChildren();
    leftPage.append(el('h3', 'bg-tree-title', '🐾 Bestiary'));
    leftPage.append(el('p', 'bg-card-sub', 'Animals you have hunted. Drops stay hidden until your first hunt of that species.'));
    const hunted = (state && state.hunted) || {};
    const huntable = BESTIARY.filter((a) => a.huntable !== false);
    const huntedCount = huntable.filter((a) => Number(hunted[a.id] || 0) > 0).length;
    leftPage.append(el('p', 'bg-card-sub', `${huntedCount} of ${huntable.length} huntable species hunted. Farm animals are not hunted.`));
    leftPage.append(el('p', 'bg-card-sub', 'Raw meat harms when eaten. Cook meat at the fire. Hide becomes leather. Bones become better tools.'));
    rightPage.replaceChildren();
    BESTIARY.forEach((animal, i) => {
      const count = Number(hunted[animal.id] || 0);
      const card = el('div', 'bg-card');
      card.dataset.stagger = '';
      card.append(el('div', 'bg-card-name', `${animal.icon} ${animal.name}  ·  ${animal.temperament}`));
      card.append(el('div', 'bg-card-sub', animal.behaviour));
      if (animal.huntable === false) card.append(el('div', 'bg-locked', 'Farm animal. Not hunted.'));
      else if (!animal.inValley) card.append(el('div', 'bg-locked', 'Not in the valley yet.'));
      else if (count > 0) {
        card.append(el('div', 'bg-card-sub', `Hunted: ${count}`));
        card.append(el('div', 'bg-card-sub', `Drops: meat ${animal.drops.meat}, hide ${animal.drops.hide}, bone ${animal.drops.bone}`));
      } else {
        card.append(el('div', 'bg-card-sub', 'Not yet hunted. Drops hidden until your first hunt.'));
      }
      rightPage.append(card);
      if (animate) animateIn(card, i);
    });
  }

  function renderCover() {
    leftPage.replaceChildren();
    leftPage.append(el('h3', 'bg-tree-title', '📖 The Codex'));
    leftPage.append(el('p', 'bg-card-sub', 'Your journal. Skills, recipes, and the animals of the valley, kept in one book.'));
    leftPage.append(el('p', 'bg-card-sub', `Day ${state && state.day ? state.day : 1}, ${seasonLabel(state ? state.day : 1, state ? state.season : undefined)}.`));
    leftPage.append(el('h3', 'bg-tree-title', 'How to survive'));
    leftPage.append(el('p', 'bg-card-sub', 'WASD moves, drag looks, E or click gathers. Punch trees for wood, gather fibre from bushes, pick loose stones.'));
    leftPage.append(el('p', 'bg-card-sub', 'Craft a stone axe, chop wood, rub fire, then build shelter piece by piece. Eat cooked meat, never raw.'));
    leftPage.append(el('p', 'bg-card-sub', 'Every skill levels by doing. The book shows what each level unlocks and what the next level brings.'));
    leftPage.append(el('p', 'bg-card-sub', 'Keys: I inventory, C crafting, B build, M map, Q quests, J codex, Esc pause.'));
    rightPage.replaceChildren();
    rightPage.append(el('h3', 'bg-tree-title', 'Contents'));
    // Three columns, so all 13 chapter buttons fit without scrolling
    // the contents list off the bottom of the page.
    const contents = el('div', 'bg-book-contents');
    CHAPTERS.slice(1).forEach((chapter) => {
      contents.append(button(`${chapter.icon} ${chapter.name}`, () => open(chapter.id), 'bg-btn bg-wide'));
    });
    rightPage.append(contents);
  }

  function render(animate = true) {
    markTabs();
    if (current === 'cover') renderCover();
    else if (current === 'recipes') renderRecipesPage(animate);
    else if (current === 'bestiary') renderBestiaryPage(animate);
    else renderTreePage(current, animate);
  }

  function open(chapter = 'cover', direction = 1) {
    if (CHAPTERS.some((c) => c.id === chapter)) current = chapter;
    openState = true;
    overlay.classList.add('is-open');
    document.body.classList.add('bg-book-open');
    render(true);
    flipPage(spread, direction);
  }

  function close() {
    openState = false;
    overlay.classList.remove('is-open');
    document.body.classList.remove('bg-book-open');
  }

  // Refresh runs every frame while the book is open, so it must not
  // restart the card fade-in. Rebuilding the cards each frame reset the
  // opacity animation, which left learned cards stuck near-transparent
  // and unreadable. Refresh re-renders without animating.
  function refresh() {
    if (openState) render(false);
  }

  function onKeyDown(event) {
    if (!openState || !event) return;
    if (event.code === 'ArrowRight') { event.preventDefault(); step(1); }
    if (event.code === 'ArrowLeft') { event.preventDefault(); step(-1); }
  }
  document.addEventListener('keydown', onKeyDown);

  return { element: overlay, open, close, refresh, showLevelUp, get isOpen() { return openState; }, get chapter() { return current; } };
}
