// Small daily goals and the height that counts as a long stoop. One goal per day, always optional.
export const HIGH = { eagle: 45, hawk: 40, owl: 32, harris: 38 };
export const BIG = { salmon: 'king salmon', vole: 'big vole', hare: 'big hare', krat: 'big kangaroo rat', sidewinder: 'big sidewinder' };
const LIST = {
  skim: (id) => [{ eagle: 'Skim the water for 10 seconds', hawk: 'Skim the grass for 10 seconds', owl: 'Skim the snow for 10 seconds', harris: 'Skim the sand for 10 seconds' }[id], 10],
  high: (id) => [`Catch from ${HIGH[id]} m up`, 1],
  unseen: () => ['Catch one that never saw you', 1],
  rise: () => ['Ride rising air up 40 m', 40],
  perfect: () => ['Make a perfect strike', 1],
  perch: () => ['Dive from a perch and catch', 1],
  big: (id, prey) => [`Catch the ${BIG[prey]}`, 1],
  row: () => ['Catch 3 in a row', 3],
  feed: () => ['Eat a catch on a perch', 1],
};
const ORDER = { eagle: ['skim', 'high', 'unseen', 'rise', 'big', 'perch', 'perfect', 'row', 'feed'], hawk: ['skim', 'unseen', 'rise', 'high', 'big', 'perfect', 'perch', 'row', 'feed'], owl: ['skim', 'perch', 'unseen', 'big', 'high', 'perfect', 'feed', 'row'], harris: ['skim', 'perch', 'unseen', 'rise', 'big', 'high', 'perfect', 'row', 'feed'] };
export function taskFor(id, prey, day) { const o = ORDER[id], key = o[(day - 1) % o.length], [text, of] = LIST[key](id, prey); return { key, text, of, n: 0, done: false }; }
