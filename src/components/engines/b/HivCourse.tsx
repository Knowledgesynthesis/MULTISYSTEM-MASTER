import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Frame, Stat } from '@/components/tools/Frame';
import { Slider, Toggle, Verdict } from '@/components/ui/Controls';
import { Cite } from '@/components/ui/Cite';
import { cd4Treated, cd4Untreated, vlTreated, vlUntreated, WEEK, weeksToSuppression } from '@/lib/clinical/engines2';
import { clamp } from '@/lib/utils';
import { fmt, pathFrom, svgPoint } from './svg';

const W = 360, H = 252, L = 46, R = 322, T = 24, B = 200;
const BREAK = 0.3; // fraction of the x axis used by weeks 0-12
const T12 = 12 * WEEK;
/** display position (0-1) to time in years */
const tOfPos = (p: number) => (p <= BREAK ? (p / BREAK) * T12 : T12 + ((p - BREAK) / (1 - BREAK)) * (11 - T12));
const posOfT = (t: number) => (t <= T12 ? (t / T12) * BREAK : BREAK + ((t - T12) / (11 - T12)) * (1 - BREAK));
const xOfT = (t: number) => L + posOfT(t) * (R - L);
const yCd4 = (c: number) => B - (clamp(c, 0, 1200) / 1200) * (B - T);
const yVl = (lg: number) => B - ((clamp(lg, 1, 7) - 1) / 6) * (B - T);

const WINDOWS = [
  { k: 'NAT', from: 10, to: 33, hue: 200 },
  { k: 'Lab Ag/Ab', from: 18, to: 45, hue: 270 },
  { k: 'Antibody', from: 23, to: 90, hue: 330 },
];

function timeLabel(t: number) {
  if (t < T12 + 1e-6) return `week ${fmt(t / WEEK)}`;
  return `year ${fmt(t, 1)}`;
}

export function HivCourse() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [pos, setPos] = useState(0.62);
  const [art, setArt] = useState(false);
  const [artPos, setArtPos] = useState(0.62);
  const [toxoIgg, setToxoIgg] = useState(true);
  const [endemic, setEndemic] = useState(false);
  const [drag, setDrag] = useState(false);

  const t = tOfPos(pos);
  const tArt = tOfPos(artPos);
  const onArt = art && t > tArt;
  const cd4 = art ? cd4Treated(t, tArt) : cd4Untreated(t);
  const vl = art ? vlTreated(t, tArt) : vlUntreated(t);
  const days = t * 365;

  const curves = useMemo(() => {
    const n = 240;
    const ptsC: [number, number][] = [], ptsV: [number, number][] = [], txC: [number, number][] = [], txV: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const tt = tOfPos(i / n);
      ptsC.push([xOfT(tt), yCd4(cd4Untreated(tt))]);
      ptsV.push([xOfT(tt), yVl(Math.max(1, vlUntreated(tt)))]);
      if (art && tt >= tArt) {
        txC.push([xOfT(tt), yCd4(cd4Treated(tt, tArt))]);
        txV.push([xOfT(tt), yVl(Math.max(1, vlTreated(tt, tArt)))]);
      }
    }
    return { c: pathFrom(ptsC), v: pathFrom(ptsV), tc: txC.length ? pathFrom(txC) : '', tv: txV.length ? pathFrom(txV) : '' };
  }, [art, tArt]);

  const aidsX = useMemo(() => {
    for (let i = 0; i <= 600; i++) { const tt = tOfPos(i / 600); if (cd4Untreated(tt) < 200 && tt > T12) return xOfT(tt); }
    return R;
  }, []);

  const phase = t <= T12 ? 'Acute HIV infection' : cd4 < 200 ? 'AIDS (stage 3: CD4 <200)' : onArt ? 'On ART' : 'Clinical latency';
  const setFromPointer = (e: RPointerEvent<SVGSVGElement>) => {
    const p = svgPoint(e, svgRef.current);
    if (p) setPos(clamp((p.x - L) / (R - L), 0, 1));
  };

  // Prophylaxis per DHHS adult/adolescent OI guidelines (2024-2026 chapters)
  const items: { on: boolean; title: string; body: string; src: string[] }[] = [
    {
      on: onArt ? cd4 < 100 || (cd4 < 200 && vl >= Math.log10(50)) : cd4 < 200,
      title: 'Pneumocystis: start TMP-SMX',
      body: onArt
        ? 'On ART: start for CD4 <100 regardless of viral load, or CD4 100-200 with HIV RNA above detection. Stop once CD4 is ≥200 for ≥3 months on ART.'
        : 'Not on ART or starting ART with CD4 <200: TMP-SMX 1 DS or 1 SS tablet daily (AI).',
      src: ['eb-oi-pcp', 'eb-oi-table1'],
    },
    { on: toxoIgg && cd4 < 100, title: 'Toxoplasma: prophylaxis', body: 'Toxoplasma IgG-positive with CD4 <100: TMP-SMX 1 DS daily (AII), which also covers Pneumocystis.', src: ['eb-oi-table1'] },
    { on: cd4 <= 200, title: 'Cryptococcal antigen: screen serum CrAg', body: 'New HIV diagnosis with CD4 ≤200, particularly ≤50, and no meningitis signs (AII). No primary antifungal prophylaxis without a positive CrAg.', src: ['eb-oi-crypto'] },
    { on: endemic && cd4 < 150, title: 'Histoplasma: prophylaxis', body: 'CD4 <150 with high occupational risk or residence in a hyperendemic community (>10 cases/100 person-years) (BI).', src: ['eb-oi-table1'] },
    {
      on: cd4 < 50,
      title: onArt ? 'MAC: no prophylaxis when ART is started immediately' : 'MAC: prophylaxis only if ART is not started',
      body: 'CD4 <50: prophylaxis only for people not on ART, viremic on ART, or without a fully suppressive option; not recommended for those who start ART immediately (AII).',
      src: ['eb-oi-table1'],
    },
    { on: cd4 < 100, title: 'CMV: eye exam, no drug prophylaxis', body: 'End-organ CMV occurs typically at CD4 <50. Baseline ophthalmologic exam at CD4 <100; valganciclovir prophylaxis is not recommended (AI). ART to CD4 ≥100 prevents it.', src: ['eb-oi-cmv'] },
  ];
  const active = items.filter((i) => i.on);

  return (
    <Frame id="hiv-course" title="Natural history of untreated HIV" sub="After the classic figure in Pantaleo, Graziosi & Fauci, NEJM 1993. Curve shapes are illustrative; thresholds come from current guidelines." src={['eb-pantaleo1993', 'eb-oi-table1', 'eb-cdc-window']}>
      <div className="min-w-0">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none select-none"
          role="img"
          aria-label={`HIV course at ${timeLabel(t)}: CD4 about ${fmt(cd4)} cells per cubic millimeter, phase ${phase}`}
          onPointerDown={(e) => { svgRef.current?.setPointerCapture(e.pointerId); setDrag(true); setFromPointer(e); }}
          onPointerMove={(e) => { if (drag) setFromPointer(e); }}
          onPointerUp={() => setDrag(false)}
          onPointerCancel={() => setDrag(false)}
        >
          {/* phases */}
          <rect x={L} y={T} width={xOfT(T12) - L} height={B - T} fill="hsl(35 90% 55% / .1)" />
          <rect x={aidsX} y={T} width={R - aidsX} height={B - T} fill="hsl(350 80% 55% / .1)" />
          <text x={(L + xOfT(T12)) / 2} y={T - 8} fontSize={10} textAnchor="middle" fill="currentColor" fontWeight={600}>Acute HIV</text>
          <text x={(xOfT(T12) + aidsX) / 2} y={T - 8} fontSize={10} textAnchor="middle" fill="currentColor" fontWeight={600}>Clinical latency</text>
          <text x={(aidsX + R) / 2} y={T - 8} fontSize={10} textAnchor="middle" fill="hsl(350 75% 55%)" fontWeight={600}>AIDS</text>
          {/* test windows (days 0-90 inside the weeks segment) */}
          {WINDOWS.map((w, i) => (
            <g key={w.k}>
              <rect x={xOfT(w.from / 365)} y={T + 3 + i * 9} width={xOfT(w.to / 365) - xOfT(w.from / 365)} height={6} rx={2} fill={`hsl(${w.hue} 70% 55% / .45)`} />
              <text x={xOfT(w.to / 365) + 2} y={T + 8 + i * 9} fontSize={8} fill="currentColor" className="text-muted-foreground">{w.k}</text>
            </g>
          ))}
          {/* grid and axes */}
          {[0, 200, 400, 600, 800, 1000, 1200].map((c) => (
            <g key={c}>
              <line x1={L} x2={R} y1={yCd4(c)} y2={yCd4(c)} stroke="currentColor" className="text-muted-foreground" strokeOpacity={c === 200 ? 0.7 : 0.18} strokeDasharray={c === 200 ? '3 2' : undefined} strokeWidth={0.6} />
              <text x={L - 4} y={yCd4(c) + 3} fontSize={9.5} textAnchor="end" fill="hsl(var(--primary))">{c}</text>
            </g>
          ))}
          {[1, 2, 3, 4, 5, 6, 7].map((lg) => (
            <text key={lg} x={R + 4} y={yVl(lg) + 3} fontSize={9} fill="hsl(350 70% 55%)">10<tspan dy={-3} fontSize={7.5}>{lg}</tspan></text>
          ))}
          <line x1={xOfT(T12)} x2={xOfT(T12)} y1={T} y2={B} stroke="currentColor" className="text-muted-foreground" strokeWidth={0.8} />
          <path d={`M${xOfT(T12) - 3} ${B + 2}l3 -6l3 6`} fill="none" stroke="currentColor" className="text-muted-foreground" strokeWidth={0.8} />
          {[0, 3, 6, 9, 12].map((w) => (
            <text key={`w${w}`} x={xOfT(w * WEEK)} y={B + 11} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{w}</text>
          ))}
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((y) => (
            <text key={`y${y}`} x={xOfT(y)} y={B + 11} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{y}</text>
          ))}
          <text x={(L + xOfT(T12)) / 2} y={B + 22} fontSize={9.5} textAnchor="middle" fill="currentColor">Weeks</text>
          <text x={(xOfT(T12) + R) / 2} y={B + 22} fontSize={9.5} textAnchor="middle" fill="currentColor">Years</text>
          <text x={10} y={(T + B) / 2} fontSize={10} textAnchor="middle" fill="hsl(var(--primary))" transform={`rotate(-90 10 ${(T + B) / 2})`}>CD4 cells/mm³</text>
          <text x={W - 6} y={(T + B) / 2} fontSize={10} textAnchor="middle" fill="hsl(350 70% 55%)" transform={`rotate(90 ${W - 6} ${(T + B) / 2})`}>HIV RNA copies/mL</text>
          {/* curves */}
          <path d={curves.v} fill="none" stroke="hsl(350 75% 55%)" strokeWidth={art ? 1.2 : 2} strokeOpacity={art ? 0.45 : 1} />
          <path d={curves.c} fill="none" stroke="hsl(var(--primary))" strokeWidth={art ? 1.2 : 2.2} strokeOpacity={art ? 0.45 : 1} />
          {curves.tv && <path d={curves.tv} fill="none" stroke="hsl(350 75% 55%)" strokeWidth={2.2} />}
          {curves.tc && <path d={curves.tc} fill="none" stroke="hsl(var(--primary))" strokeWidth={2.4} />}
          {art && (
            <g>
              <line x1={xOfT(tArt)} x2={xOfT(tArt)} y1={T} y2={B} stroke="hsl(150 60% 40%)" strokeWidth={1.2} />
              <text x={xOfT(tArt) + 2} y={B - 4} fontSize={9} fill="hsl(150 60% 40%)" fontWeight={700}>ART</text>
              <line x1={xOfT(tArt)} x2={R} y1={yVl(Math.log10(50))} y2={yVl(Math.log10(50))} stroke="hsl(350 75% 55%)" strokeDasharray="2 2" strokeWidth={0.6} />
              <text x={R - 2} y={yVl(Math.log10(50)) - 2} fontSize={8} textAnchor="end" fill="hsl(350 75% 55%)">&lt;50 copies</text>
            </g>
          )}
          {/* cursor */}
          <line x1={xOfT(t)} x2={xOfT(t)} y1={T} y2={B} stroke="currentColor" strokeWidth={1} />
          <circle cx={xOfT(t)} cy={yCd4(cd4)} r={4.5} fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth={1.5} />
          {vl > 0 && <circle cx={xOfT(t)} cy={yVl(Math.max(1, vl))} r={4} fill="hsl(350 75% 55%)" stroke="hsl(var(--background))" strokeWidth={1.5} />}
        </svg>
      </div>

      <div className="mt-2 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label={`Time since infection: ${timeLabel(t)}`} value={Math.round(pos * 1000)} min={0} max={1000} onChange={(v) => setPos(v / 1000)} />
          <Toggle label="Start ART" hint="Redraws CD4 and viral load after the green line" on={art} onChange={(v) => { setArt(v); if (v) setArtPos(Math.min(pos, 0.97)); }} />
          {art && <Slider label={`ART started at ${timeLabel(tArt)}`} value={Math.round(artPos * 1000)} min={0} max={970} onChange={(v) => setArtPos(v / 1000)} />}
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <Toggle label="Toxoplasma IgG positive" on={toxoIgg} onChange={setToxoIgg} />
            <Toggle label="Histoplasma hyperendemic exposure" on={endemic} onChange={setEndemic} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="CD4 /mm³" value={fmt(cd4)} tone="hsl(var(--primary))" />
            <Stat label="HIV RNA" value={vl <= 0 ? 'eclipse' : vl < Math.log10(50) ? '<50' : `10^${fmt(vl, 1)}`} tone="hsl(350 75% 55%)" />
            <Stat label="Phase" value={<span className="text-sm">{phase}</span>} />
          </div>
          {art && <p className="text-xs text-muted-foreground">Modeled suppression below 50 copies/mL {fmt(weeksToSuppression(tArt), 1)} weeks after ART start. DHHS: adherent people without resistance generally suppress 8-12 weeks after initiation; check viral load 4-8 weeks after starting, repeat every 4-8 weeks until &lt;50. CD4 typically rises 50-150 cells/mm³ in the first year, faster in the first 3 months. <Cite ids={['eb-arv-lab']} /></p>}
        </div>

        <div className="min-w-0 space-y-2" aria-live="polite">
          {t <= 90 / 365 && (
            <Verdict tone="info" title={`Day ${fmt(days)}: which test can see the infection?`}>
              {WINDOWS.map((w) => (
                <span key={w.k} className="block">{w.k}: {days >= w.to ? 'detects nearly all infections' : days >= w.from ? `may detect (usual window ${w.from}-${w.to} days)` : `too early (usual window ${w.from}-${w.to} days)`}</span>
              ))}
              <span className="mt-1 block text-xs">Rapid finger-stick Ag/Ab: 18-90 days. <Cite ids={['eb-cdc-window']} /></span>
            </Verdict>
          )}
          {cd4 < 200 && t > T12 && <Verdict tone="stop" title="Stage 3 (AIDS) by CD4">CDC stage 3 for age ≥6 years: CD4 &lt;200 cells/µL (or &lt;14% if the count is missing), or any stage-3-defining opportunistic illness. <Cite ids={['eb-cdc-stage2014']} /></Verdict>}
          {active.length === 0 ? (
            <Verdict tone="ok" title={`CD4 ${fmt(cd4)}: no CD4-triggered primary prophylaxis`}>Latent TB: treat a positive screen with no active TB at any CD4 count (AI), and close contacts of infectious TB regardless of screening (AII). <Cite ids={['eb-oi-table1']} /></Verdict>
          ) : (
            active.map((i) => (
              <Verdict key={i.title} tone="warn" title={i.title}>{i.body} <Cite ids={i.src} /></Verdict>
            ))
          )}
        </div>
      </div>
    </Frame>
  );
}
