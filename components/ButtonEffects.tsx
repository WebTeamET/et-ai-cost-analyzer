'use client';

/* Encircle button effects (ported from encircle-ai.vercel.app script.js):
   - bubble: the hover fill starts and ends where the mouse enters / leaves
   - orbit: a gold comet runs round the border, drawn as an SVG that follows the button's shape
   React adds buttons after load (report view, tabs), so new .btn elements are picked up by a MutationObserver. */
import { useEffect } from 'react';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Rounded-rect path inset by 1px so the 2px stroke stays inside the button (it has overflow: hidden)
function pillPath(w: number, h: number, radius: number) {
  const x0 = 1, y0 = 1, x1 = w - 1, y1 = h - 1;
  const r = Math.max(0, Math.min(radius, (x1 - x0) / 2, (y1 - y0) / 2));
  return `M${x0 + r},${y0} H${x1 - r} A${r},${r} 0 0 1 ${x1},${y0 + r} V${y1 - r} ` +
    `A${r},${r} 0 0 1 ${x1 - r},${y1} H${x0 + r} A${r},${r} 0 0 1 ${x0},${y1 - r} ` +
    `V${y0 + r} A${r},${r} 0 0 1 ${x0 + r},${y0} Z`;
}

function makePath(cls: string) {
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('class', cls);
  p.setAttribute('pathLength', '100');
  return p;
}

// One comet = tail + body + bright head on the same path, offset in time
function makeComet(cls: string) {
  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('class', cls);
  for (const part of ['tail', 'body', 'head']) g.append(makePath(`btn-orbit__${part}`));
  return g;
}

function setBubbleOrigin(e: PointerEvent) {
  const btn = e.currentTarget as HTMLElement;
  const rect = btn.getBoundingClientRect();
  btn.style.setProperty('--x', `${e.clientX - rect.left}px`);
  btn.style.setProperty('--y', `${e.clientY - rect.top}px`);
}

export default function ButtonEffects() {
  useEffect(() => {
    const paint = (btn: HTMLElement) => {
      const svg = btn.querySelector(':scope > .btn-orbit');
      const w = btn.offsetWidth, h = btn.offsetHeight;
      if (!svg || !w || !h) return;
      const d = pillPath(w, h, parseFloat(getComputedStyle(btn).borderTopLeftRadius) || 0);
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.querySelectorAll('path').forEach((p) => p.setAttribute('d', d));
    };
    const resize = new ResizeObserver((entries) => entries.forEach((en) => paint(en.target as HTMLElement)));

    const enhance = (btn: HTMLElement) => {
      // already enhanced: just watch its size (a re-run of this effect starts a new observer)
      if (btn.dataset.fx) return resize.observe(btn, { box: 'border-box' });
      btn.dataset.fx = '1';
      btn.addEventListener('pointerenter', setBubbleOrigin);
      btn.addEventListener('pointerleave', setBubbleOrigin);
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'btn-orbit');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.append(makePath('btn-orbit__track'), makeComet('btn-orbit__comet'), makeComet('btn-orbit__comet btn-orbit__comet--twin'));
      btn.append(svg);
      btn.classList.add('has-orbit');
      paint(btn); // draw now; the observer redraws when the size changes
      resize.observe(btn, { box: 'border-box' });
    };

    const scan = () => document.querySelectorAll<HTMLElement>('.btn').forEach(enhance);
    scan();
    const mutations = new MutationObserver(scan);
    mutations.observe(document.body, { childList: true, subtree: true });
    return () => { mutations.disconnect(); resize.disconnect(); };
  }, []);

  return null;
}
