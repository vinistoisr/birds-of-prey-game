// Skill definitions and the stat block derived from a save. The UI renders BRANCHES; the game reads stats().
export const BRANCHES = [
  { id: 'vision', name: 'Vision', nodes: [
    { id: 'v1', name: 'Keen eye', cost: 1, desc: 'See prey 25% farther away.' },
    { id: 'v2', name: 'Deep focus', cost: 2, desc: 'Focus zooms closer and drains less stamina.' },
    { id: 'v3', name: 'Through cover', cost: 3, desc: 'Hidden prey keep a faint glow.' },
    { id: 'v4', name: 'Second sight', cost: 4, desc: 'See prey 40% farther. Motion trails last longer.' } ] },
  { id: 'speed', name: 'Speed', nodes: [
    { id: 's1', name: 'Strong wingbeat', cost: 1, desc: 'Flapping gives 25% more thrust.' },
    { id: 's2', name: 'Tight tuck', cost: 2, desc: 'Dive 20% faster.' },
    { id: 's3', name: 'Long glide', cost: 3, desc: 'Lose less height while gliding.' },
    { id: 's4', name: 'Terminal stoop', cost: 4, desc: 'Dive 30% faster again. Prey get less warning.' } ] },
  { id: 'stealth', name: 'Stealth', nodes: [
    { id: 'h1', name: 'Soft edges', cost: 1, desc: 'Prey notice you 20% later.' },
    { id: 'h2', name: 'Out of the sun', cost: 2, desc: 'Diving with the light behind you halves detection.' },
    { id: 'h3', name: 'Quiet feathers', cost: 3, desc: 'Prey notice you 30% later.' },
    { id: 'h4', name: 'Unseen', cost: 4, desc: 'Prey make one less dodge during a strike.' } ] },
  { id: 'agility', name: 'Agility', nodes: [
    { id: 'a1', name: 'Quick bank', cost: 1, desc: 'Turn 25% tighter.' },
    { id: 'a2', name: 'Fine steering', cost: 2, desc: 'Correct your line faster in slow motion.' },
    { id: 'a3', name: 'Long talons', cost: 3, desc: 'Strike reach grows by 30%.' },
    { id: 'a4', name: 'Slow heartbeat', cost: 4, desc: 'Slow motion lasts 40% longer.' } ] },
  { id: 'endurance', name: 'Endurance', nodes: [
    { id: 'e1', name: 'Deep lungs', cost: 1, desc: 'Stamina recovers 30% faster.' },
    { id: 'e2', name: 'Full crop', cost: 2, desc: 'Carry 25% more energy.' },
    { id: 'e3', name: 'Slow burn', cost: 3, desc: 'Hunger drains 25% slower.' },
    { id: 'e4', name: 'Apex', cost: 4, desc: 'A perfect strike refills your stamina.' } ] },
];
export const SPECIES = {
  eagle: { name: 'Bald eagle', latin: 'Haliaeetus leucocephalus', prey: 'salmon', place: 'River, first light',
    cruise: 10, dive: 40, turn: 1.0, range: 210, detect: 1, zoom: 13, radius: 0.85, preyCount: 14 },
  hawk: { name: 'Red-tailed hawk', latin: 'Buteo jamaicensis', prey: 'vole', place: 'Tall grass, late sun',
    cruise: 9, dive: 36, turn: 1.25, range: 150, detect: 1.05, zoom: 9, radius: 0.62, preyCount: 16 },
  owl: { name: 'Great horned owl', latin: 'Bubo virginianus', prey: 'hare', place: 'Snow forest, midnight',
    cruise: 8, dive: 30, turn: 1.4, range: 120, detect: 0.6, zoom: 16, radius: 0.75, preyCount: 14 },
  harris: { name: 'Harris\'s hawk', latin: 'Parabuteo unicinctus', prey: ['krat', 'sidewinder', 'krat'], place: 'Cactus desert, storm coming',
    cruise: 9, dive: 34, turn: 1.4, range: 150, detect: 1, zoom: 10, radius: 0.65, preyCount: 14 },
};
export function stats(id, owned) {
  const s = SPECIES[id], h = (k) => owned.includes(k), m = (k, v) => (h(k) ? v : 1);
  return {
    range: s.range * m('v1', 1.25) * m('v4', 1.4), zoom: s.zoom * m('v2', 0.72), focusDrain: m('v2', 0.55), cover: h('v3'), trail: m('v4', 1.6),
    cruise: s.cruise, flap: m('s1', 1.25), dive: s.dive * m('s2', 1.2) * m('s4', 1.3), sink: m('s3', 0.6), warn: m('s4', 0.7),
    detect: s.detect * m('h1', 0.8) * m('h3', 0.7), sun: h('h2'), fewerJinks: h('h4') ? 1 : 0,
    turn: s.turn * m('a1', 1.25), steer: m('a2', 1.45), radius: s.radius * m('a3', 1.3), slow: m('a4', 1.4),
    staminaRegen: m('e1', 1.3), energyMax: 100 * m('e2', 1.25), drain: m('e3', 0.75), apex: h('e4'),
  };
}
const KEY = 'bop.save.v1';
export function loadSave() {
  const blank = () => ({ points: 0, owned: [], catches: 0, best: 0, bestDay: 0, perfects: 0, seenHints: false });
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* corrupted save, start clean */ }
  for (const k of Object.keys(SPECIES)) s[k] = { ...blank(), ...s[k] };
  return s;
}
export function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }
/** can this node be bought: previous node in the branch owned, and enough points */
export function canBuy(save, nodeId) {
  for (const b of BRANCHES) {
    const i = b.nodes.findIndex((n) => n.id === nodeId);
    if (i < 0) continue;
    if (save.owned.includes(nodeId)) return 'owned';
    if (i > 0 && !save.owned.includes(b.nodes[i - 1].id)) return 'locked';
    return save.points >= b.nodes[i].cost ? 'ok' : 'poor';
  }
  return 'locked';
}
export function buy(save, nodeId) {
  if (canBuy(save, nodeId) !== 'ok') return false;
  const n = BRANCHES.flatMap((b) => b.nodes).find((x) => x.id === nodeId);
  save.points -= n.cost; save.owned.push(nodeId); return true;
}
