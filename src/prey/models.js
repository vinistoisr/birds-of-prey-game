// Prey models: createPrey(kind, q) -> { group, kind, length, update(dt, s), lod(distance), dispose }
import { createVole } from './vole.js';
import { createHare } from './hare.js';
import { createSalmon } from './salmon.js';
import { createKrat } from './krat.js';
import { createSidewinder } from './sidewinder.js';

const MAKE = { salmon: createSalmon, vole: createVole, hare: createHare, krat: createKrat, sidewinder: createSidewinder };

export function createPrey(kind, q = {}) {
  const quality = { tier: 'high', density: 0.75, tex: 2048, msaa: 4, ...q };
  const prey = (MAKE[kind] || createVole)(quality);
  prey.group.name = kind; prey.group.userData.glow = 1;
  return prey;
}
