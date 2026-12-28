// Motion helper. animejs is preferred, the Web Animations API is the fallback.
// If animejs is absent the UI still animates. Nothing here throws on import.
// animejs v4 has no callable default export: the entry point exposes named
// exports such as animate and stagger, and v3 ease names changed. loadAnime
// therefore returns a small v3-shaped shim built on the v4 animate call,
// so the call sites below keep working unchanged.
const EASE_MAP = {
  'easeOutBack(1.4)': 'outBack',
  easeOutCubic: 'outCubic',
  easeOutQuad: 'outQuad',
};

let animePromise = null;

export function loadAnime() {
  if (animePromise) return animePromise;
  if (typeof window !== 'undefined' && window.anime) {
    animePromise = Promise.resolve(window.anime);
    return animePromise;
  }
  animePromise = import('animejs')
    .then((mod) => {
      if (typeof mod.default === 'function') return mod.default;
      if (typeof mod.animate !== 'function') return null;
      const shim = (params) => {
        if (!params || !params.targets) return null;
        const { targets, easing, ...rest } = params;
        try {
          return mod.animate(targets, { ...rest, ease: easing ? EASE_MAP[easing] || easing : undefined });
        } catch (_err) {
          return null;
        }
      };
      shim.stagger = mod.stagger;
      return shim;
    })
    .catch(() => null);
  return animePromise;
}

function fallbackAnimate(targets, keyframes, options) {
  if (!targets || typeof targets.animate !== 'function') return null;
  try {
    return targets.animate(keyframes, { duration: 260, easing: 'ease-out', fill: 'both', ...(options || {}) });
  } catch (_err) {
    return null;
  }
}

export async function animateIn(el, index = 0) {
  if (!el) return;
  const anime = await loadAnime();
  const delay = Math.min(index * 45, 270);
  if (anime) {
    anime({
      targets: el,
      opacity: [0, 1],
      translateY: [14, 0],
      scale: [0.97, 1],
      duration: 320,
      delay,
      easing: 'easeOutBack(1.4)',
    });
  } else {
    fallbackAnimate(el, [{ opacity: 0, transform: 'translateY(14px) scale(0.97)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { delay, duration: 320 });
  }
}

export async function animatePanel(el) {
  if (!el) return;
  const anime = await loadAnime();
  if (anime) {
    anime({ targets: el, opacity: [0, 1], translateX: [24, 0], duration: 300, easing: 'easeOutCubic' });
  } else {
    fallbackAnimate(el, [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 300 });
  }
}

export async function pulse(el, kind = 'good') {
  if (!el) return;
  const anime = await loadAnime();
  const color = kind === 'bad' ? '#ef4444' : kind === 'warn' ? '#f59e0b' : '#22c55e';
  if (anime) {
    anime({ targets: el, scale: [1, 1.06, 1], duration: 280, easing: 'easeOutQuad' });
    anime({ targets: el, boxShadow: [`0 0 0 0 ${color}66`, `0 0 0 8px ${color}00`], duration: 500, easing: 'easeOutQuad' });
  } else {
    fallbackAnimate(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 280 });
  }
}

export async function staggerChildren(container) {
  if (!container) return;
  const items = Array.from(container.querySelectorAll('[data-stagger]'));
  if (!items.length) return;
  const anime = await loadAnime();
  if (anime) {
    anime({ targets: items, opacity: [0, 1], translateY: [10, 0], duration: 260, delay: anime.stagger(40), easing: 'easeOutQuad' });
  } else {
    items.forEach((item, i) => fallbackAnimate(item, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }], { delay: i * 40, duration: 260 }));
  }
}

export async function flipPage(el, direction = 1) {
  if (!el) return;
  const anime = await loadAnime();
  if (anime) {
    anime({
      targets: el,
      rotateY: [direction * 18, 0],
      opacity: [0.4, 1],
      duration: 420,
      easing: 'easeOutCubic',
    });
  } else {
    fallbackAnimate(el, [{ opacity: 0.4, transform: `perspective(900px) rotateY(${direction * 18}deg)` }, { opacity: 1, transform: 'perspective(900px) rotateY(0deg)' }], { duration: 420 });
  }
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
