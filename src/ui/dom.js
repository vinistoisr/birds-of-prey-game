// Small DOM and SVG helpers shared by the UI modules.
const NS = 'http://www.w3.org/2000/svg';

function fill(el, attrs, kids) {
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c);
  return el;
}
export const h = (tag, attrs = {}, ...kids) => fill(document.createElement(tag), attrs, kids);
export const s = (tag, attrs = {}, ...kids) => fill(document.createElementNS(NS, tag), attrs, kids);

/** text with [Key] markers, keys wrapped in <kbd>. No HTML is interpreted. */
export function keyed(text) {
  const f = document.createDocumentFragment();
  String(text).split(/\[([^\]]+)\]/).forEach((part, i) => { if (part) f.append(i % 2 ? h('kbd', {}, part) : part); });
  return f;
}

// write-if-changed, for things touched every frame
export function txt(el, v) { if (el._t !== v) { el._t = v; el.textContent = v; } }
export function att(el, k, v) { const c = el._a || (el._a = {}); if (c[k] !== v) { c[k] = v; el.setAttribute(k, v); } }
export function sty(el, k, v) { const c = el._s || (el._s = {}); if (c[k] !== v) { c[k] = v; el.style.setProperty(k, v); } }
export function cls(el, k, on) { const c = el._c || (el._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; el.classList.toggle(k, on); } }
export function show(el, on) { const c = !on; if (el._h !== c) { el._h = c; if (c) el.setAttribute('hidden', ''); else el.removeAttribute('hidden'); } }

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** small engraved eye used as the title mark */
export function eyeMark(size = 34) {
  const fibres = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    fibres.push(s('line', { x1: 24 + Math.cos(a) * 5, y1: 16 + Math.sin(a) * 5, x2: 24 + Math.cos(a) * 9, y2: 16 + Math.sin(a) * 9 }));
  }
  return s('svg', { class: 'mark', viewBox: '0 0 48 32', width: size * 1.5, height: size, 'aria-hidden': 'true' },
    s('path', { d: 'M2 17 C12 3 33 1 46 13 C36 29 14 31 2 17 Z' }),
    s('path', { d: 'M6 9 C18 -1 36 0 46 8' }),
    s('circle', { cx: 24, cy: 16, r: 10.5 }), ...fibres,
    s('circle', { class: 'pupil', cx: 24, cy: 16, r: 4 }));
}
