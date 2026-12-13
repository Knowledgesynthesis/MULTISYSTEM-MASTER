import { useId, useMemo, useState, type ReactNode } from 'react';
import { Frame } from '@/components/tools/Frame';
import { Segmented, Verdict } from '@/components/ui/Controls';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import { DSG_PROFILE, dsgBlisterRow } from '@/lib/clinical/engines2';
import { AG_LABEL, DISEASES, type Ag, type Dif, type Disease } from './skinData';

const W = 360;
const Y = { corn: 26, gran: 42, spin: 58, bas: 124, luc: 148, dens: 152, fib: 155, derm: 166, end: 240 };
const ROW = 22;
const LIFT = 16;
/** y of the cleavage plane for each split */
const PLANE: Record<number, number> = { 2: Y.spin, 3: Y.bas, 4: Y.luc, 6: Y.fib };
const COL: Record<Ag, string> = {
  dsg1: 'hsl(38 95% 50%)', dsg3: 'hsl(340 85% 55%)', plakin: 'hsl(275 75% 60%)', bp180: 'hsl(190 90% 45%)',
  bp230: 'hsl(220 90% 60%)', lad1: 'hsl(170 75% 40%)', col7: 'hsl(130 65% 42%)', tg3: 'hsl(80 80% 42%)',
};

export function SkinLayers() {
  const [id, setId] = useState('pv-mc');
  const d = DISEASES.find((x) => x.id === id) ?? DISEASES[0];
  return (
    <Frame id="skin-layers" title="Skin layers and blistering diseases" sub="Pick a disease: the section splits at its level, the target antigen lights up, and the immunofluorescence pattern appears." src={['eb-kasperkiewicz2017', 'eb-witte2018', 'eb-antiga2023']}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Disease">
        {DISEASES.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={x.id === id} onClick={() => setId(x.id)}
            className={cn('rounded-lg border px-2 py-1 text-xs font-medium transition', x.id === id ? 'border-primary bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted')}>
            {x.short}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0">
          <Section d={d} />
          <Legend ags={d.ag} />
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <div className="text-base font-semibold">{d.name}</div>
          <Row k="Split">{d.splitText}</Row>
          <Row k="Target">{d.agText}</Row>
          <div className="flex items-start gap-3">
            <DifThumb dif={d.dif} />
            <Row k="DIF">{d.difText}</Row>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Row k="Nikolsky">{d.nikolsky}</Row>
            <Row k="Mucosa">{d.mucosa}</Row>
          </div>
          {d.salt && <Row k="Salt-split skin">{d.salt}</Row>}
          <p className="rounded-lg bg-muted/50 p-2 text-sm">{d.pearl} <Cite ids={d.src} /></p>
          <p className="text-xs text-muted-foreground">* Standard teaching not confirmed in the sources read.</p>
        </div>
      </div>
      <Compensation />
    </Frame>
  );
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="text-sm">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k}</span>
      <div>{children}</div>
    </div>
  );
}

function Legend({ ags }: { ags: Ag[] }) {
  if (!ags.length) return <p className="mt-1 text-xs text-muted-foreground">No antigen target: cytotoxic keratinocyte death.</p>;
  return (
    <div className="mt-1 flex flex-wrap gap-2 text-xs">
      {ags.map((a) => (
        <span key={a} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COL[a] }} />{AG_LABEL[a]}</span>
      ))}
    </div>
  );
}

/* ───────────── the cross-section */
function Section({ d }: { d: Disease }) {
  const has = (a: Ag) => d.ag.includes(a);
  const dsgUpper = has('dsg1') || has('plakin');
  const dsgLower = has('dsg3') || has('plakin');
  const lift = (layer: number) => (layer < d.split ? -LIFT : 0);
  const necro = !!d.necrosis;
  const pnp = d.id === 'pnp';
  const plane = PLANE[d.split];
  const cellFill = necro ? 'hsl(25 15% 62% / .55)' : 'hsl(20 70% 80% / .55)';
  const nucFill = necro ? 'hsl(270 30% 25%)' : 'hsl(260 35% 45% / .75)';
  const g = (layer: number, children: ReactNode) => (
    <g style={{ transform: `translateY(${lift(layer)}px)`, transition: 'transform .6s cubic-bezier(.3,.7,.2,1)' }}>{children}</g>
  );
  const desmo = (x: number, y: number, on: boolean, ag: Ag | null, key: string) => (
    <rect key={key} x={x - 1.2} y={y - 3} width={2.4} height={6} rx={0.8} fill={on && ag ? COL[ag] : 'currentColor'} className={on ? undefined : 'text-muted-foreground'} opacity={on ? 1 : 0.55}
      style={on ? { filter: `drop-shadow(0 0 2px ${COL[ag as Ag]})` } : undefined} />
  );
  const upperAg: Ag | null = has('dsg1') ? 'dsg1' : has('plakin') ? 'plakin' : null;
  const lowerAg: Ag | null = has('dsg3') ? 'dsg3' : has('plakin') ? 'plakin' : null;

  const spinRows = useMemo(() => [0, 1, 2].map((r) => {
    const off = r % 2 ? 18 : 0;
    const xs: number[] = [];
    for (let x = -18 + off; x < W; x += 36) xs.push(x);
    return { y: Y.spin + r * ROW, xs };
  }), []);
  const basXs = useMemo(() => { const a: number[] = []; for (let x = 0; x < W; x += 20) a.push(x); return a; }, []);
  const granXs = useMemo(() => { const a: number[] = []; for (let x = -10; x < W; x += 44) a.push(x); return a; }, []);

  return (
    <svg viewBox={`0 0 ${W} ${Y.end + 4}`} className="h-auto w-full" role="img" aria-label={`Skin cross-section showing ${d.name}: ${d.splitText} Target: ${d.agText}.`}>
      {/* blister cavity */}
      <rect x={0} y={plane - LIFT} width={W} height={LIFT} fill="hsl(200 85% 60% / .28)" />
      {d.neutrophils && [40, 130, 220, 310].map((x) => (
        <g key={x} fill="hsl(200 30% 35% / .8)">
          <circle cx={x} cy={plane - 8} r={2} /><circle cx={x + 3} cy={plane - 6} r={2} /><circle cx={x - 3} cy={plane - 5} r={1.8} />
        </g>
      ))}
      <text x={W - 4} y={plane - 4} fontSize={9.5} textAnchor="end" fill="hsl(200 85% 45%)" fontWeight={700}>blister</text>

      {/* dermis + anchoring fibrils (layer 6) */}
      {g(6, (
        <>
          <rect x={0} y={Y.derm - 11} width={W} height={Y.end - Y.derm + 11} fill="hsl(330 40% 75% / .22)" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M0 ${Y.derm + 12 + i * 13} q 30 -6 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0`} fill="none" stroke="hsl(330 45% 60% / .45)" strokeWidth={1.4} />
          ))}
          <path d={`M150 ${Y.end} v -48 a 8 8 0 0 1 16 0 v 48`} fill="none" stroke="hsl(0 75% 55% / .7)" strokeWidth={2.2} />
          {[70, 260].map((x) => <ellipse key={x} cx={x} cy={Y.derm + 40} rx={7} ry={2.5} fill="hsl(260 35% 45% / .6)" />)}
          {basXs.map((x) => (
            <path key={x} d={`M${x + 5} ${Y.fib} q 5 12 10 0`} fill="none" stroke={has('col7') ? COL.col7 : 'currentColor'} className={has('col7') ? undefined : 'text-muted-foreground'} strokeWidth={has('col7') ? 1.8 : 0.9} opacity={has('col7') ? 1 : 0.6} />
          ))}
          {has('tg3') && [40, 130, 220, 310].map((x) => (
            <g key={x} fill={COL.tg3}>{[0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx={x - 8 + (k % 3) * 8} cy={Y.derm - 4 + Math.floor(k / 3) * 6} r={1.8} />)}</g>
          ))}
          <text x={4} y={Y.end - 4} fontSize={9.5} fill="currentColor" className="text-muted-foreground">papillary dermis</text>
        </>
      ))}
      {/* lamina densa (5) */}
      {g(5, <rect x={0} y={Y.dens} width={W} height={3} fill="currentColor" className="text-foreground" opacity={0.75} />)}
      {/* lamina lucida (4) */}
      {g(4, <rect x={0} y={Y.luc} width={W} height={4} fill={has('lad1') ? COL.lad1 : 'hsl(200 30% 90% / .7)'} opacity={has('lad1') ? 0.85 : 1} />)}
      {/* basal layer (3) with hemidesmosomes */}
      {g(3, (
        <>
          {basXs.map((x, i) => (
            <g key={x}>
              <rect x={x + 1} y={Y.bas} width={18} height={23} rx={4} fill={cellFill} stroke="hsl(20 40% 55% / .6)" strokeWidth={0.6} />
              <ellipse cx={x + 10} cy={Y.bas + 11} rx={4} ry={necro ? 3 : 6} fill={nucFill} />
              {pnp && i % 3 === 0 && <circle cx={x + 10} cy={Y.bas + 20} r={2.6} fill="hsl(0 0% 100% / .85)" />}
              {desmo(x, Y.bas + 8, dsgLower, lowerAg, 'a')}
              <rect x={x + 5} y={Y.bas + 21} width={10} height={2} fill={has('bp230') ? COL.bp230 : 'currentColor'} className={has('bp230') ? undefined : 'text-muted-foreground'} opacity={has('bp230') ? 1 : 0.6} />
              {[x + 7, x + 13].map((hx) => (
                <line key={hx} x1={hx} x2={hx} y1={Y.bas + 23} y2={Y.luc + 4} stroke={has('bp180') || has('lad1') ? COL.bp180 : 'currentColor'} className={has('bp180') || has('lad1') ? undefined : 'text-muted-foreground'} strokeWidth={has('bp180') ? 1.6 : 0.8} />
              ))}
            </g>
          ))}
          <text x={4} y={Y.bas + 14} fontSize={9} fill="currentColor" fontWeight={600}>basale</text>
        </>
      ))}
      {/* spinous layer (2) */}
      {g(2, (
        <>
          {spinRows.map((r, ri) => r.xs.map((x) => (
            <g key={`${ri}-${x}`}>
              <rect x={x + 1.5} y={r.y + 1} width={33} height={ROW - 2} rx={6} fill={cellFill} stroke="hsl(20 40% 55% / .6)" strokeWidth={0.6} />
              <circle cx={x + 18} cy={r.y + ROW / 2} r={necro ? 2.5 : 4.5} fill={nucFill} />
              {desmo(x + 0.5, r.y + ROW / 2, ri < 1 ? dsgUpper : ri === 1 ? dsgUpper || dsgLower : dsgLower, ri < 1 ? upperAg : ri === 1 ? (upperAg ?? lowerAg) : lowerAg, 'd')}
            </g>
          )))}
          <text x={4} y={Y.spin + 36} fontSize={9} fill="currentColor" fontWeight={600}>spinosum</text>
        </>
      ))}
      {/* granular layer (1) */}
      {g(1, (
        <>
          {granXs.map((x) => (
            <g key={x}>
              <rect x={x + 1} y={Y.gran + 2} width={42} height={12} rx={6} fill={cellFill} stroke="hsl(20 40% 55% / .6)" strokeWidth={0.6} />
              <ellipse cx={x + 22} cy={Y.gran + 8} rx={5} ry={2} fill={nucFill} />
              {[8, 14, 30, 36].map((k) => <circle key={k} cx={x + k} cy={Y.gran + 8} r={1.3} fill="hsl(260 40% 30% / .8)" />)}
              {desmo(x + 0.5, Y.gran + 8, dsgUpper, upperAg, 'g')}
            </g>
          ))}
          <text x={4} y={Y.gran + 11} fontSize={9} fill="currentColor" fontWeight={600}>granulosum</text>
        </>
      ))}
      {/* stratum corneum (0) */}
      {g(0, (
        <>
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M0 ${Y.corn + 2 + i * 4} q 45 ${i % 2 ? 2 : -2} 90 0 t 90 0 t 90 0 t 90 0`} fill="none" stroke="hsl(15 55% 60% / .8)" strokeWidth={2.4} strokeLinecap="round" />
          ))}
          <text x={4} y={Y.corn - 2} fontSize={9} fill="currentColor" fontWeight={600}>corneum</text>
        </>
      ))}
      {/* BMZ labels on the right */}
      <text x={W - 4} y={Y.luc + 3.5} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">lamina lucida</text>
      <text x={W - 4} y={Y.dens + 9} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">lamina densa · anchoring fibrils</text>
    </svg>
  );
}

/* ───────────── direct immunofluorescence thumbnail (dark field, like the micrograph) */
function DifThumb({ dif }: { dif: Dif }) {
  const uid = useId().replace(/:/g, '');
  const green = 'hsl(120 100% 55%)';
  const bmz = 'M0 52 q 12 -8 24 0 t 24 0 t 24 0 t 24 0';
  return (
    <svg viewBox="0 0 96 72" className="h-[72px] w-24 shrink-0 rounded-md" role="img" aria-label={`Direct immunofluorescence: ${dif}`}>
      <defs>
        <filter id={`gl${uid}`}><feGaussianBlur stdDeviation="0.8" /></filter>
      </defs>
      <rect width={96} height={72} fill="#050805" />
      <path d={`${bmz} V72 H0Z`} fill="hsl(120 30% 12%)" />
      {(dif === 'ics' || dif === 'icsLinear') && (
        <g stroke={green} strokeWidth={0.9} fill="none" filter={`url(#gl${uid})`} opacity={0.95}>
          {[8, 20, 32, 44].map((y, r) => [0, 1, 2, 3, 4, 5].map((c) => (
            <rect key={`${r}${c}`} x={c * 16 + (r % 2 ? 8 : 0) - 8} y={y - 6} width={16} height={12} rx={3} />
          )))}
        </g>
      )}
      {(dif === 'linearIgG' || dif === 'linearIgA' || dif === 'icsLinear') && (
        <path d={bmz} fill="none" stroke={green} strokeWidth={dif === 'icsLinear' ? 1.2 : 2.4} filter={`url(#gl${uid})`} />
      )}
      {dif === 'granIgA' && [12, 36, 60, 84].map((x) => (
        <g key={x} fill={green} filter={`url(#gl${uid})`}>{[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={x - 4 + (k % 3) * 4} cy={57 + Math.floor(k / 3) * 4} r={1.4} />)}</g>
      ))}
      <text x={3} y={69} fontSize={6} fill="hsl(120 60% 70%)">{dif === 'linearIgA' || dif === 'granIgA' ? 'IgA' : dif === 'none' ? 'negative' : 'IgG/C3'}</text>
    </svg>
  );
}

/* ───────────── desmoglein compensation */
type Abs = 'dsg1' | 'dsg3' | 'both';
function Compensation() {
  const [abs, setAbs] = useState<Abs>('dsg3');
  const a1 = abs !== 'dsg3';
  const a3 = abs !== 'dsg1';
  const skin = dsgBlisterRow('skin', a1, a3);
  const muc = dsgBlisterRow('mucosa', a1, a3);
  const phen = abs === 'dsg1' ? 'Pemphigus foliaceus (and SSSS, where a toxin cleaves Dsg1)' : abs === 'dsg3' ? 'Mucosal-dominant pemphigus vulgaris' : 'Mucocutaneous pemphigus vulgaris';
  const where = (r: number) => (r < 0 ? 'no blister' : r >= 4 ? 'deep, suprabasal blister' : 'superficial blister');
  return (
    <div className="mt-5 rounded-xl border p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold">Desmoglein compensation</div>
        <Cite ids={['eb-kasperkiewicz2017', 'eb-stanley2006']} />
      </div>
      <Segmented<Abs> label="Autoantibodies present" value={abs} onChange={setAbs} options={[{ v: 'dsg1', l: 'Anti-Dsg1 only' }, { v: 'dsg3', l: 'Anti-Dsg3 only' }, { v: 'both', l: 'Both' }]} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <TissueCol name="Skin" tissue="skin" row={skin} a1={a1} a3={a3} />
        <TissueCol name="Mucosa" tissue="mucosa" row={muc} a1={a1} a3={a3} />
      </div>
      <div className="mt-3" aria-live="polite">
        <Verdict tone="info" title={phen}>Skin: {where(skin)}. Mucosa: {where(muc)}. Each tissue blisters only where the desmoglein left unblocked is too sparse to hold cells together: Dsg1 is spread through the epidermis but richest superficially, Dsg3 is basal and parabasal; in mucosa Dsg3 runs through the whole epithelium and Dsg1 is scant.</Verdict>
      </div>
    </div>
  );
}

function TissueCol({ name, tissue, row, a1, a3 }: { name: string; tissue: 'skin' | 'mucosa'; row: number; a1: boolean; a3: boolean }) {
  const p = DSG_PROFILE[tissue];
  const rh = 14;
  return (
    <div className="min-w-0">
      <div className="mb-1 text-center text-sm font-medium">{name}</div>
      <svg viewBox="0 0 120 108" className="h-auto w-full" role="img" aria-label={`${name}: ${row < 0 ? 'no blister' : 'blister'}`}>
        {p.dsg1.map((v, i) => {
          const y = 4 + i * rh + (row >= 0 && i > row ? 6 : 0);
          const roofShift = row >= 0 && i <= row ? -2 : 0;
          return (
            <g key={i} style={{ transform: `translateY(${roofShift}px)`, transition: 'transform .5s' }}>
              <rect x={30} y={y} width={60} height={rh - 2} rx={3} fill="hsl(20 70% 80% / .5)" stroke="hsl(20 40% 55% / .5)" strokeWidth={0.5} />
              <rect x={4} y={y} width={22} height={rh - 2} rx={2} fill={COL.dsg1} opacity={a1 ? 0.12 : 0.15 + 0.85 * v} />
              <rect x={94} y={y} width={22} height={rh - 2} rx={2} fill={COL.dsg3} opacity={a3 ? 0.12 : 0.15 + 0.85 * p.dsg3[i]} />
              {a1 && v > 0.05 && <line x1={6} x2={24} y1={y + rh - 3} y2={y + 1} stroke="currentColor" className="text-muted-foreground" strokeWidth={0.8} />}
              {a3 && p.dsg3[i] > 0.05 && <line x1={96} x2={114} y1={y + rh - 3} y2={y + 1} stroke="currentColor" className="text-muted-foreground" strokeWidth={0.8} />}
            </g>
          );
        })}
        {row >= 0 && <rect x={30} y={4 + (row + 1) * rh - 2} width={60} height={6} rx={2} fill="hsl(200 85% 60% / .5)" />}
        <text x={15} y={105} fontSize={9.5} textAnchor="middle" fill="currentColor">Dsg1</text>
        <text x={105} y={105} fontSize={9.5} textAnchor="middle" fill="currentColor">Dsg3</text>
        <text x={60} y={105} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">basal ↓</text>
      </svg>
    </div>
  );
}
