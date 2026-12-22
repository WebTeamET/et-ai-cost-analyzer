'use client';

/* Small scroll animations: sections fade up as they come into view, items in a list one after another.
   Classes are added by JS only, so nothing is hidden if JS fails. Off with reduced motion. */
import { useEffect } from 'react';

// What fades in. Items in the same parent are staggered.
const TARGETS = [
  '.hero .h1', '.hero .sub', '.upload-bar', '.hero .options', '.hero .guide', '.small-caps', '.hero-links',
  '.feature-card', '.results > .card', '.results > .cta',
  '.actions li', '.cat', '.money-list li', '.limits li',
].join(',');

export default function RevealEffects() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        seen.unobserve(e.target);
      }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );

    const scan = () => {
      document.querySelectorAll<HTMLElement>(TARGETS).forEach((el) => {
        if (el.classList.contains('is-in')) return;
        if (!el.dataset.reveal) {
          el.dataset.reveal = '1';
          // stagger by position among siblings, capped so long lists don't drag
          const i = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
          el.style.setProperty('--reveal-delay', `${Math.min(i, 8) * 70}ms`);
          el.classList.add('reveal');
        }
        // observe every time: a re-run of this effect (React dev mode) starts a new observer
        seen.observe(el);
      });
    };

    scan();
    const mutations = new MutationObserver(scan);
    mutations.observe(document.body, { childList: true, subtree: true });
    return () => { mutations.disconnect(); seen.disconnect(); };
  }, []);

  return null;
}
