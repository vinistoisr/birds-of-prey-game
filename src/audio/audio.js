// Web Audio engine for Birds of Prey. Nothing is created before init().
// World sounds are recordings, listed in public/audio/CREDITS.md. The only synthesis is the short
// interface note, the low body thump, the heartbeat and the reverb. A missing file is silent.
import { mulberry, clamp } from '../lib/noise.js';

const BASE = import.meta.env.BASE_URL;
const FILES = ['eagle1', 'eagle2', 'hawk1', 'hawk2', 'owl1', 'owl2', 'wolf', 'wing1', 'wing2', 'flap1', 'flap2',
  'squeak1', 'squeak2', 'splash1', 'splash2', 'grass1', 'grass2', 'rustle', 'snow1', 'snow2', 'step',
  'harris1', 'harris2', 'rattle', 'sand1', 'sand2', 'thunder', 'wind', 'amb-river', 'amb-meadow', 'amb-winter', 'amb-desert'];
const LOOPED = /^(wind|amb-)/;

const BIRDS = {
  eagle: { amb: 'amb-river', ambGain: 0.5, verb: 'valley', wind: 1, wings: ['wing1', 'wing2'], flapRate: 0.9, flapGain: 0.5, far: ['eagle'] },
  hawk: { amb: 'amb-meadow', ambGain: 0.8, verb: 'valley', wind: 0.9, wings: ['flap1', 'flap2'], flapRate: 0.8, flapGain: 0.2, far: ['hawk'], foot: 'rustle' },
  owl: { amb: 'amb-winter', ambGain: 0.26, verb: 'forest', wind: 0.5, wings: ['wing1', 'wing2'], flapRate: 0.75, flapGain: 0.05, far: ['owl', 'owl', 'wolf'], foot: 'step' },
  harris: { amb: 'amb-desert', ambGain: 0.55, verb: 'valley', wind: 0.95, wings: ['flap1', 'flap2'], flapRate: 0.78, flapGain: 0.2, far: ['thunder', 'harris', 'thunder'], foot: 'rustle' },
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createAudio(opts = {}) {
  const rnd = mulberry(0x51a7);
  const rr = (a, b) => a + (b - a) * rnd();
  const pick = (a) => a[(rnd() * a.length) | 0];
  const offline = !!opts.context;

  let ctx = null, ready = Promise.resolve();
  let bird = null, muted = false, userSuspended = false, initAt = 0;
  const buf = opts.buffers || {}; // decoded recordings, shareable between contexts
  const flight = { speed: 0, dive: 0, focus: 0, slow: 0, perched: false };
  const applied = { v: -1, dive: -1, focus: -1, slow: -1, perched: null };
  const quarry = { dist: 1e9, pan: 0, move: 0 };
  let heart = 0, nextBeat = 0, nextFar = 0, nextStep = 0, stepsLeft = 3, bedToken = 0;
  let ambNode = null, windSrc = null, openHz = 19000;
  let master, slowLP, sfx, ambBus, direct, verbs, windA, windAF, windB, windBF;

  const G = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; };
  const F = (type, freq, q, dest) => {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (dest) f.connect(dest); return f;
  };
  const to = (param, v, tc = 0.08) => param.setTargetAtTime(v, ctx.currentTime, tc);
  const spec = () => BIRDS[bird] || BIRDS.eagle;

  // ---------- buffers ----------
  // Plain diffuse tail, dull rather than bright, with no separate echoes.
  function makeIR(sec, decay, damp) {
    const sr = ctx.sampleRate, n = (sr * sec) | 0, b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        lp += (rnd() * 2 - 1 - lp) * Math.max(0.03, damp * (1 - t / sec));
        d[i] = lp * Math.exp(-t * decay) * Math.min(1, t * 40);
      }
    }
    return b;
  }

  // Seamless loop from any recording: its end is crossfaded into its start, so the loop is always
  // cut to the decoded length and never depends on encoder padding.
  function loopify(b, fade = 1.5) {
    const sr = b.sampleRate, skip = (sr * 0.06) | 0, x = (sr * fade) | 0, n = b.length - skip * 2 - x;
    if (n < x) return b;
    const out = ctx.createBuffer(b.numberOfChannels, n, sr);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const s = b.getChannelData(c), d = out.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = s[skip + i];
      for (let i = 0; i < x; i++) {
        const k = (i / x) * Math.PI / 2;
        d[i] = s[skip + i] * Math.sin(k) + s[skip + n + i] * Math.cos(k);
      }
    }
    return out;
  }

  async function load(name) {
    if (buf[name]) return;
    try {
      const res = await fetch(`${BASE}audio/${name}.mp3`);
      if (!res.ok) return;
      const data = await res.arrayBuffer();
      const b = await new Promise((ok, no) => ctx.decodeAudioData(data, ok, no));
      buf[name] = LOOPED.test(name) ? loopify(b) : b;
    } catch { /* missing or unreadable: stays silent */ }
  }

  // ---------- voices ----------
  // Returns the input node of a positioned voice.
  function voice(o, dest = sfx, send = 0.12) {
    const dist = o.dist || 0;
    const g = G(o.gain / (1 + dist / 40));
    let tail = g;
    if (dist > 0) { const f = F('lowpass', 14000 / (1 + dist / 60), 0.3); tail.connect(f); tail = f; }
    if (o.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); tail.connect(p); tail = p;
    }
    tail.connect(dest);
    const wet = clamp(send + dist / 500, 0, 0.7);
    if (wet > 0) tail.connect(G(wet, verbs[spec().verb]));
    return g;
  }

  function sample(dest, name, t, rate = 1, gain = 1, at = 0, dur = 0) {
    const b = buf[name];
    if (!b) return;
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate * (1 - 0.18 * flight.slow);
    const g = G(gain, dest);
    s.connect(g);
    s.start(t, at);
    if (dur) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.2); g.gain.setValueAtTime(gain, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur); s.stop(t + dur + 0.02); }
  }

  // A swell of the recorded wind, used wherever air moves.
  function gust(dest, t, peak, attack, decay, f0, f1) {
    if (!buf.wind) return;
    const s = ctx.createBufferSource(), f = F('lowpass', f0, 0.3), g = G(0, dest);
    s.buffer = buf.wind; s.loop = true;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + attack);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setTargetAtTime(0, t + attack, decay / 3);
    s.connect(f); f.connect(g);
    s.start(t, rr(0, buf.wind.duration - 1)); s.stop(t + attack + decay * 2);
  }

  function tone(dest, t, f0, f1, peak, attack, decay) {
    const o = ctx.createOscillator(), g = G(0, dest);
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setTargetAtTime(0, t + attack, decay / 4);
    o.connect(g); o.start(t); o.stop(t + attack + decay * 1.6);
  }
  const thump = (dest, t, peak, k = 1) => tone(dest, t, 105 * k, 52 * k, peak, 0.004, 0.2);
  // The one interface sound: a soft, plain note. Everything musical is one to three of these.
  const note = (dest, t, midi, peak = 0.09) => { tone(dest, t, mtof(midi), mtof(midi), peak, 0.012, 0.5); tone(dest, t, mtof(midi + 12), mtof(midi + 12), peak * 0.18, 0.008, 0.22); };

  // ---------- sounds ----------
  const ONE = { wolf: 1, thunder: 2.4 }; // a single recording each, with its level
  const animalCall = (kind, dest, t, rate) => sample(dest, ONE[kind] ? kind : kind + (rnd() < 0.5 ? 1 : 2), t, rate * rr(0.97, 1.03), ONE[kind] || 1);
  const wingbeat = (dest, t, rate, gain) => { const s = spec(); sample(dest, pick(s.wings), t, s.flapRate * rate * rr(0.88, 1.12), s.flapGain * gain * rr(0.75, 1)); };
  const scurry = (dest, t, n, gain) => { for (let i = 0; i < n; i++) footfall(dest, t + i * rr(0.09, 0.15), gain); };
  function footfall(dest, t, gain) {
    const f = spec().foot, b = f && buf[f];
    if (b) sample(dest, f, t, rr(1.3, 1.7), gain * rr(0.6, 1), rr(0, Math.max(0, b.duration - 0.3)), 0.13);
  }

  // name: (opts, time) => void. opts has gain, rate, pan, dist.
  const SOUNDS = {
    call(o, t) { animalCall(bird || 'eagle', voice({ ...o, gain: o.gain * (bird === 'owl' ? 0.35 : 0.55) }, sfx, 0.3), t, o.rate); },
    flap(o, t) { wingbeat(voice(o, sfx, 0.03), t, o.rate, 1); },
    launch(o, t) { const v = voice(o, sfx, 0.05); wingbeat(v, t, o.rate, 1.3); wingbeat(v, t + 0.3, o.rate, 1); },
    perch(o, t) { const v = voice(o, sfx, 0.05); wingbeat(v, t, o.rate, 1.1); thump(v, t + 0.12, 0.12, 1.3); },
    bump(o, t) { const v = voice(o, sfx, 0.05); wingbeat(v, t, o.rate, 1.4); thump(v, t, 0.3); },
    dive(o, t) { const v = voice(o, sfx, 0); wingbeat(v, t, o.rate, 1.2); gust(v, t, bird === 'owl' ? 0.5 : 1, 0.6, 0.9, 300, 2600); },
    slow(o, t) { gust(voice(o, direct, 0), t, 1, 0.08, 0.9, 1800, 260); },
    // talons swing forward and the wings brake
    strike(o, t) { const v = voice(o, direct, 0.04); wingbeat(v, t, o.rate * 1.15, 1.6); gust(v, t, 0.25, 0.06, 0.3, 500, 1800); },
    splash(o, t) { const v = voice(o, sfx, 0.12); sample(v, pick(['splash1', 'splash2']), t, o.rate * rr(0.9, 1.05), 0.5); thump(v, t, 0.18); },
    grass(o, t) { const v = voice(o, sfx, 0.04); sample(v, pick(['grass1', 'grass2']), t, o.rate * rr(0.95, 1.12), 0.6); thump(v, t, 0.3); },
    snow(o, t) { const v = voice(o, sfx, 0.06); sample(v, pick(['snow1', 'snow2']), t, o.rate * rr(0.9, 1.08), 0.75); thump(v, t, 0.2); },
    sand(o, t) { const v = voice(o, sfx, 0.05); sample(v, pick(['sand1', 'sand2']), t, o.rate * rr(0.85, 1), 0.85, 0.05); sample(v, 'rustle', t + 0.05, 0.9, 0.3); thump(v, t, 0.28); },
    catch(o, t) { note(voice(o, direct, 0.1), t + 0.16, 64); },
    perfect(o, t) { const v = voice(o, direct, 0.15); note(v, t + 0.16, 64); note(v, t + 0.29, 71); },
    miss() { /* the splash, grass or snow on its own says it */ },
    // the quarry takes fright: each kind makes its own noise
    alarm(o, t) {
      const v = voice(o, sfx, 0.06);
      if (bird === 'eagle') sample(v, 'splash2', t, 1.5 * rr(0.95, 1.1), 0.2, 0, 0.5);
      else if (o.kind === 'sidewinder') sample(v, 'rattle', t, rr(0.96, 1.06), 0.4);
      else { scurry(v, t, 5, bird === 'owl' ? 0.5 : 0.7); if (bird === 'hawk' || bird === 'harris') sample(v, pick(['squeak1', 'squeak2']), t, rr(0.95, 1.1), 0.22); }
    },
    leap(o, t) { sample(voice(o, sfx, 0.12), pick(['splash1', 'splash2']), t, 1.35 * rr(0.92, 1.1), 0.35); },
    pulse(o, t) { gust(voice(o, direct, 0.4), t, 1, 0.45, 1.1, 250, 1500); },
    select(o, t) { note(voice(o, direct, 0.08), t, 64, 0.08); },
    unlock(o, t) { const v = voice(o, direct, 0.12); note(v, t, 64); note(v, t + 0.12, 71); },
    levelup(o, t) { const v = voice(o, direct, 0.18); [64, 69, 76].forEach((m, i) => note(v, t + i * 0.16, m, 0.08)); },
    gameover(o, t) { const v = voice(o, direct, 0.25); gust(v, t, 0.3, 0.8, 1.6, 900, 200); note(v, t + 0.3, 57); note(v, t + 0.8, 52); },
  };

  // ---------- beds: ambience, distant calls, quarry, heartbeat ----------
  function loop(name, dest) {
    if (!buf[name]) return null;
    const s = ctx.createBufferSource();
    s.buffer = buf[name]; s.loop = true;
    s.connect(dest); s.start(0, rr(0, buf[name].duration * 0.9));
    return s;
  }

  function startBeds() {
    const token = ++bedToken;
    if (ambNode) { to(ambNode.g.gain, 0, 0.3); ambNode.src.stop(ctx.currentTime + 1.5); ambNode = null; }
    applied.focus = -1; quarry.dist = 1e9;
    nextFar = ctx.currentTime + rr(12, 25);
    if (!bird || opts.beds === false) return;
    ready.then(() => {
      if (token !== bedToken) return;
      const g = G(0, ambBus), src = loop(BIRDS[bird].amb, g);
      if (!src) return;
      to(g.gain, BIRDS[bird].ambGain, 0.8);
      ambNode = { src, g };
    });
  }

  function beat(t) {
    const a = 0.1 + heart * 0.2;
    tone(direct, t, 62, 40, a, 0.012, 0.2); tone(direct, t + 0.2, 56, 38, a * 0.7, 0.012, 0.2);
  }

  function tick() {
    if (!ctx || (!offline && (document.hidden || ctx.state !== 'running'))) return;
    const t = ctx.currentTime;
    if (heart > 0.02 && t + 0.15 >= nextBeat) {
      const at = Math.max(t + 0.01, nextBeat);
      beat(at);
      nextBeat = at + 1.2 - 0.45 * heart;
    }
    if (!bird || opts.beds === false) return;
    // What the bird hunts can be heard, and from which side: a few steps, then a pause. It carries far only
    // when the bird is listening (perched or focused); in plain flight it takes prey close by.
    const keen = Math.max(flight.focus, flight.perched ? 0.7 : 0);
    if (quarry.move > 0.15 && quarry.dist < 22 + 38 * keen && t >= nextStep) {
      footfall(voice({ gain: (bird === 'owl' ? 0.4 : 0.35) * (0.6 + 0.9 * keen), pan: quarry.pan * 0.8, dist: quarry.dist }, sfx, 0), t + 0.01, 1);
      if (--stepsLeft > 0) nextStep = t + rr(0.7, 1.4) * clamp(0.6 / quarry.move, 0.2, 0.42);
      else { stepsLeft = 2 + ((rnd() * 4) | 0); nextStep = t + rr(1.2, 3.2); }
    }
    if (t >= nextFar) {
      animalCall(pick(BIRDS[bird].far), voice({ gain: 0.4, pan: rr(-0.9, 0.9), dist: rr(120, 240) }, ambBus, 0.3), t + 0.05, 1);
      nextFar = t + rr(35, 80);
    }
  }

  // ---------- flight ----------
  function applyFlight() {
    const v = clamp((flight.speed - 4) / 40, 0, 1), { dive, focus, slow, perched } = flight;
    if (Math.abs(v - applied.v) > 0.01 || Math.abs(dive - applied.dive) > 0.01 || perched !== applied.perched) {
      applied.v = v; applied.dive = dive; applied.perched = perched;
      const m = (bird ? spec().wind : 0) * (perched ? 0.12 : 1);
      to(windA.gain, m * (0.16 + 0.75 * v + 0.35 * dive), 0.25);
      to(windAF.frequency, 420 + 2600 * v + 2600 * dive, 0.25);
      to(windB.gain, m * 1.1 * dive * dive, 0.3); // low roar of the dive
      if (windSrc) to(windSrc.playbackRate, 0.9 + 0.25 * v + 0.25 * dive, 0.4);
    }
    if (Math.abs(focus - applied.focus) > 0.01) { applied.focus = focus; to(ambBus.gain, 1 - 0.55 * focus, 0.15); }
    if (Math.abs(slow - applied.slow) > 0.01) { applied.slow = slow; to(slowLP.frequency, openHz * Math.pow(900 / openHz, slow), 0.1); }
  }

  function build() {
    master = G(muted ? 0 : 1);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 3;
    comp.attack.value = 0.006; comp.release.value = 0.25;
    const clip = ctx.createWaveShaper(); // soft ceiling, output stays below full scale
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) {
      const x = i / 1024 - 1, a = Math.abs(x);
      curve[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26));
    }
    clip.curve = curve;
    master.connect(comp); comp.connect(clip); clip.connect(ctx.destination);

    openHz = Math.min(19000, ctx.sampleRate * 0.45);
    slowLP = F('lowpass', openHz, 0.3, master);
    sfx = G(0.9, slowLP);
    ambBus = G(1, slowLP);
    direct = G(0.9, master);
    verbs = {};
    for (const [key, ir, ret] of [['valley', makeIR(2.4, 2.4, 0.28), 0.5], ['forest', makeIR(1.2, 4.5, 0.2), 0.5]]) {
      const c = ctx.createConvolver();
      c.buffer = ir;
      c.connect(G(ret, slowLP));
      verbs[key] = G(1, c);
    }
    windAF = F('lowpass', 400, 0.3); windBF = F('lowpass', 240, 0.5);
    windA = G(0, slowLP); windB = G(0, slowLP);
    windAF.connect(windA); windBF.connect(windB);
  }

  const wake = () => {
    if (ctx && !offline && !userSuspended && !document.hidden && ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => {});
    }
  };

  const api = {
    init() {
      if (ctx) { wake(); return ready; }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!offline && !AC) return ready;
      try { ctx = opts.context || new AC({ latencyHint: 'interactive' }); } catch { return ready; }
      initAt = performance.now();
      build();
      ready = Promise.all(FILES.map(load)).then(() => {
        windSrc = loop('wind', windAF);
        if (windSrc) windSrc.connect(windBF);
      });
      if (!offline) {
        wake();
        // iOS starts suspended or "interrupted": retry on later gestures.
        for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, wake, { passive: true });
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) ctx.suspend().catch(() => {}); else wake();
        });
        setInterval(tick, 80);
      }
      startBeds();
      applyFlight();
      return ready;
    },
    setBird(id) {
      const next = BIRDS[id] ? id : null;
      if (next === bird) return;
      bird = next;
      if (!ctx) return;
      startBeds();
      applied.v = -1;
      applyFlight();
    },
    play(name, { gain = 1, rate = 1, pan = 0, dist = 0 } = {}) {
      if (!ctx || muted || !Object.hasOwn(SOUNDS, name)) return;
      // Do not queue sounds on a context that is not running; they would all fire on resume.
      if (!offline && (userSuspended || document.hidden
        || (ctx.state !== 'running' && performance.now() - initAt > 500))) return;
      SOUNDS[name]({ gain, rate: rate > 0 ? rate : 1, pan, dist }, ctx.currentTime + 0.005);
    },
    setFlight(s) {
      if (s) {
        flight.speed = +s.speed || 0;
        flight.dive = clamp(+s.dive || 0, 0, 1);
        flight.focus = clamp(+s.focus || 0, 0, 1);
        flight.slow = clamp(+s.slow || 0, 0, 1);
        flight.perched = !!s.perched;
      }
      if (ctx) applyFlight();
    },
    // nearest prey on the move: distance in metres, side -1..1, speed in m/s
    setQuarry(dist, pan, move) { quarry.dist = dist; quarry.pan = clamp(pan, -1, 1); quarry.move = move; },
    heartbeat(x) { heart = clamp(+x || 0, 0, 1); },
    setMuted(b) {
      muted = !!b;
      if (ctx) to(master.gain, muted ? 0 : 1, 0.02);
    },
    get muted() { return muted; },
    suspend() {
      userSuspended = true;
      if (ctx && !offline) ctx.suspend().catch(() => {});
    },
    resume() { userSuspended = false; wake(); },
    // test hooks
    get context() { return ctx; },
    get ready() { return ready; },
    get files() { return Object.keys(buf); },
    _tick: tick,
  };
  return api;
}
