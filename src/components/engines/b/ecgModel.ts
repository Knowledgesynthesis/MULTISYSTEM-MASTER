/**
 * Synthetic ECG built from smooth Gaussian waves (P, Q, R, S, T). Times in ms, voltages in mV.
 * Drawn for teaching: shapes follow textbook morphology, not recorded patient data.
 */
export type Morph = 'n' | 'pvc' | 'bidi';
export interface Beat {
  /** P-wave center (ms) */
  p?: number;
  pAmp?: number;
  /** QRS onset (ms) */
  q?: number;
  /** QRS duration (ms) */
  qrs?: number;
  morph?: Morph;
  pol?: 1 | -1;
  /** QT (ms) from QRS onset to T end */
  qt?: number;
  tAmp?: number;
  /** peaked, narrow, symmetric T */
  peaked?: boolean;
  /** digoxin sagging ST depth (mV) */
  scoop?: number;
  /** terminal R in aVR (mV) */
  rAvr?: number;
}
export interface Strip {
  beats: Beat[];
  /** continuous rhythm added between from and to (ms), e.g. torsades or sine wave */
  extra?: { from: number; to: number; f: (t: number) => number };
}
export type Lead = 'II' | 'aVR';

const g = (t: number, c: number, s: number, a: number) => {
  const z = (t - c) / s;
  return z * z > 30 ? 0 : a * Math.exp(-0.5 * z * z);
};
/** asymmetric Gaussian: slower upstroke, faster downstroke (T waves) */
const ga = (t: number, c: number, sl: number, sr: number, a: number) => g(t, c, t < c ? sl : sr, a);

function beatII(b: Beat, t: number): number {
  let v = 0;
  if (b.p !== undefined) v += g(t, b.p, 22, b.pAmp ?? 0.15);
  if (b.q === undefined) return v;
  const d = b.qrs ?? 90;
  const pol = b.pol ?? 1;
  const q = b.q;
  if (b.morph === 'pvc' || b.morph === 'bidi') {
    v += pol * g(t, q + 0.45 * d, 0.22 * d, 1.3);
    const tEnd = q + (b.qt ?? 420);
    v += -pol * ga(t, tEnd - 110, 75, 45, 0.45);
    return v;
  }
  // narrow-to-wide QRS: small q, tall R, S whose terminal part broadens as d grows
  const wide = Math.max(0, d - 90);
  v += g(t, q + 0.12 * d, 0.05 * d, -0.08);
  v += g(t, q + 0.36 * Math.min(d, 110), 0.09 * Math.min(d, 110) + 0.04 * wide, 1.25 - Math.min(0.35, wide * 0.004));
  v += g(t, q + 0.72 * d, 0.1 * d, -0.22 - Math.min(0.35, wide * 0.004));
  const qt = b.qt ?? 380;
  const tEnd = q + qt;
  if (b.scoop) {
    // sagging ST then low, short T: the 'reverse tick'
    v += g(t, q + d + 70, 55, -b.scoop);
    v += ga(t, tEnd - 50, 45, 22, (b.tAmp ?? 0.3) * 0.6);
  } else if (b.peaked) {
    v += g(t, tEnd - 75, 28, b.tAmp ?? 0.9);
  } else {
    v += ga(t, tEnd - 100, 70, 40, b.tAmp ?? 0.3);
  }
  return v;
}

function beatAvr(b: Beat, t: number): number {
  let v = -0.72 * beatII(b, t);
  if (b.q !== undefined && b.rAvr && (b.morph ?? 'n') === 'n') {
    const d = b.qrs ?? 90;
    v += g(t, b.q + 0.86 * d, 0.075 * d, b.rAvr);
  }
  return v;
}

export function sampleStrip(s: Strip, lead: Lead, durMs: number, stepMs = 4): number[] {
  const out: number[] = [];
  const beats = [...s.beats].sort((a, b) => (a.q ?? a.p ?? 0) - (b.q ?? b.p ?? 0));
  for (let t = 0; t <= durMs; t += stepMs) {
    let v = 0;
    for (const b of beats) {
      const c = b.q ?? b.p ?? 0;
      if (c < t - 900 || c > t + 400) continue;
      v += lead === 'II' ? beatII(b, t) : beatAvr(b, t);
    }
    if (s.extra && t >= s.extra.from && t <= s.extra.to) v += (lead === 'II' ? 1 : -0.7) * s.extra.f(t);
    out.push(v);
  }
  return out;
}

/* ───────────── Rhythm builders */

export interface Sinus { hr: number; pr?: number; qrs?: number; qt?: number; tAmp?: number; peaked?: boolean; pAmp?: number; scoop?: number; rAvr?: number }
/** Regular sinus rhythm across the strip. */
export function sinus(o: Sinus, durMs: number, start = 250): Beat[] {
  const rr = 60000 / o.hr;
  const pr = o.pr ?? 160;
  const beats: Beat[] = [];
  for (let q = start + pr; q < durMs + 400; q += rr) {
    beats.push({ p: q - pr + 40, pAmp: o.pAmp, q, qrs: o.qrs, qt: o.qt, tAmp: o.tAmp, peaked: o.peaked, scoop: o.scoop, rAvr: o.rAvr });
  }
  return beats;
}

/** Mobitz I: PR lengthens then a P wave is not conducted. */
export function wenckebach(atrialRate: number, durMs: number, prs = [200, 290, 350]): Beat[] {
  const pp = 60000 / atrialRate;
  const beats: Beat[] = [];
  let i = 0;
  for (let p = 200; p < durMs + 400; p += pp, i++) {
    const k = i % (prs.length + 1);
    if (k < prs.length) beats.push({ p, q: p - 40 + prs[k], qt: 400 });
    else beats.push({ p });
  }
  return beats;
}

/** Mobitz II: constant PR, every `every`-th P wave blocked. */
export function mobitz2(atrialRate: number, durMs: number, every = 3): Beat[] {
  const pp = 60000 / atrialRate;
  const beats: Beat[] = [];
  let i = 0;
  for (let p = 200; p < durMs + 400; p += pp, i++) {
    if ((i + 1) % every === 0) beats.push({ p });
    else beats.push({ p, q: p - 40 + 180, qt: 400, qrs: 110 });
  }
  return beats;
}

/** Complete heart block: P waves march through at the atrial rate, narrow junctional escape at `escape`/min. */
export function chb(atrialRate: number, escape: number, durMs: number): Beat[] {
  const beats: Beat[] = [];
  for (let p = 150; p < durMs + 400; p += 60000 / atrialRate) beats.push({ p });
  for (let q = 420; q < durMs + 400; q += 60000 / escape) beats.push({ q, qrs: 100, qt: 440 });
  return beats;
}

/** Ventricular bigeminy on a sinus rhythm with digoxin effect. */
export function bigeminy(hr: number, durMs: number): Beat[] {
  const rr = 60000 / hr;
  const beats: Beat[] = [];
  let q = 400;
  while (q < durMs + 400) {
    beats.push({ p: q - 120, q, qt: 330, scoop: 0.15 });
    const pvc = q + 0.5 * rr;
    beats.push({ q: pvc, qrs: 150, morph: 'pvc', qt: 400 });
    q += 2 * rr; // compensatory pause
  }
  return beats;
}

/** Bidirectional VT: wide complexes whose axis alternates beat to beat. */
export function bidirectional(rate: number, durMs: number): Beat[] {
  const beats: Beat[] = [];
  let i = 0;
  for (let q = 250; q < durMs + 400; q += 60000 / rate, i++) beats.push({ q, qrs: 130, morph: 'bidi', pol: i % 2 ? -1 : 1, qt: 330 });
  return beats;
}

/** Atrial tachycardia with 2:1 AV block. */
export function atWithBlock(atrialRate: number, durMs: number): Beat[] {
  const pp = 60000 / atrialRate;
  const beats: Beat[] = [];
  let i = 0;
  for (let p = 150; p < durMs + 400; p += pp, i++) {
    if (i % 2 === 0) beats.push({ p, pAmp: 0.12, q: p - 40 + 170, qt: 330, scoop: 0.12 });
    else beats.push({ p, pAmp: 0.12 });
  }
  return beats;
}

/** Torsades: long-QT sinus beats, an R-on-T PVC after a short-long-short sequence, then polymorphic VT with twisting amplitude. */
export function torsades(hr: number, qt: number, durMs: number): Strip {
  const rr = 60000 / hr;
  const beats: Beat[] = [];
  const q1 = 300;
  beats.push({ p: q1 - 120, q: q1, qt, tAmp: 0.35 });
  // PVC (short), compensatory pause (long), sinus beat, then R-on-T PVC (short)
  const pvc1 = q1 + qt - 120;
  beats.push({ q: pvc1, qrs: 140, morph: 'pvc', qt: 420 });
  const q2 = pvc1 + 1.6 * rr;
  beats.push({ p: q2 - 120, q: q2, qt: qt + 40, tAmp: 0.45 });
  const start = q2 + qt - 110;
  const end = Math.min(durMs, start + 3200);
  const f = (t: number) => {
    const x = t - start;
    const env = Math.min(1, x / 300) * Math.min(1, (end - t) / 300);
    const twist = 0.35 + 0.75 * Math.abs(Math.sin((Math.PI * x) / 1400));
    return env * 1.5 * twist * Math.sin((2 * Math.PI * x) / 230);
  };
  for (let q = end + 500; q < durMs + 400; q += rr) beats.push({ p: q - 120, q, qt, tAmp: 0.35 });
  return { beats, extra: { from: start, to: end, f } };
}

/** Sine-wave pattern of severe hyperkalemia: very wide QRS merging into T, no P waves. */
export function sineWave(rate: number, durMs: number): Strip {
  const per = 60000 / rate;
  return { beats: [], extra: { from: 0, to: durMs, f: (t) => 0.9 * Math.sin((2 * Math.PI * t) / per) * Math.abs(Math.sin((Math.PI * t) / per)) ** 0.4 } };
}
