import { memo, useId, useMemo } from 'react';
import { BodyModel } from '../engine/model';
import { evalFinCurve, shapeH } from '../engine/fins';
import { DEG, lerp } from '../engine/math';
import type { CaudalSpec, HorseGenome, MedianFin, Species } from '../engine/types';
import { horseGlyph } from '../engine/seahorse';
/** Field-guide plate: a lateral silhouette lofted by the engine's own body model, in the specimen's colours. */
function HorseThumb({ g, w, h, className }: { g: HorseGenome; w: number; h: number; className?: string }) {
  const gid = useId().replace(/:/g, '');
  const d = useMemo(() => { try { return horseGlyph(g, w, h); } catch { return null; } }, [g, w, h]);
  if (!d) return <div className={className} style={{ width: w, height: h }} />;
  const ramp = g.pal.ramp;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className={className} aria-hidden>
      <defs>
        <linearGradient id={`h${gid}`} x1="0" y1="0" x2="0" y2="1">
          {ramp.map((c, i) => <stop key={i} offset={ramp.length > 1 ? i / (ramp.length - 1) : 0} stopColor={c} />)}
        </linearGradient>
      </defs>
      {d.leaves.map((p, i) => <path key={i} d={p} fill={i % 2 ? g.leaf.colB : g.leaf.colA} fillOpacity={0.9} />)}
      <path d={d.fin} fill={g.pal.fin[1]} fillOpacity={0.75} />
      <path d={d.body} fill={`url(#h${gid})`} stroke="rgba(0,0,0,0.35)" strokeWidth={0.6} />
      {h >= 60 && <path d={d.rings.join(' ')} fill="none" stroke="#140e21" strokeWidth={0.62} strokeOpacity={0.40} />}
      <circle cx={d.eye.x} cy={d.eye.y} r={d.eye.r} fill={g.pal.iris} /><circle cx={d.eye.x} cy={d.eye.y} r={d.eye.r * 0.55} fill="#05070a" />
    </svg>
  );
}
function Thumb(p: { sp: Species; w?: number; h?: number; className?: string }) {
  return p.sp.horse ? <HorseThumb g={p.sp.horse} w={p.w ?? 132} h={p.h ?? 70} className={p.className} /> : <FishThumb {...p} />;
}
function FishThumb({ sp, w = 132, h = 70, className }: { sp: Species; w?: number; h?: number; className?: string }) {
  const gid = useId().replace(/:/g, '');
  const d = useMemo(() => {
    try {
      const m = new BodyModel(sp, 1);
      const ray = sp.plan === 'ray';
      const top = (s: number) => (ray ? m.hw(s) : m.top(s));
      const bot = (s: number) => (ray ? m.hw(s) : m.bot(s));
      const c = sp.fins.caudal;
      const cl = ray || c.type === 'none' ? 0 : c.curve ? curveReach(c) : c.len ?? c.span * 0.6;
      const s0 = m.sMin - 0.015, s1 = 1 + Math.max(0.02, cl) + 0.015;
      const N = 72;
      let yT = 0.02, yB = 0.02;
      for (let i = 0; i <= N; i++) { const s = lerp(m.sMin, 1, i / N); yT = Math.max(yT, top(s)); yB = Math.max(yB, bot(s)); }
      if (!ray) {
        for (const f of sp.fins.dorsal ?? []) yT = Math.max(yT, m.top((f.s0 + f.s1) / 2) + f.h * 0.9);
        for (const f of sp.fins.anal ?? []) yB = Math.max(yB, m.bot((f.s0 + f.s1) / 2) + f.h * 0.9);
        const up = c.up ?? (c.type === 'hetero' ? 0.7 : c.type === 'hypo' ? 0.44 : 0.5);
        yT = Math.max(yT, c.span * up + sp.body.pedY); yB = Math.max(yB, c.span * (1 - up) - sp.body.pedY);
      }
      const pad = 3;
      const k = Math.min((w - pad * 2) / (s1 - s0), (h - pad * 2) / (yT + yB));
      const ox = (w - (s1 - s0) * k) / 2, oy = (h - (yT + yB) * k) / 2 + yT * k;
      const X = (s: number) => w - ox - (s - s0) * k;
      const Y = (y: number) => oy - y * k;
      const P = (s: number, y: number) => `${X(s).toFixed(1)},${Y(y).toFixed(1)}`;
      let body = '';
      for (let i = 0; i <= N; i++) { const s = lerp(m.sMin, 1, i / N); body += `${i ? 'L' : 'M'}${P(s, top(s))}`; }
      for (let i = N; i >= 0; i--) { const s = lerp(m.sMin, 1, i / N); body += `L${P(s, -bot(s))}`; }
      body += 'Z';
      const fins: string[] = [];
      const med = (f: MedianFin, side: 1 | -1) => {
        const sw = (f.sweep ?? (f.shape === 'shark' || f.shape === 'falcate' ? 30 : 16)) * DEG;
        let p = '';
        const K = 16;
        for (let i = 0; i <= K; i++) {
          const u = i / K, s = lerp(f.s0, f.s1, u), hh = f.h * (f.curveSpec ? evalFinCurve(f.curveSpec, u) : shapeH(f.shape, u));
          const yb = side > 0 ? m.top(s) : -m.bot(s);
          p += `${i ? 'L' : 'M'}${P(s + hh * Math.sin(sw), yb + side * hh * Math.cos(sw))}`;
        }
        p += `L${P(f.s1, side > 0 ? m.top(f.s1) * 0.9 : -m.bot(f.s1) * 0.9)}L${P(f.s0, side > 0 ? m.top(f.s0) * 0.9 : -m.bot(f.s0) * 0.9)}Z`;
        return p;
      };
      if (!ray) {
        for (const f of sp.fins.dorsal ?? []) fins.push(med(f, 1));
        for (const f of sp.fins.anal ?? []) fins.push(med(f, -1));
      }
      const tail = ray || c.type === 'none' ? '' : c.curve ? curvePath(c, sp.body.P, sp.body.pedY, P) : caudalPath(c, sp.body.P, sp.body.pedY, P);
      const e = sp.eye;
      const eye = !ray && e.d > 0 ? { x: X(e.s), y: Y(m.normY(e.s, m.eyeYn)), r: Math.max(1.1, (e.d / 2) * k) } : null;
      const pec = sp.fins.pec && !ray ? { x: X(sp.fins.pec.s + sp.fins.pec.len * 0.35), y: Y(m.normY(sp.fins.pec.s, sp.fins.pec.y)), rx: sp.fins.pec.len * k * 0.42, ry: Math.max(1, sp.fins.pec.base * k * 0.9), a: -sp.fins.pec.elev * 0.5 } : null;
      return { body, fins, tail, eye, pec, y1: Y(yT * 0.9), y2: Y(-yB * 0.9) };
    } catch {
      return null;
    }
  }, [sp, w, h]);
  if (!d) return <div className={className} style={{ width: w, height: h }} />;
  const cs = sp.color.cs ?? [0.3, 0.7];
  const finC = sp.fins.color, fa = Math.min(0.95, Math.max(0.45, sp.fins.alpha));
  const glow = sp.barbels?.find((b) => b.bulb)?.bulb;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className={className} aria-hidden>
      <defs>
        <linearGradient id={`b${gid}`} x1="0" y1={d.y1} x2="0" y2={d.y2} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={sp.color.top} />
          <stop offset={cs[0]} stopColor={sp.color.side} />
          <stop offset={cs[1]} stopColor={sp.color.side} />
          <stop offset="1" stopColor={sp.color.belly} />
        </linearGradient>
      </defs>
      {d.tail && <path d={d.tail} fill={sp.fins.caudal.color ?? finC} fillOpacity={fa} />}
      {d.fins.map((p, i) => <path key={i} d={p} fill={finC} fillOpacity={fa * 0.9} />)}
      <path d={d.body} fill={`url(#b${gid})`} stroke="rgba(0,0,0,0.35)" strokeWidth={0.6} />
      {d.pec && <ellipse cx={d.pec.x} cy={d.pec.y} rx={d.pec.rx} ry={d.pec.ry} transform={`rotate(${d.pec.a} ${d.pec.x} ${d.pec.y})`} fill={sp.fins.pec?.color ?? finC} fillOpacity={0.7} />}
      {d.eye && (<><circle cx={d.eye.x} cy={d.eye.y} r={d.eye.r} fill={sp.eye.iris} /><circle cx={d.eye.x} cy={d.eye.y} r={d.eye.r * 0.55} fill="#05070a" /></>)}
      {glow && <circle cx={d.eye ? d.eye.x + 6 : w - 8} cy={d.eye ? d.eye.y - 9 : 8} r={2.4} fill={glow} style={{ filter: `drop-shadow(0 0 3px ${glow})` }} />}
    </svg>
  );
}
/** Margin of a parametric caudal fin — the same curve the 3D engine lofts (u = 0 dorsal edge … 1 ventral edge). */
function curveEdge(c: CaudalSpec, u: number): [number, number] {
  const cc = c.curve!;
  const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const up = cl(cc.up, 0.2, 0.84), cvx = cl(cc.convex ?? 0);
  const uFan = u < up ? up * (1 - Math.pow(1 - u / up, 0.96)) : up + (1 - up) * Math.pow((u - up) / (1 - up), 0.96);
  let y = lerp(c.span * up, -c.span * (1 - up), lerp(uFan, 0.5 - 0.5 * Math.cos(u * Math.PI), cvx * 0.72));
  const isUp = u < up;
  const t = cl(isUp ? 1 - u / Math.max(1e-4, up) : (u - up) / Math.max(1e-4, 1 - up));
  const tSm = Math.max(0, Math.sqrt(t * t + 0.004) - Math.sqrt(0.004)) / (Math.sqrt(1.004) - Math.sqrt(0.004));
  const lMax = isUp ? cc.lenUp : cc.lenDn;
  const lobe = cc.lenMid + (lMax - cc.lenMid) * Math.pow(tSm, cl(cc.forkPow, 0.35, 3.2));
  const fan = lerp(cc.lenMid, lMax, 0.45) * Math.pow(Math.max(0.001, Math.sin(Math.PI * cl(u * 0.94 + 0.03))), lerp(0.85, 0.32, cvx));
  let x = lerp(lobe, Math.max(lobe * 0.4, fan), cvx * 0.65);
  if (cc.subNotch && ((up >= 0.5 && isUp) || (up < 0.5 && !isUp))) x -= Math.max(0.01, lMax - cc.lenMid * 0.5) * cc.subNotch * Math.exp(-Math.pow((t - 0.8) / 0.058, 2));
  if (cc.midTuft) x += cc.midTuft * Math.max(cc.lenMid, (cc.lenUp + cc.lenDn) * 0.5, 0.04) * Math.exp(-Math.pow((u - up) / Math.max(0.018, cc.midTuftW ?? 0.08), 2));
  if (cc.doubleSplit) x *= 1 - Math.min(0.78, cc.doubleSplit) * Math.exp(-Math.pow((u - up) / 0.085, 2));
  const fw = Math.max(0.014, cc.filW ?? 0.04);
  if (cc.filLen && cc.filU !== undefined) x += cc.filLen * Math.exp(-Math.pow((u - cc.filU) / fw, 2));
  if (cc.filLen2 && cc.filU2 !== undefined) x += cc.filLen2 * Math.exp(-Math.pow((u - cc.filU2) / fw, 2));
  if (cc.scallopFreq && cc.scallopAmp) x *= 1 - cc.scallopAmp + cc.scallopAmp * Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * u * cc.scallopFreq), cl(cc.scallopSharp ?? 1.2, 0.5, 3));
  if (cc.drape) y -= cc.drape * x;
  return [Math.max(0.008, x), y];
}
const curveReach = (c: CaudalSpec) => { let m = 0.02; for (let i = 0; i <= 24; i++) m = Math.max(m, curveEdge(c, i / 24)[0]); return m; };
function curvePath(c: CaudalSpec, P: number, pedY: number, pt: (s: number, y: number) => string) {
  const p = Math.max(0.004, P / 2), N = 48;
  let d = `M${pt(1, pedY + p)}`;
  for (let i = 0; i <= N; i++) { const [x, y] = curveEdge(c, i / N); d += `L${pt(1 + x, pedY + y)}`; }
  return `${d}L${pt(1, pedY - p)}Z`;
}
export function caudalPath(c: CaudalSpec, P: number, pedY: number, pt: (s: number, y: number) => string) {
  const len = c.len ?? c.span * 0.6, hs = c.span / 2, p = Math.max(0.004, P / 2);
  const upRaw = c.up !== undefined && c.up <= 1.15 ? c.up : 0.5;
  const up = upRaw * 2;
  const A = (s: number, y: number) => pt(1 + s, pedY + y);
  const forked = ['forked', 'lunate', 'hetero', 'hypo', 'lyre', 'swallow'].includes(c.type);
  if (forked) {
    const frac = c.up ?? (c.type === 'hetero' ? 0.7 : c.type === 'hypo' ? 0.44 : 0.5);
    const hu = c.span * frac, hd = c.span * (1 - frac);
    const lu = c.lenUp ?? len * (c.type === 'swallow' ? 1.48 : c.type === 'hypo' ? 0.78 : 1);
    const ld = c.lenDn ?? len * (c.type === 'hetero' ? 0.46 : c.type === 'hypo' ? 1.38 : c.type === 'swallow' ? 1.48 : 1);
    const center = len * (c.fork ?? (c.type === 'lunate' || c.type === 'swallow' ? 0.16 : 0.35));
    return `M${A(0, p)}Q${A(lu * 0.24, hu * 0.58)} ${A(lu, hu)}Q${A(center + lu * 0.08, hu * 0.24)} ${A(center, 0)}Q${A(center + ld * 0.08, -hd * 0.24)} ${A(ld, -hd)}Q${A(ld * 0.24, -hd * 0.58)} ${A(0, -p)}Z`;
  }
  switch (c.type) {
    case 'forked': case 'lyre': return `M${A(0, p)}L${A(len, hs * up)}L${A(len * (c.fork ?? 0.35), 0)}L${A(len, -hs * (2 - up))}L${A(0, -p)}Z`;
    case 'lunate': return `M${A(0, p)}L${A(len, hs)}L${A(len * 0.32, 0)}L${A(len, -hs)}L${A(0, -p)}Z`;
    case 'emarginate': return `M${A(0, p)}L${A(len, hs)}L${A(len * 0.8, 0)}L${A(len, -hs)}L${A(0, -p)}Z`;
    case 'truncate': return `M${A(0, p)}L${A(len, hs)}L${A(len, -hs)}L${A(0, -p)}Z`;
    case 'pointed': return `M${A(0, p)}L${A(len, 0)}L${A(0, -p)}Z`;
    case 'swallow': return `M${A(0, p)}L${A(len * 1.45, hs * up * 1.05)}L${A(len * 0.18, 0)}L${A(len * 1.45, -hs * (2 - up) * 1.05)}L${A(0, -p)}Z`;
    case 'hypo': return `M${A(0, p)}L${A(len * 0.8, hs * up * 0.85)}L${A(len * 0.32, 0)}L${A(len * 1.38, -hs * (2 - up) * 1.08)}L${A(0, -p)}Z`;
    case 'sword': return `M${A(0, p)}L${A(len * 0.86, hs * 0.82)}L${A(len * 0.90, -hs * 0.35)}L${A(len * 2.35, -p * 1.15)}L${A(len * 2.25, -p * 1.45)}L${A(0, -p)}Z`;
    case 'spade': return `M${A(0, p)}L${A(len * 0.38, hs * up)}L${A(len * 1.25, 0)}L${A(len * 0.38, -hs * (2 - up))}L${A(0, -p)}Z`;
    case 'double': return `M${A(0, p)}L${A(len * 0.55, hs * up)}L${A(len * 1.05, hs * 0.5)}L${A(len * 0.5, 0)}L${A(len * 1.05, -hs * 0.5)}L${A(len * 0.55, -hs * (2 - up))}L${A(0, -p)}Z`;
    case 'crown': { let d = `M${A(0, p)}`; for (let i = 0; i <= 12; i++) { const t = i / 12, y = hs * (1 - 2 * t), x = len * (0.55 + 0.45 * Math.sin(Math.PI * t)) * (i % 2 ? 0.78 : 1.05); d += `L${A(x, y)}`; } return d + `L${A(0, -p)}Z`; }
    case 'whip': return `M${A(0, p)}L${A(len * 0.35, hs * 0.4)}L${A(len * 2.6, hs * 0.03)}L${A(len * 2.6, -hs * 0.03)}L${A(len * 0.35, -hs * 0.4)}L${A(0, -p)}Z`;
    case 'clavus': { let d = `M${A(0, p)}`; for (let i = 0; i <= 9; i++) { const t = i / 9; d += `L${A(len * (i % 2 ? 0.3 : 0.55), hs * (1 - 2 * t))}`; } return d + `L${A(0, -p)}Z`; }
    case 'veil': return `M${A(0, p)}L${A(len * 0.9, hs * 0.5)}L${A(len * 1.7, -hs * 0.4)}L${A(len * 1.3, -hs * 1.5)}L${A(len * 0.5, -hs * 1.2)}L${A(0, -p)}Z`;
    case 'doubleEm': return `M${A(0, p)}L${A(len, hs * up)}L${A(len * 0.62, hs * 0.5)}L${A(len, 0)}L${A(len * 0.62, -hs * 0.5)}L${A(len, -hs * (2 - up))}L${A(0, -p)}Z`;
    case 'trilobe': return `M${A(0, p)}L${A(len * 0.5, hs * up * 0.9)}L${A(len * 0.55, hs * 0.25)}L${A(len * 1.15, hs * 0.14)}L${A(len * 1.15, -hs * 0.14)}L${A(len * 0.55, -hs * 0.25)}L${A(len * 0.5, -hs * (2 - up) * 0.9)}L${A(0, -p)}Z`;
    case 'hetero': return `M${A(0, p)}L${A(len, hs * 1.15)}L${A(len * 0.32, 0)}L${A(len * 0.45, -hs * 0.55)}L${A(0, -p)}Z`;
    default: {
      let d = `M${A(0, p)}`;
      for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 - (i / 10) * Math.PI; d += `L${A(len * (0.35 + 0.65 * Math.cos(a)), hs * Math.sin(a))}`; }
      return `${d}L${A(0, -p)}Z`;
    }
  }
}
export default memo(Thumb);
