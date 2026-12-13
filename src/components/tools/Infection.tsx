/* eslint-disable react-refresh/only-export-components -- the tool registry lives with its components by design */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Segmented, Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import {
  WINDOWS, windowState, type WindowKey, npepTimely, tstPositive, inh3hp, rpt3hp, rif4r, pzaHpmz,
  csfSerumRatio, curb65Items, CURB65_MORTALITY, severeCap, amoxPedsDose, bpgChildUnits,
  dilutionSteps, fourfoldDecline, dukeClassify, dukeMajors,
} from '@/lib/clinical/infection';

/* ───────────── small shared bits */
const c = (h: number, a = 1, l = 50) => `hsl(${h} 70% ${l}% / ${a})`;
function Box({ title, children, hue, className }: { title?: string; children: ReactNode; hue?: number; className?: string }) {
  return (
    <div className={cn('rounded-xl border p-3 text-sm', className)} style={hue !== undefined ? { borderColor: c(hue, 0.5), background: c(hue, 0.07) } : undefined}>
      {title && <div className="mb-1 font-semibold">{title}</div>}
      {children}
    </div>
  );
}
function Lines({ items }: { items: ReactNode[] }) {
  return <ul className="list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}
function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div>
      <div className="mb-1 text-sm font-medium">{label}</div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}
            className={cn('rounded-full border px-3 py-1 text-xs font-medium transition sm:text-sm', value === o.v ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}
function Presets({ items }: { items: { label: string; apply: () => void }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">Try:</span>
      {items.map((p) => (
        <button key={p.label} type="button" onClick={p.apply} className="rounded-full bg-muted px-2.5 py-1 font-medium hover:bg-muted/70">{p.label}</button>
      ))}
    </div>
  );
}
const fmt = (n: number) => n.toLocaleString('en-US');

/* ═════════════ 1. HIV testing: window periods + CDC lab algorithm */
const WIN_ROWS: { k: WindowKey; label: string; hue: number }[] = [
  { k: 'nat', label: 'NAT (HIV RNA)', hue: 280 },
  { k: 'agabLab', label: 'Lab Ag/Ab (vein)', hue: 205 },
  { k: 'agabRapid', label: 'Rapid Ag/Ab (finger)', hue: 170 },
  { k: 'antibody', label: 'Antibody-only', hue: 30 },
];
type S1 = 'nr' | 'r';
type S2 = 'hiv1' | 'hiv2' | 'both' | 'neg';
type S3 = 'r' | 'nr';
function hivAlgo(s1: S1, s2: S2, s3: S3): { tone: Tone; title: string; body: string; path: number } {
  if (s1 === 'nr') return { tone: 'ok', title: 'Nonreactive screen: no antigen or antibody detected', body: 'Negative for HIV-1/2 antibodies and p24 antigen. If the exposure was inside the window (lab Ag/Ab usually detects by day 45), repeat after the window, or send a NAT now if acute HIV is suspected.', path: 1 };
  if (s2 === 'hiv1') return { tone: 'stop', title: 'HIV-1 infection', body: 'Reactive Ag/Ab plus HIV-1 antibodies on the differentiation assay. Link to care the same day, send CD4, HIV RNA, genotype and HBV serology, and offer ART immediately (DHHS: start as soon as possible after diagnosis).', path: 2 };
  if (s2 === 'hiv2') return { tone: 'stop', title: 'HIV-2 infection', body: 'Reactive Ag/Ab plus HIV-2 antibodies. HIV-2 needs HIV-2-specific RNA testing and an HIV specialist; drug susceptibility differs from HIV-1.', path: 2 };
  if (s2 === 'both') return { tone: 'warn', title: 'HIV antibodies, type undifferentiated', body: 'Reactive for both: cross-reactivity is common and dual infection is rare. Resolve with a NAT that differentiates HIV-1 from HIV-2 RNA (the cobas HIV-1/HIV-2 qualitative test is the only one that does).', path: 2 };
  if (s3 === 'r') return { tone: 'stop', title: 'Acute HIV infection', body: 'RNA without antibodies = acute (very early) infection. Viral load is very high and transmission risk peaks now: start ART promptly and notify partners.', path: 3 };
  return { tone: 'info', title: 'No laboratory evidence of HIV infection', body: 'The screen was reactive but differentiation and NAT are negative. CDC: if recent infection, PrEP use or a technical problem is suspected, do more testing before calling it negative.', path: 3 };
}
function HivTest() {
  const [day, setDay] = useState(16);
  const [s1, setS1] = useState<S1>('r');
  const [s2, setS2] = useState<S2>('neg');
  const [s3, setS3] = useState<S3>('r');
  const r = hivAlgo(s1, s2, s3);
  const X0 = 150, W = 470, MAX = 90;
  const x = (d: number) => X0 + (Math.min(d, MAX) / MAX) * W;
  const stateTxt = ['too early: a negative means nothing', 'may detect: a negative is not final', 'past usual window: a negative is reliable'];
  return (
    <Frame id="hiv-test" title="HIV test reader" sub="Window periods and the CDC laboratory algorithm" src={['in-cdc-window', 'in-cdc-hiv-algo', 'in-cdc-nat-update']}>
      <Slider label="Days since exposure" value={day} min={0} max={90} unit=" d" onChange={setDay} accent="hsl(280 70% 50%)" />
      <svg viewBox="0 0 640 190" className="mt-2 h-auto w-full" role="img" aria-label="Window periods by test type">
        {[0, 10, 18, 23, 33, 45, 60, 90].map((d) => (
          <g key={d}>
            <line x1={x(d)} x2={x(d)} y1={18} y2={160} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.2} />
            <text x={x(d)} y={176} textAnchor="middle" fontSize={11} fill="currentColor" className="text-muted-foreground">{d}</text>
          </g>
        ))}
        <text x={x(45)} y={189} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">days after exposure</text>
        {WIN_ROWS.map((t, i) => {
          const [lo, hi] = WINDOWS[t.k];
          const y = 24 + i * 34;
          const st = windowState(t.k, day);
          return (
            <g key={t.k}>
              <text x={4} y={y + 15} fontSize={12} fill="currentColor" fontWeight={600}>{t.label}</text>
              <rect x={x(0)} y={y} width={x(lo) - x(0)} height={22} rx={4} fill={c(0, 0.15)} />
              <rect x={x(lo)} y={y} width={x(hi) - x(lo)} height={22} rx={4} fill={c(t.hue, 0.35)} />
              <rect x={x(hi)} y={y} width={x(MAX) - x(hi)} height={22} rx={4} fill={c(145, 0.25)} />
              <text x={x(lo) + 4} y={y + 15} fontSize={10} fill="currentColor">{lo}–{hi} d</text>
              <circle cx={x(day)} cy={y + 11} r={6} fill={st === 0 ? c(0) : st === 1 ? c(40) : c(145)} stroke="white" strokeWidth={1.5} />
            </g>
          );
        })}
        <line x1={x(day)} x2={x(day)} y1={14} y2={164} stroke="hsl(280 70% 50%)" strokeWidth={2} />
      </svg>
      <div className="grid gap-1 text-xs sm:grid-cols-2" aria-live="polite">
        {WIN_ROWS.map((t) => <div key={t.k}><b>{t.label}:</b> {stateTxt[windowState(t.k, day)]}</div>)}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Bars show CDC ranges: the test usually turns positive between the two numbers. After nPEP or with PrEP, the windows can lengthen; final testing after nPEP is at 12 weeks with Ag/Ab plus NAT.</p>

      <div className="mt-4 border-t pt-3">
        <div className="mb-2 font-semibold">Walk the laboratory algorithm</div>
        <Presets items={[
          { label: 'Acute HIV', apply: () => { setS1('r'); setS2('neg'); setS3('r'); setDay(16); } },
          { label: 'Established HIV-1', apply: () => { setS1('r'); setS2('hiv1'); setDay(90); } },
          { label: 'False-reactive screen', apply: () => { setS1('r'); setS2('neg'); setS3('nr'); } },
          { label: 'Negative screen', apply: () => { setS1('nr'); } },
        ]} />
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <Segmented label="1. Ag/Ab immunoassay" value={s1} onChange={setS1} options={[{ v: 'nr', l: 'Nonreactive' }, { v: 'r', l: 'Reactive' }]} />
          {s1 === 'r' && <Segmented label="2. HIV-1/2 differentiation" value={s2} onChange={setS2} options={[{ v: 'hiv1', l: 'HIV-1' }, { v: 'hiv2', l: 'HIV-2' }, { v: 'both', l: 'Both' }, { v: 'neg', l: 'Neg/indet' }]} />}
          {s1 === 'r' && s2 === 'neg' && <Segmented label="3. Diagnostic NAT" value={s3} onChange={setS3} options={[{ v: 'r', l: 'Reactive' }, { v: 'nr', l: 'Nonreactive' }]} />}
        </div>
        <svg viewBox="0 0 640 70" className="mt-3 h-auto w-full" aria-hidden>
          {['Ag/Ab screen', 'Differentiation', 'NAT'].map((t, i) => {
            const on = i < r.path;
            return (
              <g key={t}>
                <rect x={10 + i * 215} y={15} width={180} height={40} rx={10} fill={on ? c(280, 0.25) : 'transparent'} stroke={on ? c(280) : 'currentColor'} className={on ? '' : 'text-muted-foreground'} strokeOpacity={on ? 1 : 0.4} />
                <text x={100 + i * 215} y={40} textAnchor="middle" fontSize={13} fontWeight={600} fill="currentColor" opacity={on ? 1 : 0.5}>{t}</text>
                {i < 2 && <path d={`M${192 + i * 215} 35 h20 l-6 -5 m6 5 l-6 5`} stroke={i + 1 < r.path ? c(280) : 'currentColor'} strokeOpacity={i + 1 < r.path ? 1 : 0.3} fill="none" strokeWidth={2} />}
              </g>
            );
          })}
        </svg>
        <Verdict tone={r.tone} title={r.title}>{r.body}</Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ 2. nPEP / PrEP */
const EXPOSURES = [
  { k: 'rai', l: 'Receptive anal', risk: 138, sub: true },
  { k: 'ids', l: 'Needle sharing', risk: 63, sub: true },
  { k: 'pct', l: 'Needlestick', risk: 23, sub: true },
  { k: 'iai', l: 'Insertive anal', risk: 11, sub: true },
  { k: 'rvi', l: 'Receptive vaginal', risk: 8, sub: true },
  { k: 'ivi', l: 'Insertive vaginal', risk: 4, sub: true },
  { k: 'oral', l: 'Oral sex', risk: 0.5, sub: false },
  { k: 'bite', l: 'Bite / spit', risk: 0, sub: false },
] as const;
type ExpK = (typeof EXPOSURES)[number]['k'];
type SrcK = 'hiv' | 'unk' | 'neg';
function PepPrep() {
  const [exp, setExp] = useState<ExpK>('rai');
  const [src, setSrc] = useState<SrcK>('hiv');
  const [hrs, setHrs] = useState(20);

  const res: { tone: Tone; title: string; body: ReactNode } = useMemo(() => {
    if (exp === 'bite') return { tone: 'ok', title: 'nPEP not recommended', body: 'Biting, spitting, thrown fluids and shared toys carry negligible risk. CDC: nPEP is not recommended when the exposure presents no substantial risk of transmission.' };
    if (src === 'neg') return { tone: 'ok', title: 'nPEP not indicated', body: 'Source known HIV-negative. Offer HIV, STI and pregnancy testing and discuss PrEP if exposures will recur.' };
    if (!npepTimely(hrs)) return { tone: 'warn', title: `${hrs} h: past the 72-hour limit`, body: 'nPEP is not started beyond 72 hours. Test now (Ag/Ab), repeat after the window period, screen for STIs, and offer PrEP if the risk continues.' };
    if (exp === 'oral') return { tone: 'info', title: 'Low risk: decide case by case', body: 'Oral sex carries low per-act risk. Weigh source viral status, blood or ulcers, and the person\'s wishes. If ongoing risk, PrEP is the better tool.' };
    if (src === 'unk') return { tone: 'warn', title: 'Source status unknown: case-by-case nPEP', body: 'Substantial-risk exposure with a source of unknown status. Offer nPEP when the source is likely to have HIV (higher-prevalence group); test the source if available and stop nPEP if the source tests negative.' };
    return { tone: 'stop', title: 'Start nPEP now', body: 'Substantial-risk exposure to a source with HIV within 72 hours. First dose as soon as possible, ideally within 24 h; do not wait for test results.' };
  }, [exp, src, hrs]);
  const start = res.title === 'Start nPEP now' || res.title.startsWith('Source status unknown');
  const max = 138;
  return (
    <Frame id="pep-prep" title="nPEP or PrEP?" sub="Exposure, source and hours since exposure → CDC 2025 nPEP; then PrEP options" src={['in-npep-2025', 'in-cdc-risk', 'in-prep-cdc', 'in-len-2025']}>
      <Presets items={[
        { label: 'Condomless receptive anal, partner with HIV, 20 h', apply: () => { setExp('rai'); setSrc('hiv'); setHrs(20); } },
        { label: 'Needlestick, unknown source, 6 h', apply: () => { setExp('pct'); setSrc('unk'); setHrs(6); } },
        { label: 'Vaginal sex, 96 h ago', apply: () => { setExp('rvi'); setSrc('hiv'); setHrs(96); } },
        { label: 'Bite', apply: () => { setExp('bite'); } },
      ]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Chips label="Exposure" value={exp} onChange={setExp} options={EXPOSURES.map((x) => ({ v: x.k, l: x.l }))} />
        <div className="space-y-3">
          <Segmented label="Source HIV status" value={src} onChange={setSrc} options={[{ v: 'hiv', l: 'Has HIV' }, { v: 'unk', l: 'Unknown' }, { v: 'neg', l: 'Negative' }]} />
          <Slider label="Hours since exposure" value={hrs} min={0} max={120} unit=" h" onChange={setHrs} accent={hrs > 72 ? 'hsl(0 70% 50%)' : 'hsl(145 70% 40%)'} hint="Limit 72 h; ideally start within 24 h" />
        </div>
      </div>
      <svg viewBox="0 0 640 150" className="mt-2 h-auto w-full" role="img" aria-label="Per-act HIV acquisition risk per 10,000 exposures">
        <text x={4} y={12} fontSize={11} fill="currentColor" className="text-muted-foreground">Per-act risk if the source has HIV (per 10,000 exposures, CDC)</text>
        {EXPOSURES.slice(0, 6).map((x, i) => {
          const w = (x.risk / max) * 420;
          const on = x.k === exp;
          return (
            <g key={x.k}>
              <text x={4} y={33 + i * 19} fontSize={11} fill="currentColor" fontWeight={on ? 700 : 400}>{x.l}</text>
              <rect x={130} y={22 + i * 19} width={Math.max(w, 2)} height={14} rx={3} fill={on ? c(0, 0.85) : c(0, 0.3)} />
              <text x={136 + w} y={33 + i * 19} fontSize={11} fill="currentColor">{x.risk}</text>
            </g>
          );
        })}
        <text x={4} y={144} fontSize={10} fill="currentColor" className="text-muted-foreground">Oral: low. Bite, spit, thrown fluids, sex toys: negligible. Transfusion: 9,250.</text>
      </svg>
      <Verdict tone={res.tone} title={res.title}>{res.body}</Verdict>
      {start && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Box title="Preferred nPEP regimens (adults, adolescents), 28 days" hue={280}>
            <Lines items={[
              'Bictegravir/emtricitabine/tenofovir alafenamide, 1 tablet daily',
              'Dolutegravir 50 mg daily + (TAF or TDF) + (FTC or 3TC)',
              'Children ≥2 y: two NRTIs + a third agent, weight-based (CDC 2025 Table 5)',
              'If exposures will continue: move straight from nPEP to PrEP',
            ]} />
          </Box>
          <Box title="Testing schedule" hue={205}>
            <svg viewBox="0 0 300 70" className="h-auto w-full" aria-hidden>
              <line x1={10} x2={290} y1={30} y2={30} stroke="currentColor" strokeOpacity={0.4} />
              <rect x={10} y={22} width={(28 / 84) * 280} height={16} rx={3} fill={c(280, 0.35)} />
              <text x={14} y={34} fontSize={10} fill="currentColor">28 days of drug</text>
              {[{ d: 0, t: 'Day 0: Ag/Ab' }, { d: 35, t: 'Wk 4–6: Ag/Ab + NAT' }, { d: 84, t: 'Wk 12: Ag/Ab + NAT' }].map((m, i) => (
                <g key={m.t}>
                  <circle cx={10 + (m.d / 84) * 280} cy={30} r={5} fill={c(205)} />
                  <text x={10 + (m.d / 84) * 280} y={58} fontSize={9.5} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fill="currentColor">{m.t}</text>
                </g>
              ))}
            </svg>
            <p className="text-xs text-muted-foreground">The 4–6 week test can be skipped if nPEP started within 24 h, no doses were missed and PrEP is not starting.</p>
          </Box>
        </div>
      )}
      <div className="mt-4 border-t pt-3">
        <div className="mb-2 font-semibold">PrEP options (CDC)</div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Box title="F/TDF daily (oral)" hue={145}><Lines items={['Everyone with sexual or injection risk', 'eCrCl >60 mL/min', 'HIV Ag/Ab + RNA at least every 3 months']} /></Box>
          <Box title="F/TAF daily (oral)" hue={170}><Lines items={['Sexual exposure EXCEPT receptive vaginal sex', 'eCrCl ≥30 mL/min', 'HIV Ag/Ab + RNA at least every 3 months']} /></Box>
          <Box title="2-1-1 on-demand F/TDF" hue={60}><Lines items={['Off-label; not FDA-approved, not CDC-recommended', 'Adult MSM with infrequent, plannable sex only', 'Not for adolescents']} /></Box>
          <Box title="Cabotegravir LA (Apretude)" hue={205}><Lines items={['600 mg (3 mL) IM gluteal; 2nd dose 1 month later, then every 2 months', '≥35 kg; first choice if eCrCl <30', 'HIV Ag/Ab + RNA at least every 2 months']} /></Box>
          <Box title="Lenacapavir (Yeztugo) twice yearly" hue={280}><Lines items={['FDA approved 18 June 2025; CDC strong recommendation 2025', 'Day 1: 927 mg SC (2 × 1.5 mL) + 600 mg PO; day 2: 600 mg PO; then 927 mg SC every 6 months (±2 weeks)', '≥35 kg; Ag/Ab within 7 days before start and at each injection']} /></Box>
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════ 3. TST reader */
const TST_GROUPS: { k: string; l: string; cut: 5 | 10 | 15 }[] = [
  { k: 'hiv', l: 'Person with HIV', cut: 5 },
  { k: 'contact', l: 'Recent contact of infectious TB', cut: 5 },
  { k: 'cxr', l: 'CXR with old healed TB', cut: 5 },
  { k: 'tx', l: 'Organ transplant', cut: 5 },
  { k: 'immuno', l: 'Prednisone ≥15 mg/day or TNF-α inhibitor', cut: 5 },
  { k: 'born', l: 'Born in a high-burden country', cut: 10 },
  { k: 'drug', l: 'Misuses drugs or alcohol', cut: 10 },
  { k: 'cong', l: 'Lives/works in congregate setting', cut: 10 },
  { k: 'lab', l: 'Mycobacteriology lab worker', cut: 10 },
  { k: 'med', l: 'Diabetes, silicosis, severe CKD, some cancers', cut: 10 },
  { k: 'lbw', l: 'Weight <90% of ideal', cut: 10 },
  { k: 'child', l: 'Child <5 y', cut: 10 },
  { k: 'none', l: 'No known risk factor', cut: 15 },
];
function Tst() {
  const [mm, setMm] = useState(12);
  const [g, setG] = useState('born');
  const grp = TST_GROUPS.find((x) => x.k === g)!;
  const pos = tstPositive(mm, grp.cut);
  const px = (v: number) => 40 + v * 22;
  return (
    <Frame id="tst" title="TST reader" sub="Measure induration (not redness) at 48–72 h, then apply the risk-group cut-off" src={['in-cdc-tst']}>
      <div className="grid gap-4 md:grid-cols-[1fr_1.1fr]">
        <div className="space-y-3">
          <Slider label="Induration (transverse diameter)" value={mm} min={0} max={25} unit=" mm" onChange={setMm} accent="hsl(15 70% 50%)" />
          <Chips label="Risk group" value={g} onChange={setG} options={TST_GROUPS.map((x) => ({ v: x.k, l: `${x.l} (≥${x.cut})` }))} />
        </div>
        <div>
          <svg viewBox="0 0 640 230" className="h-auto w-full" role="img" aria-label={`Induration ${mm} millimeters against cut-off ${grp.cut}`}>
            <rect x={20} y={10} width={600} height={140} rx={70} fill="hsl(28 45% 70% / .35)" />
            <ellipse cx={330} cy={80} rx={Math.max(mm * 11, 2) + 22} ry={Math.max(mm * 9, 2) + 18} fill="hsl(0 70% 60% / .15)" />
            <ellipse cx={330} cy={80} rx={Math.max(mm * 11, 2)} ry={Math.max(mm * 9, 2)} fill="hsl(15 70% 50% / .45)" stroke="hsl(15 70% 40%)" strokeDasharray="4 3" />
            <text x={330} y={84} textAnchor="middle" fontSize={13} fontWeight={700} fill="currentColor">{mm} mm</text>
            <text x={600} y={140} textAnchor="end" fontSize={10} fill="currentColor" className="text-muted-foreground">pale ring = erythema (do not measure)</text>
            {Array.from({ length: 26 }, (_, i) => (
              <g key={i}>
                <line x1={px(i)} x2={px(i)} y1={170} y2={i % 5 === 0 ? 186 : 178} stroke="currentColor" />
                {i % 5 === 0 && <text x={px(i)} y={200} textAnchor="middle" fontSize={11} fill="currentColor">{i}</text>}
              </g>
            ))}
            <line x1={px(0)} x2={px(25)} y1={170} y2={170} stroke="currentColor" />
            <rect x={px(0)} y={160} width={px(Math.min(mm, 25)) - px(0)} height={8} rx={2} fill={pos ? c(0, 0.8) : c(145, 0.7)} />
            {[5, 10, 15].map((cu) => (
              <g key={cu}>
                <line x1={px(cu)} x2={px(cu)} y1={152} y2={206} stroke={cu === grp.cut ? c(0) : 'currentColor'} strokeWidth={cu === grp.cut ? 3 : 1} strokeOpacity={cu === grp.cut ? 1 : 0.3} />
                <text x={px(cu)} y={222} textAnchor="middle" fontSize={11} fontWeight={cu === grp.cut ? 700 : 400} fill="currentColor">≥{cu}</text>
              </g>
            ))}
          </svg>
          <Verdict tone={pos ? 'stop' : 'ok'} title={pos ? `Positive: ${mm} mm ≥ ${grp.cut} mm` : `Negative: ${mm} mm < ${grp.cut} mm`}>
            {grp.l}: CDC cut-off ≥{grp.cut} mm. {pos
              ? 'Next: ask about symptoms and get a chest radiograph to exclude TB disease. Normal CXR and no symptoms = TB infection (LTBI): offer a short rifamycin regimen.'
              : mm >= 5 ? 'Below this group\'s cut-off. The same reading would be positive in a higher-risk group, so the history decides.' : 'No further testing unless there is a new exposure or new symptoms.'}
          </Verdict>
        </div>
      </div>
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <Box title="IGRA first" hue={205}>CDC prefers TB blood tests (IGRA) in most cases; TST is acceptable when IGRA is unavailable or costly. CDC lists TST as the method for children &lt;5 y; some experts use IGRA younger.</Box>
        <Box title="BCG caveat" hue={40}>No reliable way to tell a BCG reaction from TB infection: read the TST as if unvaccinated, or use an IGRA, which BCG does not affect.</Box>
        <Box title="Two-step testing" hue={145}>For baseline testing of people retested periodically (e.g., health workers): if the first is negative, repeat in 1–3 weeks to catch a boosted reaction.</Box>
      </div>
    </Frame>
  );
}

/* ═════════════ 4. LTBI regimen chooser with dose calendar */
type HivK = 'none' | 'ok' | 'interact';
type RegK = '3HP' | '4R' | '3HR' | '6H' | '9H';
const REG_META: Record<RegK, { doses: number; weekly: boolean; months: number; hue: number }> = {
  '3HP': { doses: 12, weekly: true, months: 3, hue: 280 },
  '4R': { doses: 120, weekly: false, months: 4, hue: 15 },
  '3HR': { doses: 90, weekly: false, months: 3, hue: 205 },
  '6H': { doses: 180, weekly: false, months: 6, hue: 60 },
  '9H': { doses: 270, weekly: false, months: 9, hue: 100 },
};
function Ltbi() {
  const [age, setAge] = useState(34);
  const [kg, setKg] = useState(68);
  const [preg, setPreg] = useState(false);
  const [hiv, setHiv] = useState<HivK>('none');
  const [liver, setLiver] = useState(false);
  const [inhR, setInhR] = useState(false);
  const [rifR, setRifR] = useState(false);
  const [taken, setTaken] = useState(0);
  const adult = age >= 18;
  const plan = useMemo((): { tone: Tone; pick: RegK | null; title: string; why: string[] } => {
    if (rifR) return { tone: 'stop', pick: null, title: 'Contact of rifampin-resistant TB: expert consultation', why: ['3HP, 4R and 3HR rely on rifamycins; CDC does not recommend 3HP for presumed isoniazid- or rifampin-resistant infection.', 'Choose the regimen with a TB expert or the health department.'] };
    if (inhR) return { tone: 'ok', pick: '4R', title: '4R: 4 months of daily rifampin', why: ['Contact of an isoniazid-resistant case: CDC recommends 4R.', 'Isoniazid-containing regimens (3HP, 3HR, 6H/9H) would leave the strain untreated.'] };
    if (preg) return { tone: 'warn', pick: null, title: 'Pregnancy: 3HP is not recommended', why: ['CDC: 3HP is not for pregnant people or those planning pregnancy during the 3 months.', 'CDC\'s table does not address the other regimens in pregnancy: decide with a TB expert (urgency rises with HIV or recent contact).'] };
    if (hiv === 'interact') return { tone: 'warn', pick: '6H', title: 'Rifamycin interactions: isoniazid (6H or 9H) or 3HR if the ART allows', why: ['3HP is only for ART with acceptable rifapentine interactions; 4R is not for some ART combinations.', 'Check the specific ART in a drug-interaction checker; 6H/9H have no rifamycin interaction.'] };
    if (age < 2) return { tone: 'ok', pick: '4R', title: '4R (or 3HR): child under 2 years', why: ['3HP is recommended only from age 2 years.', 'Rifampin 15–20 mg/kg daily, max 600 mg.'] };
    return { tone: 'ok', pick: '3HP', title: '3HP: 12 weekly doses of isoniazid + rifapentine', why: ['Preferred short-course regimen (CDC/NTCA 2020), age ≥2 y.', 'PREVENT TB: completion 82.1% vs 69.0% with 9H; drug-related hepatotoxicity 0.4% vs 2.7%.', liver ? 'Liver disease: rifamycin-based short courses caused fewer hepatotoxic events than 9H; monitor LFTs closely.' : 'Alternative preferred options: 4R or 3HR.', hiv === 'ok' ? 'HIV: allowed with ART that has acceptable rifapentine interactions.' : 'Rifamycins lower hormonal contraceptive levels: add a barrier method.'] };
  }, [rifR, inhR, preg, hiv, age, liver]);
  const dose: Record<RegK, string> = {
    '3HP': age < 2 ? 'Not under 2 y' : `INH ${inh3hp(kg, age)} mg + rifapentine ${rpt3hp(kg) || '—'} mg once weekly`,
    '4R': `Rifampin ${rif4r(kg, age)} mg daily (${adult ? '10' : '15–20'} mg/kg, max 600)`,
    '3HR': `INH ${Math.min(300, Math.round((adult ? 5 : 10) * kg))} mg + rifampin ${rif4r(kg, age)} mg daily`,
    '6H': `INH ${Math.min(300, Math.round((adult ? 5 : 10) * kg))} mg daily (+ pyridoxine)`,
    '9H': `INH ${Math.min(300, Math.round((adult ? 5 : 10) * kg))} mg daily (+ pyridoxine)`,
  };
  const show = plan.pick ?? '4R';
  const meta = REG_META[show];
  const cols = meta.weekly ? 12 : 30;
  const rows = Math.ceil(meta.doses / cols);
  const pct = Math.round((Math.min(taken, meta.doses) / meta.doses) * 100);
  return (
    <Frame id="ltbi" title="LTBI regimen chooser" sub="CDC/NTCA 2020: 3HP, 4R, 3HR preferred; 6H or 9H alternative" src={['in-cdc-ltbi', 'in-prevent-tb', 'in-menzies-4r']}>
      <Presets items={[
        { label: 'Adult, 68 kg', apply: () => { setAge(34); setKg(68); setPreg(false); setHiv('none'); setInhR(false); setRifR(false); } },
        { label: 'Toddler 18 mo, 11 kg', apply: () => { setAge(1.5); setKg(11); setPreg(false); setHiv('none'); } },
        { label: 'INH-resistant contact', apply: () => { setInhR(true); setRifR(false); } },
        { label: 'Pregnant', apply: () => { setPreg(true); setInhR(false); setRifR(false); } },
      ]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Age" value={age} min={0} max={85} step={0.5} unit=" y" onChange={setAge} />
          <Slider label="Weight" value={kg} min={5} max={120} unit=" kg" onChange={setKg} />
          <Segmented label="HIV" value={hiv} onChange={setHiv} options={[{ v: 'none', l: 'No HIV' }, { v: 'ok', l: 'ART OK with rifapentine' }, { v: 'interact', l: 'ART interacts' }]} />
        </div>
        <div className="space-y-2">
          <Toggle label="Pregnant" on={preg} onChange={setPreg} />
          <Toggle label="Chronic liver disease" on={liver} onChange={setLiver} />
          <Toggle label="Contact of isoniazid-resistant TB" on={inhR} onChange={setInhR} />
          <Toggle label="Contact of rifampin-resistant TB" on={rifR} onChange={setRifR} />
        </div>
      </div>
      <div className="mt-3"><Verdict tone={plan.tone} title={plan.title}><Lines items={plan.why} /></Verdict></div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {(Object.keys(REG_META) as RegK[]).map((k) => (
          <div key={k} className={cn('rounded-xl border p-2 text-xs', plan.pick === k && 'ring-2 ring-primary')} style={{ background: c(REG_META[k].hue, 0.08) }}>
            <div className="text-sm font-bold">{k} {k === '6H' || k === '9H' ? <span className="font-normal text-muted-foreground">alt.</span> : <span className="font-normal text-muted-foreground">pref.</span>}</div>
            <div>{REG_META[k].doses} doses / {REG_META[k].months} mo</div>
            <div className="mt-1 text-muted-foreground">{dose[k]}</div>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="font-semibold">Dose calendar: {show} ({meta.doses} {meta.weekly ? 'weekly' : 'daily'} doses)</span>
          <span className="tabular-nums">{Math.min(taken, meta.doses)} taken · {pct}%</span>
        </div>
        <svg viewBox={`0 0 ${cols * 20 + 4} ${rows * 20 + 4}`} className="h-auto w-full max-w-xl" role="img" aria-label={`${meta.doses} dose calendar`}>
          {Array.from({ length: meta.doses }, (_, i) => (
            <circle key={i} cx={12 + (i % cols) * 20} cy={12 + Math.floor(i / cols) * 20} r={meta.weekly ? 8 : 6.5} fill={i < taken ? c(meta.hue, 0.9) : c(meta.hue, 0.15)} stroke={c(meta.hue, 0.6)} />
          ))}
        </svg>
        <div className="mt-1 flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => setTaken((t) => Math.min(meta.doses, t + (meta.weekly ? 1 : 7)))}>+ {meta.weekly ? '1 week' : '7 days'}</Button>
          <Button variant="ghost" onClick={() => setTaken(0)}><RotateCcw className="h-4 w-4" /> Reset</Button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Completion = all doses within the allowed time. 4R had 15.1 percentage points higher completion than 9H in adults (Menzies 2018).</p>
      </div>
    </Frame>
  );
}

/* ═════════════ 5. TB disease regimen timelines */
function TbRegimen() {
  const [age, setAge] = useState(35);
  const [kg, setKg] = useState(62);
  const [preg, setPreg] = useState(false);
  const [cd4, setCd4] = useState<'none' | 'hi' | 'lo'>('none');
  const [extra, setExtra] = useState(false);
  const [severe, setSevere] = useState(false);
  const [cav, setCav] = useState(false);
  const [rr, setRr] = useState(false);
  const [fqr, setFqr] = useState(false);
  const elig = {
    ripe: rr ? 'Rifampin resistance: not effective' : '',
    hpmz: [age < 12 && 'age <12 y', kg < 40 && 'weight <40 kg', preg && 'pregnant/breastfeeding', extra && 'extrapulmonary TB', cd4 === 'lo' && 'HIV with CD4 <100', rr && 'rifampin resistance', fqr && 'fluoroquinolone resistance'].filter(Boolean).join(', '),
    peds: [(age < 0.25 || age > 16) && 'age outside 3 mo–16 y', severe && 'severe disease', rr && 'rifampin resistance'].filter(Boolean).join(', '),
    bpalm: [!rr && 'drug-susceptible TB (not needed)', age < 14 && 'age <14 y'].filter(Boolean).join(', '),
  };
  const ripeCont = cav ? 31 : 18;
  const bars: { k: string; name: string; phases: { w: number; label: string; hue: number }[]; why: string; src: string[] }[] = [
    { k: 'ripe', name: cav ? '2HRZE/7HR (extended)' : '2HRZE/4HR (standard)', phases: [{ w: 8, label: 'INH RIF PZA EMB', hue: 0 }, { w: ripeCont, label: 'INH RIF', hue: 25 }], why: elig.ripe || (cav ? 'Cavitation on the first CXR plus a positive 2-month culture: continuation phase extends to 7 months (9 months total).' : 'Default for all ages and settings; ethambutol can stop once susceptibility to INH and RIF is known.'), src: ['in-ats-tb-2016'] },
    { k: 'hpmz', name: '2HPZM/2HPM (4-month)', phases: [{ w: 8, label: 'INH RPT PZA MOX', hue: 280 }, { w: 9, label: 'INH RPT MOX', hue: 300 }], why: elig.hpmz ? `Not eligible: ${elig.hpmz}.` : `Eligible: ≥12 y, ≥40 kg, pulmonary, drug-susceptible. Rifapentine 1,200 mg + moxifloxacin 400 mg + INH 300 mg (+ B6) daily; PZA ${pzaHpmz(kg) || '—'} mg in the first 8 weeks. 119 doses within 17 weeks.`, src: ['in-cdc-hpmz', 'in-ats-tb-2025'] },
    { k: 'peds', name: '2HRZ(E)/2HR (children, nonsevere)', phases: [{ w: 8, label: 'INH RIF PZA ± EMB', hue: 145 }, { w: 8, label: 'INH RIF', hue: 170 }], why: elig.peds ? `Not eligible: ${elig.peds}.` : 'Eligible: 3 months–16 years with nonsevere TB (peripheral or intrathoracic nodes without airway obstruction, uncomplicated pleural effusion, or paucibacillary noncavitary disease in one lobe without miliary pattern).', src: ['in-ats-tb-2025'] },
    { k: 'bpalm', name: fqr ? 'BPaL (FQ-resistant)' : 'BPaLM (rifampin-resistant)', phases: [{ w: 26, label: fqr ? 'Bedaquiline Pretomanid Linezolid' : 'Bedaquiline Pretomanid Linezolid Moxifloxacin', hue: 210 }], why: elig.bpalm ? `Not indicated: ${elig.bpalm}.` : '6 months (26 weeks) for rifampin-resistant pulmonary TB, age ≥14 y; linezolid 600 mg daily throughout.', src: ['in-ats-tb-2025'] },
  ];
  const MAXW = 40, X0 = 150, W = 470;
  const xw = (w: number) => X0 + (w / MAXW) * W;
  return (
    <Frame id="tb-regimen" title="TB disease regimens on one timeline" sub="Intensive vs continuation phase, eligibility and monitoring" src={['in-ats-tb-2016', 'in-cdc-hpmz', 'in-ats-tb-2025']}>
      <Presets items={[
        { label: 'Adult, cavitary, culture + at 2 mo', apply: () => { setAge(35); setKg(62); setCav(true); setRr(false); setPreg(false); setExtra(false); } },
        { label: 'Child 6 y, hilar nodes', apply: () => { setAge(6); setKg(20); setSevere(false); setRr(false); setCav(false); } },
        { label: 'Adolescent 15 y, 52 kg', apply: () => { setAge(15); setKg(52); setRr(false); setCav(false); setPreg(false); } },
        { label: 'Rifampin-resistant adult', apply: () => { setAge(40); setKg(60); setRr(true); setFqr(false); } },
      ]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Age" value={age} min={0} max={85} step={0.25} unit=" y" onChange={setAge} />
          <Slider label="Weight" value={kg} min={3} max={110} unit=" kg" onChange={setKg} />
          <Segmented label="HIV" value={cd4} onChange={setCd4} options={[{ v: 'none', l: 'No HIV' }, { v: 'hi', l: 'CD4 ≥100' }, { v: 'lo', l: 'CD4 <100' }]} />
        </div>
        <div className="grid grid-cols-1 gap-2">
          <Toggle label="Cavity on CXR + culture positive at 2 months" on={cav} onChange={setCav} />
          <Toggle label="Pregnant or breastfeeding" on={preg} onChange={setPreg} />
          <Toggle label="Extrapulmonary TB" on={extra} onChange={setExtra} />
          <Toggle label="Severe pediatric disease (cavity, miliary, CNS…)" on={severe} onChange={setSevere} />
          <Toggle label="Rifampin resistance" on={rr} onChange={setRr} />
          {rr && <Toggle label="Fluoroquinolone resistance" on={fqr} onChange={setFqr} />}
        </div>
      </div>
      <svg viewBox="0 0 640 250" className="mt-3 h-auto w-full" role="img" aria-label="Regimen timelines in weeks">
        {[0, 8, 17, 26, 36, 40].map((w) => (
          <g key={w}>
            <line x1={xw(w)} x2={xw(w)} y1={8} y2={205} stroke="currentColor" strokeOpacity={0.15} />
            <text x={xw(w)} y={218} textAnchor="middle" fontSize={11} fill="currentColor" className="text-muted-foreground">{w}</text>
          </g>
        ))}
        <text x={xw(20)} y={232} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">weeks</text>
        {bars.map((b, i) => {
          const ok = b.k === 'ripe' ? !elig.ripe : b.k === 'hpmz' ? !elig.hpmz : b.k === 'peds' ? !elig.peds : !elig.bpalm;
          let acc = 0;
          return (
            <g key={b.k} opacity={ok ? 1 : 0.3}>
              <text x={4} y={30 + i * 46} fontSize={11} fontWeight={700} fill="currentColor">{b.name.split(' (')[0]}</text>
              <text x={4} y={44 + i * 46} fontSize={9.5} fill="currentColor" className="text-muted-foreground">{ok ? 'eligible' : 'not eligible'}</text>
              {b.phases.map((p) => {
                const x1 = xw(acc); acc += p.w;
                const w = Math.min(xw(acc), xw(MAXW)) - x1;
                return (
                  <g key={p.label}>
                    <rect x={x1} y={20 + i * 46} width={w} height={26} rx={5} fill={c(p.hue, 0.55)} />
                    <text x={x1 + 5} y={37 + i * 46} fontSize={10} fill="currentColor">{w > 90 ? p.label : p.label.split(' ')[0] + '…'}</text>
                  </g>
                );
              })}
            </g>
          );
        })}
        <g>
          <polygon points={`${xw(8)},4 ${xw(8) - 5},-4 ${xw(8) + 5},-4`} transform="translate(0 10)" fill={c(0)} />
          <text x={xw(8) + 6} y={16} fontSize={9.5} fill="currentColor">2-mo sputum culture</text>
        </g>
        <text x={X0} y={246} fontSize={9.5} fill="currentColor" className="text-muted-foreground">Sputum smear + culture monthly until 2 consecutive negatives · EMB: baseline acuity + color vision, ask monthly · LFT baseline</text>
      </svg>
      <div className="mt-2 grid gap-2 sm:grid-cols-2" aria-live="polite">
        {bars.map((b) => (
          <Box key={b.k} title={b.name} hue={b.phases[0].hue}>{b.why} <Cite ids={b.src} /></Box>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Infectious pulmonary TB needs airborne isolation. Directly observed therapy is the recommended way to give treatment.</p>
    </Frame>
  );
}

/* ═════════════ 6. CSF interpreter */
type Pat = 'bact' | 'viral' | 'tb' | 'fungal';
const PATS: { k: Pat; l: string; hue: number; op: [number, number]; wbc: [number, number]; pmn: [number, number]; prot: [number, number]; ratio: [number, number] }[] = [
  { k: 'bact', l: 'Bacterial', hue: 0, op: [20, 50], wbc: [1000, 5000], pmn: [80, 95], prot: [100, 500], ratio: [0, 0.4] },
  { k: 'viral', l: 'Viral / HSV', hue: 205, op: [10, 25], wbc: [10, 1000], pmn: [0, 50], prot: [18, 100], ratio: [0.6, 1] },
  { k: 'tb', l: 'Tuberculous', hue: 40, op: [15, 40], wbc: [50, 500], pmn: [0, 50], prot: [100, 500], ratio: [0, 0.5] },
  { k: 'fungal', l: 'Cryptococcal', hue: 280, op: [25, 60], wbc: [0, 500], pmn: [0, 50], prot: [50, 300], ratio: [0, 0.5] },
];
type Gram = 'none' | 'gpdc' | 'gndc' | 'gpr' | 'gnr';
function Csf() {
  const [op, setOp] = useState(38);
  const [wbc, setWbc] = useState(2400);
  const [pmn, setPmn] = useState(90);
  const [prot, setProt] = useState(240);
  const [glu, setGlu] = useState(22);
  const [ser, setSer] = useState(110);
  const [gram, setGram] = useState<Gram>('gpdc');
  const [enceph, setEnceph] = useState(false);
  const ratio = csfSerumRatio(glu, ser);
  const vals = { op, wbc, pmn, prot, ratio };
  const scores = PATS.map((p) => {
    let s = 0;
    (['op', 'wbc', 'pmn', 'prot', 'ratio'] as const).forEach((k) => { const [lo, hi] = p[k]; if (vals[k] >= lo && vals[k] <= hi) s += 1; });
    if (gram !== 'none' && p.k === 'bact') s += 3;
    return { ...p, s };
  }).sort((a, b) => b.s - a.s);
  const best = scores[0];
  const gramTxt: Record<Gram, string> = { none: '', gpdc: 'Gram-positive diplococci → S. pneumoniae', gndc: 'Gram-negative diplococci → N. meningitidis', gpr: 'Gram-positive rods → Listeria', gnr: 'Gram-negative rods/coccobacilli → H. influenzae, E. coli' };
  const next: Record<Pat, string> = {
    bact: 'Vancomycin + ceftriaxone (± ampicillin by age/risk) now; dexamethasone with or before the first dose; continue dexamethasone only for pneumococcus. Droplet precautions until meningococcus is excluded.',
    viral: enceph ? 'Encephalopathy, seizures or focal signs: HSV encephalitis until proven otherwise. Acyclovir 10 mg/kg IV q8h now; CSF HSV PCR; MRI (temporal lobes). Repeat PCR at 3–7 days if negative but suspicion stays high.' : 'Enterovirus PCR, HSV PCR; supportive care. If the patient was pretreated with antibiotics, a partially treated bacterial meningitis can look like this: cover until cultures are back.',
    tb: 'Large-volume CSF for AFB smear, culture and NAAT; chest imaging; start 4-drug therapy without waiting (adjunctive corticosteroids for TB meningitis). In HIV, a short ART delay may be warranted.',
    fungal: 'Serum and CSF cryptococcal antigen, India ink, fungal culture. Opening pressure ≥25 cm: therapeutic LPs. Liposomal amphotericin B 3–4 mg/kg + flucytosine 25 mg/kg QID for 2 weeks; defer ART 4–6 weeks.',
  };
  const lanes: { k: keyof typeof vals; l: string; min: number; max: number; log?: boolean; unit: string }[] = [
    { k: 'op', l: 'Opening pressure', min: 0, max: 60, unit: 'cm H₂O' },
    { k: 'wbc', l: 'WBC', min: 1, max: 10000, log: true, unit: '/µL' },
    { k: 'pmn', l: 'Neutrophils', min: 0, max: 100, unit: '%' },
    { k: 'prot', l: 'Protein', min: 10, max: 1000, log: true, unit: 'mg/dL' },
    { k: 'ratio', l: 'CSF/serum glucose', min: 0, max: 1, unit: '' },
  ];
  const sx = (lane: (typeof lanes)[number], v: number) => {
    const t = lane.log ? (Math.log10(Math.max(v, lane.min)) - Math.log10(lane.min)) / (Math.log10(lane.max) - Math.log10(lane.min)) : (v - lane.min) / (lane.max - lane.min);
    return 150 + Math.max(0, Math.min(1, t)) * 470;
  };
  const preset = (o: number, w: number, p: number, pr: number, g: number, s: number, gr: Gram, e = false) => { setOp(o); setWbc(w); setPmn(p); setProt(pr); setGlu(g); setSer(s); setGram(gr); setEnceph(e); };
  return (
    <Frame id="csf" title="CSF interpreter" sub="Plot the tap against typical patterns" src={['in-idsa-menin', 'in-csf-aafp', 'in-csf-merck', 'in-idsa-enceph']}>
      <Presets items={[
        { label: 'Pneumococcal', apply: () => preset(38, 2400, 90, 240, 22, 110, 'gpdc') },
        { label: 'Enteroviral', apply: () => preset(18, 120, 20, 55, 62, 95, 'none') },
        { label: 'HSV encephalitis', apply: () => preset(20, 90, 10, 80, 65, 100, 'none', true) },
        { label: 'TB', apply: () => preset(26, 220, 25, 320, 28, 105, 'none') },
        { label: 'Cryptococcal (AIDS)', apply: () => preset(42, 20, 10, 90, 35, 100, 'none') },
      ]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Opening pressure" value={op} min={5} max={60} unit=" cm H₂O" onChange={setOp} />
        <Slider label="WBC" value={wbc} min={0} max={8000} step={10} unit=" /µL" onChange={setWbc} />
        <Slider label="Neutrophils" value={pmn} min={0} max={100} unit="%" onChange={setPmn} />
        <Slider label="Protein" value={prot} min={10} max={800} step={5} unit=" mg/dL" onChange={setProt} />
        <Slider label="CSF glucose" value={glu} min={0} max={120} unit=" mg/dL" onChange={setGlu} />
        <Slider label="Serum glucose" value={ser} min={50} max={300} unit=" mg/dL" onChange={setSer} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
        <Chips label="Gram stain" value={gram} onChange={setGram} options={[{ v: 'none', l: 'No organisms' }, { v: 'gpdc', l: 'GP diplococci' }, { v: 'gndc', l: 'GN diplococci' }, { v: 'gpr', l: 'GP rods' }, { v: 'gnr', l: 'GN rods' }]} />
        <Toggle label="Encephalopathy / focal signs" on={enceph} onChange={setEnceph} />
      </div>
      <svg viewBox="0 0 640 330" className="mt-3 h-auto w-full" role="img" aria-label="Patient values against typical ranges for each pattern">
        {lanes.map((ln, i) => {
          const y0 = 8 + i * 64;
          const v = vals[ln.k];
          return (
            <g key={ln.k}>
              <text x={4} y={y0 + 22} fontSize={12} fontWeight={600} fill="currentColor">{ln.l}</text>
              <text x={4} y={y0 + 38} fontSize={11} fill="currentColor" className="text-muted-foreground">{ln.k === 'ratio' ? ratio.toFixed(2) : fmt(v)} {ln.unit}</text>
              {PATS.map((p, j) => (
                <rect key={p.k} x={sx(ln, p[ln.k][0])} y={y0 + 4 + j * 12} width={Math.max(sx(ln, p[ln.k][1]) - sx(ln, p[ln.k][0]), 3)} height={9} rx={3} fill={c(p.hue, best.k === p.k ? 0.8 : 0.3)} />
              ))}
              <line x1={sx(ln, v)} x2={sx(ln, v)} y1={y0} y2={y0 + 54} stroke="currentColor" strokeWidth={2.5} />
              <text x={150} y={y0 + 62} fontSize={9} fill="currentColor" className="text-muted-foreground">{ln.min}</text>
              <text x={620} y={y0 + 62} fontSize={9} textAnchor="end" fill="currentColor" className="text-muted-foreground">{fmt(ln.max)}{ln.log ? ' (log)' : ''}</text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-3 text-xs">
        {PATS.map((p) => <span key={p.k} className="flex items-center gap-1"><span className="inline-block h-2.5 w-4 rounded" style={{ background: c(p.hue, 0.7) }} />{p.l} ({scores.find((s) => s.k === p.k)!.s})</span>)}
      </div>
      <div className="mt-3">
        <Verdict tone={best.k === 'bact' ? 'stop' : best.k === 'viral' && !enceph ? 'info' : 'warn'} title={`Best fit: ${best.k === 'viral' && enceph ? 'HSV encephalitis pattern' : best.l}${gram !== 'none' ? ` · ${gramTxt[gram]}` : ''}`}>
          Glucose ratio {ratio.toFixed(2)} ({ratio <= 0.4 ? '≤0.4: favors bacterial (80% sensitive, 98% specific in children >2 mo)' : ratio < 0.6 ? 'low' : 'normal, about two-thirds of serum'}). {next[best.k]}
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Bands are teaching ranges, not cut-offs: early viral meningitis can be neutrophil-predominant, antibiotics given before the tap blunt the bacterial pattern, and cryptococcal CSF in advanced HIV can be nearly acellular.</p>
    </Frame>
  );
}

/* ═════════════ 7. Meningitis empiric therapy */
type AgeG = 'neo' | 'inf' | 'adult' | 'old';
function MeninEmpiric() {
  const [ag, setAg] = useState<AgeG>('adult');
  const [kg, setKg] = useState(70);
  const [neoWk, setNeoWk] = useState<'0-7' | '8-28'>('0-7');
  const [immuno, setImmuno] = useState(false);
  const [basilar, setBasilar] = useState(false);
  const [neuro, setNeuro] = useState(false);
  const [shunt, setShunt] = useState(false);
  const [allergy, setAllergy] = useState(false);
  const [ct, setCt] = useState<Record<string, boolean>>({});
  const ped = ag === 'neo' || ag === 'inf';
  const mgkg = (perDay: number, q: number) => `${fmt(Math.round((perDay * kg) / (24 / q)))} mg q${q}h (${perDay} mg/kg/day)`;
  const drugs: { name: string; dose: string; why: string }[] = [];
  if (neuro || shunt) {
    drugs.push({ name: 'Vancomycin', dose: ped ? mgkg(60, 6) : '30–45 mg/kg/day q8–12h (trough 15–20)', why: 'S. aureus and coagulase-negative staphylococci' });
    drugs.push({ name: 'Cefepime or ceftazidime or meropenem', dose: ped ? `cefepime ${mgkg(150, 8)}` : 'cefepime 6 g/day q8h or meropenem 6 g/day q8h', why: 'Aerobic gram-negative bacilli including P. aeruginosa' });
    if (shunt && ped) drugs.push({ name: 'Note', dose: 'Shunt infection in children', why: 'Vancomycin alone is reasonable unless the Gram stain shows gram-negative bacilli' });
  } else if (ag === 'neo') {
    const amp = neoWk === '0-7' ? 150 : 200;
    drugs.push({ name: 'Ampicillin', dose: `${fmt(Math.round((amp * kg) / (neoWk === '0-7' ? 3 : 4)))} mg q${neoWk === '0-7' ? 8 : 6}h (${amp} mg/kg/day)`, why: 'GBS and Listeria' });
    drugs.push({ name: 'Cefotaxime (or gentamicin)', dose: neoWk === '0-7' ? '100–150 mg/kg/day q8–12h; gentamicin 5 mg/kg/day q12h' : '150–200 mg/kg/day q6–8h; gentamicin 7.5 mg/kg/day q8h', why: 'E. coli and other gram-negatives. US cefotaxime shortage: many units substitute cefepime or ceftazidime. Avoid ceftriaxone in neonates.' });
  } else {
    drugs.push({ name: 'Vancomycin', dose: ped ? mgkg(60, 6) : '30–45 mg/kg/day q8–12h (trough 15–20)', why: 'Penicillin- and cephalosporin-resistant pneumococcus' });
    drugs.push({ name: 'Ceftriaxone', dose: ped ? `${fmt(Math.min(2000, Math.round(50 * kg)))} mg q12h (100 mg/kg/day)` : '2 g q12h (4 g/day)', why: 'S. pneumoniae, N. meningitidis, H. influenzae' });
    if (ag === 'old' || immuno) drugs.push({ name: 'Ampicillin', dose: ped ? mgkg(300, 6) : '2 g q4h (12 g/day)', why: ag === 'old' ? '>50 years: Listeria' : 'Immunocompromised: Listeria' });
  }
  const ctItems = ['Immunocompromised (HIV, immunosuppressants, transplant)', 'History of CNS disease (mass, stroke, focal infection)', 'New seizure within 1 week', 'Papilledema', 'Abnormal level of consciousness', 'Focal neurologic deficit'];
  const needCt = ag !== 'neo' && ag !== 'inf' && ctItems.some((t) => ct[t]);
  const dex = ag === 'neo'
    ? 'Neonates: no data-based recommendation for dexamethasone.'
    : ag === 'inf'
      ? `Children: 0.15 mg/kg (${(0.15 * kg).toFixed(1)} mg) IV q6h × 2–4 days, 10–20 min before or with the first antibiotic dose (H. influenzae type b evidence; consider for pneumococcus).`
      : `Adults: 0.15 mg/kg (${(0.15 * kg).toFixed(1)} mg) IV q6h × 2–4 days, 10–20 min before or with the first antibiotic dose; continue only if pneumococcal (gram-positive diplococci, blood/CSF culture). Do not start after antibiotics have been given.`;
  return (
    <Frame id="menin-empiric" title="Bacterial meningitis: empiric therapy" sub="Age and risk → regimen, dexamethasone, CT-before-LP, contacts" src={['in-idsa-menin', 'in-acip-mening', 'in-cdc-cipro']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <Segmented label="Age" value={ag} onChange={(v) => { setAg(v); setKg(v === 'neo' ? 3.5 : v === 'inf' ? 10 : 70); }} options={[{ v: 'neo', l: '<1 mo' }, { v: 'inf', l: '1 mo–17 y' }, { v: 'adult', l: '18–50 y' }, { v: 'old', l: '>50 y' }]} />
          {ag === 'neo' && <Segmented label="Postnatal age" value={neoWk} onChange={setNeoWk} options={[{ v: '0-7', l: '0–7 days' }, { v: '8-28', l: '8–28 days' }]} />}
          <Slider label="Weight" value={kg} min={1} max={120} step={ped ? 0.5 : 1} unit=" kg" onChange={setKg} />
        </div>
        <div className="grid gap-2">
          <Toggle label="Immunocompromised" on={immuno} onChange={setImmuno} />
          <Toggle label="Basilar skull fracture" on={basilar} onChange={setBasilar} hint="Same as age-based: vancomycin + 3rd-gen cephalosporin" />
          <Toggle label="Penetrating trauma or post-neurosurgery" on={neuro} onChange={setNeuro} />
          <Toggle label="CSF shunt" on={shunt} onChange={setShunt} />
          <Toggle label="Severe β-lactam allergy" on={allergy} onChange={setAllergy} />
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        {drugs.map((d) => (
          <Box key={d.name} title={d.name} hue={205}><div className="font-medium">{d.dose}</div><div className="text-xs text-muted-foreground">{d.why}</div></Box>
        ))}
        {allergy && <Box title="Severe β-lactam allergy" hue={0}>Choose non-β-lactam alternatives with infectious diseases input; IDSA 2004 lists options, but they are not reproduced here because the table was not verified.</Box>}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div>
          <div className="mb-1 text-sm font-semibold">CT before LP? (adults; any one = yes)</div>
          <div className="space-y-1">
            {ctItems.map((t) => (
              <label key={t} className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={!!ct[t]} onChange={(e) => setCt({ ...ct, [t]: e.target.checked })} className="mt-1" />
                <span>{t}</span>
              </label>
            ))}
          </div>
          <svg viewBox="0 0 320 90" className="mt-2 h-auto w-full" aria-hidden>
            {(needCt ? ['Blood cultures', 'Dex + antibiotics', 'CT head', 'LP if safe'] : ['Blood cultures', 'LP now', 'Dex + antibiotics']).map((s, i, arr) => (
              <g key={s}>
                <rect x={4 + i * (316 / arr.length)} y={25} width={316 / arr.length - 14} height={40} rx={8} fill={c(needCt ? 40 : 145, 0.25)} stroke={c(needCt ? 40 : 145)} />
                <text x={4 + i * (316 / arr.length) + (316 / arr.length - 14) / 2} y={49} textAnchor="middle" fontSize={10.5} fill="currentColor">{s}</text>
              </g>
            ))}
            <text x={4} y={14} fontSize={10.5} fontWeight={700} fill="currentColor">{needCt ? 'Do not delay antibiotics for imaging' : 'No CT criteria: tap first, treat immediately after'}</text>
          </svg>
        </div>
        <div className="space-y-2">
          <Verdict tone="info" title="Dexamethasone">{dex}</Verdict>
          <Verdict tone="warn" title="Meningococcal contacts: chemoprophylaxis, ideally <24 h">
            Household, child-care, and anyone with direct oral-secretion contact in the 7 days before onset; staff who managed the airway. Rifampin 600 mg q12h × 2 days (≥1 mo: 10 mg/kg q12h; &lt;1 mo: 5 mg/kg q12h) · ceftriaxone 250 mg IM once (&lt;15 y: 125 mg) · ciprofloxacin 500 mg once, except where CDC's resistance trigger is met (≥2 resistant cases and ≥20% of cases in 12 months).
          </Verdict>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Duration: N. meningitidis or H. influenzae 7 d · S. pneumoniae 10–14 d · S. agalactiae 14–21 d · gram-negative bacilli 21 d · Listeria ≥21 d. Droplet precautions for suspected meningococcal disease.</p>
    </Frame>
  );
}

/* ═════════════ 8. CAP engine */
const MINORS = ['RR ≥30/min', 'PaO₂/FiO₂ ≤250', 'Multilobar infiltrates', 'Confusion/disorientation', 'BUN ≥20 mg/dL', 'WBC <4,000/µL', 'Platelets <100,000/µL', 'Core temp <36 °C', 'Hypotension needing aggressive fluids'];
const MAJORS = ['Septic shock needing vasopressors', 'Respiratory failure needing mechanical ventilation'];
function Cap() {
  const [mode, setMode] = useState<'adult' | 'peds'>('adult');
  const [cv, setCv] = useState({ confusion: false, bunMgDl: 24, rr: 31, sbp: 102, dbp: 64, age: 72 });
  const [maj, setMaj] = useState<boolean[]>([false, false]);
  const [mi, setMi] = useState<boolean[]>([true, false, true, false, true, false, false, false, false]);
  const [como, setComo] = useState(true);
  const [mrsaPrior, setMrsaPrior] = useState(false);
  const [psaPrior, setPsaPrior] = useState(false);
  const [recentIv, setRecentIv] = useState(false);
  const [virus, setVirus] = useState(false);
  const [flu, setFlu] = useState(false);
  const [site, setSite] = useState<'auto' | 'out' | 'ward' | 'icu'>('auto');
  const [kg, setKg] = useState(18);
  const [immunized, setImmunized] = useState(true);
  const [atyp, setAtyp] = useState(false);
  const items = curb65Items(cv);
  const score = Object.values(items).reduce((a, b) => a + b, 0);
  const nMaj = maj.filter(Boolean).length;
  const nMin = mi.filter(Boolean).length;
  const severe = severeCap(nMaj, nMin);
  const autoSite = severe ? 'icu' : score >= 2 ? 'ward' : 'out';
  const st = site === 'auto' ? autoSite : site;
  const regimen: string[] = [];
  const extras: string[] = [];
  if (st === 'out') {
    if (virus && !como) regimen.push('Respiratory virus detected, no comorbidities: ATS 2025 suggests no empiric antibiotics.');
    else if (!como) regimen.push('Amoxicillin 1 g TID, OR doxycycline 100 mg BID, OR a macrolide (azithromycin 500 mg day 1 then 250 mg daily) only where pneumococcal macrolide resistance <25%.');
    else regimen.push('Amoxicillin/clavulanate (875/125 BID or 2,000/125 BID) or cefpodoxime 200 mg BID or cefuroxime 500 mg BID, PLUS azithromycin or doxycycline 100 mg BID; OR levofloxacin 750 mg daily / moxifloxacin 400 mg daily alone.');
  } else {
    regimen.push(st === 'icu'
      ? 'β-lactam (ceftriaxone 1–2 g daily, ampicillin-sulbactam 1.5–3 g q6h, cefotaxime 1–2 g q8h or ceftaroline 600 mg q12h) PLUS azithromycin 500 mg daily, OR β-lactam PLUS levofloxacin 750 mg / moxifloxacin 400 mg.'
      : 'β-lactam (as for severe) PLUS azithromycin 500 mg daily or clarithromycin 500 mg BID, OR levofloxacin 750 mg / moxifloxacin 400 mg alone. If macrolide and FQ both contraindicated: β-lactam + doxycycline 100 mg BID.');
  }
  if (st !== 'out') {
    if (mrsaPrior || (st === 'icu' && recentIv)) extras.push('Add MRSA coverage: vancomycin 15 mg/kg q12h (level-adjusted) or linezolid 600 mg q12h. Send cultures and nasal PCR to de-escalate.');
    if (psaPrior || (st === 'icu' && recentIv)) extras.push('Add Pseudomonas coverage: piperacillin-tazobactam 4.5 g q6h, cefepime 2 g q8h, ceftazidime 2 g q8h, meropenem 1 g q8h, imipenem 500 mg q6h or aztreonam 2 g q8h. Send cultures to de-escalate.');
    if (recentIv && st === 'ward' && !mrsaPrior && !psaPrior) extras.push('Recent hospitalization + IV antibiotics, nonsevere: send cultures; withhold MRSA/Pseudomonas cover unless cultures (or nasal PCR) are positive.');
    if (st === 'icu' || mrsaPrior || psaPrior || recentIv) extras.push('Blood cultures and sputum Gram stain/culture before antibiotics.');
    else extras.push('Nonsevere ward patient without MRSA/Pseudomonas risk: blood and sputum cultures are not routine.');
  }
  const duration = st === 'icu' ? '≥5 days (ATS 2025, severe CAP); MRSA or Pseudomonas: 7 days.' : 'Until clinically stable; ATS 2025 suggests <5 days with a 3-day minimum for outpatients and nonsevere inpatients who stabilize (2019: never <5 days). MRSA or Pseudomonas: 7 days.';
  const steroid = st === 'icu' ? (flu ? 'Influenza pneumonia: the 2025 steroid suggestion does not apply.' : 'Severe CAP: ATS 2025 suggests systemic corticosteroids (best trial: hydrocortisone 200 mg/day infusion for 4 or 7 days, then taper).') : 'Nonsevere CAP: do NOT give systemic corticosteroids (strong).';
  const peds = amoxPedsDose(kg);
  const toggleArr = (arr: boolean[], i: number) => arr.map((v, j) => (j === i ? !v : v));
  return (
    <Frame id="cap" title="CAP engine" sub="CURB-65 + ATS/IDSA severe criteria → site of care → regimen" src={['in-cap-2019', 'in-cap-2025', 'in-curb65', 'in-pids-cap', 'in-scout-cap']}>
      <Segmented value={mode} onChange={setMode} options={[{ v: 'adult', l: 'Adult' }, { v: 'peds', l: 'Child (>3 mo)' }]} />
      {mode === 'adult' ? (
        <>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <div>
              <div className="mb-1 text-sm font-semibold">CURB-65</div>
              <div className="grid grid-cols-2 gap-2">
                <Toggle label="Confusion" on={cv.confusion} onChange={(v) => setCv({ ...cv, confusion: v })} />
                <Slider label="BUN" value={cv.bunMgDl} min={5} max={60} unit=" mg/dL" onChange={(v) => setCv({ ...cv, bunMgDl: v })} hint=">19 mg/dL (urea >7 mmol/L)" />
                <Slider label="RR" value={cv.rr} min={10} max={45} unit="/min" onChange={(v) => setCv({ ...cv, rr: v })} hint="≥30" />
                <Slider label="Age" value={cv.age} min={18} max={100} unit=" y" onChange={(v) => setCv({ ...cv, age: v })} hint="≥65" />
                <Slider label="SBP" value={cv.sbp} min={60} max={180} unit="" onChange={(v) => setCv({ ...cv, sbp: v })} hint="<90" />
                <Slider label="DBP" value={cv.dbp} min={30} max={110} unit="" onChange={(v) => setCv({ ...cv, dbp: v })} hint="≤60" />
              </div>
              <svg viewBox="0 0 320 110" className="mt-2 h-auto w-full" role="img" aria-label={`CURB-65 score ${score}`}>
                {(Object.entries(items) as [string, number][]).map(([k, v], i) => (
                  <g key={k}>
                    <rect x={6 + i * 46} y={6} width={40} height={28} rx={6} fill={v ? c(0, 0.7) : c(0, 0.1)} />
                    <text x={26 + i * 46} y={25} textAnchor="middle" fontSize={13} fontWeight={700} fill="currentColor">{k}</text>
                  </g>
                ))}
                <text x={250} y={27} fontSize={18} fontWeight={800} fill="currentColor">= {score}</text>
                {CURB65_MORTALITY.map((m, i) => (
                  <g key={i}>
                    <rect x={6 + i * 52} y={100 - m * 1.1} width={40} height={m * 1.1} fill={c(i >= 3 ? 0 : i === 2 ? 40 : 145, i === score ? 0.9 : 0.35)} />
                    <text x={26 + i * 52} y={96 - m * 1.1} textAnchor="middle" fontSize={9.5} fill="currentColor">{m}%</text>
                  </g>
                ))}
              </svg>
              <p className="text-xs text-muted-foreground">Bars: 30-day mortality by score 0–5 (Lim 2003). ATS/IDSA prefer PSI over CURB-65 for outpatient decisions.</p>
            </div>
            <div>
              <div className="mb-1 text-sm font-semibold">Severe CAP (ATS/IDSA 2007, used in 2019): 1 major or ≥3 minor</div>
              <div className="space-y-1">
                {MAJORS.map((t, i) => <label key={t} className="flex gap-2 text-sm"><input type="checkbox" checked={maj[i]} onChange={() => setMaj(toggleArr(maj, i))} /><b>Major:</b> {t}</label>)}
                {MINORS.map((t, i) => <label key={t} className="flex gap-2 text-sm"><input type="checkbox" checked={mi[i]} onChange={() => setMi(toggleArr(mi, i))} />{t}</label>)}
              </div>
              <div className="mt-2 flex gap-2"><Stat label="Major" value={`${nMaj}/2`} /><Stat label="Minor" value={`${nMin}/9`} tone={nMin >= 3 ? 'hsl(0 70% 50%)' : undefined} /><Stat label="Severe" value={severe ? 'Yes' : 'No'} tone={severe ? 'hsl(0 70% 50%)' : 'hsl(145 60% 40%)'} /></div>
            </div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Segmented label={`Site of care (auto: ${autoSite === 'icu' ? 'ICU' : autoSite === 'ward' ? 'ward' : 'outpatient'})`} value={site} onChange={setSite} options={[{ v: 'auto', l: 'Auto' }, { v: 'out', l: 'Outpatient' }, { v: 'ward', l: 'Ward' }, { v: 'icu', l: 'ICU/severe' }]} />
            <div className="grid grid-cols-2 gap-2">
              <Toggle label="Comorbidity" on={como} onChange={setComo} hint="Heart, lung, liver, renal, DM, alcohol, cancer, asplenia" />
              <Toggle label="Prior respiratory MRSA" on={mrsaPrior} onChange={setMrsaPrior} />
              <Toggle label="Prior respiratory Pseudomonas" on={psaPrior} onChange={setPsaPrior} />
              <Toggle label="Hospitalized + IV antibiotics in 90 d" on={recentIv} onChange={setRecentIv} />
              <Toggle label="Respiratory virus test +" on={virus} onChange={setVirus} />
              <Toggle label="Influenza" on={flu} onChange={setFlu} />
            </div>
          </div>
          <div className="mt-3 space-y-2" aria-live="polite">
            <Verdict tone={st === 'icu' ? 'stop' : st === 'ward' ? 'warn' : 'ok'} title={`Regimen: ${st === 'icu' ? 'severe (ICU)' : st === 'ward' ? 'inpatient, nonsevere' : 'outpatient'}`}>
              <Lines items={[...regimen, ...extras]} />
            </Verdict>
            <div className="grid gap-2 sm:grid-cols-2">
              <Box title="Duration" hue={205}>{duration}</Box>
              <Box title="Steroids" hue={280}>{steroid}</Box>
            </div>
            <p className="text-xs text-muted-foreground">Start antibiotics regardless of the initial procalcitonin. Viral test positive in inpatients: still give empiric antibiotics.</p>
          </div>
        </>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="Weight" value={kg} min={4} max={70} step={0.5} unit=" kg" onChange={setKg} />
            <div className="grid gap-2">
              <Toggle label="Fully immunized (Hib, PCV)" on={immunized} onChange={setImmunized} />
              <Toggle label="Atypical picture (≥5 y, gradual, wheeze-free, M. pneumoniae)" on={atyp} onChange={setAtyp} />
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Stat label="Amoxicillin per dose (BID)" value={`${fmt(peds.perDose)} mg`} />
            <Stat label="Per day (90 mg/kg, max 4 g)" value={`${fmt(peds.perDay)} mg`} />
            <Stat label="Duration (outpatient)" value="5 days" />
          </div>
          <Verdict tone="ok" title="Outpatient, previously healthy">
            <Lines items={[
              `Amoxicillin 90 mg/kg/day in 2 doses: ${fmt(peds.perDose)} mg BID.`,
              atyp ? `Atypical: azithromycin 10 mg/kg (${Math.min(500, Math.round(10 * kg))} mg) day 1, then 5 mg/kg (${Math.min(250, Math.round(5 * kg))} mg) days 2–5.` : 'Macrolide only when atypical infection is likely.',
              'SCOUT-CAP: in children 6–71 months improving on treatment, 5 days beat 10 days (same response, fewer resistance genes).',
            ]} />
          </Verdict>
          <Verdict tone="warn" title="Admit if">
            <Lines items={[
              'Sustained SpO₂ <90% at sea level, respiratory distress, or moderate–severe disease',
              'Infants under 3–6 months with suspected bacterial CAP',
              immunized ? 'Inpatient, fully immunized, low local penicillin resistance: ampicillin or penicillin G IV' : 'Not fully immunized or high-level penicillin resistance: ceftriaxone or cefotaxime IV',
              'Moderate–large effusion: chest ultrasound; drain if large or distressed; small-bore tube + tPA (IDSA/PIDS 2026)',
            ]} />
          </Verdict>
        </div>
      )}
    </Frame>
  );
}

/* ═════════════ 9. Syphilis: serology, stage, titers */
type Alg = 'trad' | 'rev';
type Stage = 'p' | 's' | 'el' | 'll' | 'neuro' | 'preg' | 'cong';
const TITERS = [0, 1, 2, 4, 8, 16, 32, 64, 128, 256];
const tLabel = (t: number) => (t === 0 ? 'NR' : `1:${t}`);
function Syphilis() {
  const [alg, setAlg] = useState<Alg>('rev');
  const [nt, setNt] = useState(0);
  const [trep1, setTrep1] = useState<'r' | 'nr'>('r');
  const [tppa, setTppa] = useState<'r' | 'nr'>('r');
  const [treated, setTreated] = useState(false);
  const [stage, setStage] = useState<Stage>('s');
  const [kg, setKg] = useState(70);
  const [t0, setT0] = useState(64);
  const [t6, setT6] = useState(16);
  const [t12, setT12] = useState(4);
  const sero = useMemo((): { tone: Tone; title: string; body: string; path: string[] } => {
    if (alg === 'trad') {
      if (nt === 0) return { tone: 'ok', title: 'Nontreponemal nonreactive', body: 'No serologic evidence of syphilis, unless very early primary infection (test again in 2–4 weeks if a chancre is present) or prozone (ask the lab to dilute when symptoms are florid).', path: ['RPR NR'] };
      if (trep1 === 'nr') return { tone: 'info', title: 'Biologic false-positive RPR', body: `RPR ${tLabel(nt)} with a nonreactive treponemal test: false-positive nontreponemal result (pregnancy, autoimmune disease, injection drug use, older age). No treatment.`, path: [`RPR ${tLabel(nt)}`, 'Trep NR'] };
      return { tone: treated ? 'warn' : 'stop', title: treated ? 'Treated syphilis: judge by titer trend' : 'Syphilis: stage it and treat', body: treated ? 'Compare with the post-treatment titer using the same test: a sustained fourfold rise (>2 weeks) means reinfection or failure.' : `RPR ${tLabel(nt)} confirmed by a treponemal test. Stage by history and examination; the titer is the baseline for follow-up.`, path: [`RPR ${tLabel(nt)}`, 'Trep R'] };
    }
    if (trep1 === 'nr') return { tone: 'ok', title: 'Treponemal immunoassay nonreactive', body: 'No serologic evidence of syphilis (except very early infection).', path: ['EIA/CIA NR'] };
    if (nt > 0) return { tone: treated ? 'warn' : 'stop', title: treated ? 'Previously treated: compare titers' : 'Syphilis (untreated or recent): stage and treat', body: treated ? 'Reactive RPR after treatment: compare with the prior titer using the same test.' : `Treponemal + RPR ${tLabel(nt)}: active or recent infection. Stage it; this titer is the follow-up baseline.`, path: ['EIA/CIA R', `RPR ${tLabel(nt)}`] };
    if (tppa === 'nr') return { tone: 'ok', title: 'Discordant, TP-PA nonreactive: likely false-positive screen', body: 'With low risk and no signs, CDC: no further evaluation or treatment.', path: ['EIA/CIA R', 'RPR NR', 'TP-PA NR'] };
    return treated
      ? { tone: 'ok', title: 'Past, treated syphilis', body: 'Treponemal antibodies usually stay positive for life. No further management unless re-exposure.', path: ['EIA/CIA R', 'RPR NR', 'TP-PA R'] }
      : { tone: 'warn', title: 'Untreated: treat as late latent / unknown duration', body: 'Reactive EIA and TP-PA, nonreactive RPR, no prior treatment: treat as syphilis of unknown duration (benzathine 2.4 MU weekly × 3) unless history or exam suggests recent infection (then also consider very early primary).', path: ['EIA/CIA R', 'RPR NR', 'TP-PA R'] };
  }, [alg, nt, trep1, tppa, treated]);
  const child = bpgChildUnits(kg);
  const reg: Record<Stage, { title: string; lines: string[] }> = {
    p: { title: 'Primary', lines: ['Benzathine penicillin G 2.4 million units IM once', `Child: 50,000 units/kg = ${fmt(child)} units IM once`, 'Allergy (not pregnant): doxycycline 100 mg BID 14 days', 'Follow-up RPR at 6 and 12 months'] },
    s: { title: 'Secondary', lines: ['Benzathine penicillin G 2.4 million units IM once', `Child: ${fmt(child)} units IM once`, 'Allergy (not pregnant): doxycycline 100 mg BID 14 days (or ceftriaxone 1 g daily 10 days)', 'Follow-up RPR at 6 and 12 months'] },
    el: { title: 'Early latent (<12 months)', lines: ['Benzathine penicillin G 2.4 million units IM once', 'Allergy (not pregnant): doxycycline 100 mg BID 14 days', 'Follow-up RPR at 6, 12 and 24 months'] },
    ll: { title: 'Late latent / unknown duration', lines: ['Benzathine penicillin G 2.4 MU IM weekly × 3 (7.2 MU total)', 'Interval 7–9 days preferred; 10–14 days may be acceptable before restarting', 'Allergy (not pregnant): doxycycline 100 mg BID 28 days', 'Follow-up RPR at 6, 12 and 24 months'] },
    neuro: { title: 'Neuro-, ocular or otosyphilis', lines: ['Aqueous crystalline penicillin G 18–24 MU/day: 3–4 MU IV q4h or continuous, 10–14 days', 'Alternative: procaine penicillin 2.4 MU IM daily + probenecid 500 mg QID, 10–14 days', 'Optional after: benzathine 2.4 MU IM weekly × 1–3', 'Isolated ocular findings without cranial nerve signs: no LP needed'] },
    preg: { title: 'Pregnancy', lines: ['Penicillin only: stage-appropriate benzathine regimen', 'Penicillin allergy: desensitize, then penicillin', 'Late latent: any delay >9 days between doses → repeat the full course', 'Bicillin L-A shortage: reserve benzathine for pregnancy and congenital syphilis'] },
    cong: { title: 'Congenital (proven/highly probable)', lines: [`Aqueous penicillin G 50,000 U/kg (${fmt(Math.round(50000 * kg))} U) IV q12h for days 1–7, then q8h, total 10 days`, 'Or procaine penicillin G 50,000 U/kg IM daily × 10 days', 'Proven/highly probable: abnormal exam, infant titer ≥4× maternal, or positive darkfield/PCR'] },
  };
  const pts = [{ m: 0, t: t0 }, { m: 6, t: t6 }, { m: 12, t: t12 }];
  const ly = (t: number) => 170 - (t === 0 ? 0 : (Math.log2(t) + 1) * 15);
  const mx = (m: number) => 60 + m * 40;
  const ok12 = fourfoldDecline(t0, t12) || fourfoldDecline(t0, t6);
  const rise = dilutionSteps(t0, t12) <= -2 || dilutionSteps(t6, t12) <= -2;
  return (
    <Frame id="syphilis" title="Syphilis: serology → stage → titers" sub="CDC 2024 laboratory recommendations and 2021 treatment guidelines" src={['in-syph-lab', 'in-cdc-syph', 'in-cdc-latent', 'in-cdc-neurosyph', 'in-cdc-cs', 'in-bicillin']}>
      <Segmented label="Screening algorithm" value={alg} onChange={(v) => { setAlg(v); }} options={[{ v: 'trad', l: 'Traditional (RPR first)' }, { v: 'rev', l: 'Reverse (EIA/CIA first)' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {alg === 'rev' && <Segmented label="Treponemal EIA/CIA" value={trep1} onChange={setTrep1} options={[{ v: 'r', l: 'Reactive' }, { v: 'nr', l: 'Nonreactive' }]} />}
        {(alg === 'trad' || trep1 === 'r') && (
          <label className="block text-sm"><span className="font-medium">RPR titer</span>
            <select className="mt-1 w-full rounded-lg border bg-background p-1.5" value={nt} onChange={(e) => setNt(Number(e.target.value))}>
              {TITERS.map((t) => <option key={t} value={t}>{tLabel(t)}</option>)}
            </select>
          </label>
        )}
        {alg === 'trad' && nt > 0 && <Segmented label="Treponemal confirm" value={trep1} onChange={setTrep1} options={[{ v: 'r', l: 'Reactive' }, { v: 'nr', l: 'Nonreactive' }]} />}
        {alg === 'rev' && trep1 === 'r' && nt === 0 && <Segmented label="TP-PA (2nd treponemal)" value={tppa} onChange={setTppa} options={[{ v: 'r', l: 'Reactive' }, { v: 'nr', l: 'Nonreactive' }]} />}
        <Toggle label="Documented prior treatment" on={treated} onChange={setTreated} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs" aria-hidden>
        {sero.path.map((p, i) => <span key={i} className="flex items-center gap-1"><span className="rounded-full bg-primary/15 px-2 py-0.5 font-semibold">{p}</span>{i < sero.path.length - 1 && '→'}</span>)}
      </div>
      <div className="mt-2"><Verdict tone={sero.tone} title={sero.title}>{sero.body}</Verdict></div>

      <div className="mt-4 border-t pt-3">
        <Chips label="Stage" value={stage} onChange={setStage} options={[{ v: 'p', l: 'Primary' }, { v: 's', l: 'Secondary' }, { v: 'el', l: 'Early latent' }, { v: 'll', l: 'Late latent/unknown' }, { v: 'neuro', l: 'Neuro/ocular/otic' }, { v: 'preg', l: 'Pregnancy' }, { v: 'cong', l: 'Congenital' }]} />
        {(stage === 'p' || stage === 's' || stage === 'cong') && <div className="mt-2 max-w-xs"><Slider label="Weight (child dosing)" value={kg} min={1} max={60} step={0.5} unit=" kg" onChange={setKg} /></div>}
        <Box className="mt-2" title={reg[stage].title} hue={330}><Lines items={reg[stage].lines} /></Box>
      </div>

      <div className="mt-4 border-t pt-3">
        <div className="mb-2 font-semibold">Titer follow-up (same test, same lab)</div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[{ l: 'Baseline', v: t0, s: setT0 }, { l: 'Month 6', v: t6, s: setT6 }, { l: 'Month 12', v: t12, s: setT12 }].map((x) => (
            <label key={x.l} className="block text-sm"><span className="font-medium">{x.l}</span>
              <select className="mt-1 w-full rounded-lg border bg-background p-1.5" value={x.v} onChange={(e) => x.s(Number(e.target.value))}>
                {TITERS.map((t) => <option key={t} value={t}>{tLabel(t)}</option>)}
              </select>
            </label>
          ))}
        </div>
        <svg viewBox="0 0 640 200" className="mt-2 h-auto w-full" role="img" aria-label="RPR titer over 12 months">
          {TITERS.map((t) => (
            <g key={t}>
              <line x1={56} x2={560} y1={ly(t)} y2={ly(t)} stroke="currentColor" strokeOpacity={0.1} />
              <text x={50} y={ly(t) + 4} textAnchor="end" fontSize={10} fill="currentColor" className="text-muted-foreground">{tLabel(t)}</text>
            </g>
          ))}
          {t0 > 0 && (
            <g>
              <rect x={56} y={ly(t0 / 4)} width={504} height={170 - ly(t0 / 4)} fill={c(145, 0.1)} />
              <line x1={56} x2={560} y1={ly(t0 / 4)} y2={ly(t0 / 4)} stroke={c(145)} strokeDasharray="6 4" strokeWidth={2} />
              <text x={556} y={ly(t0 / 4) - 4} textAnchor="end" fontSize={10.5} fill={c(145, 1, 35)}>fourfold decline target ({tLabel(t0 / 4)})</text>
            </g>
          )}
          <polyline points={pts.map((p) => `${mx(p.m)},${ly(p.t)}`).join(' ')} fill="none" stroke={c(330)} strokeWidth={3} />
          {pts.map((p) => <circle key={p.m} cx={mx(p.m)} cy={ly(p.t)} r={6} fill={c(330)} />)}
          {[0, 6, 12].map((m) => <text key={m} x={mx(m)} y={192} textAnchor="middle" fontSize={11} fill="currentColor">{m} mo</text>)}
        </svg>
        <Verdict tone={rise ? 'stop' : ok12 ? 'ok' : 'warn'} title={rise ? 'Fourfold rise: reinfection or treatment failure' : ok12 ? 'Adequate: ≥fourfold (2-dilution) decline' : 'Inadequate decline so far'}>
          {rise ? 'A sustained fourfold rise (>2 weeks) after treatment means reinfection or failure: re-evaluate (HIV test, CSF if neurologic signs) and retreat.' : ok12 ? `Fall of ${dilutionSteps(t0, Math.min(t6, t12)).toFixed(0)} dilutions from ${tLabel(t0)}.` : 'No fourfold fall by 12 months (primary/secondary) is an inadequate serologic response; 10–20% of correctly treated patients never reach it. Re-examine, test for HIV, consider CSF, and follow closely.'}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ 10. STI regimen cards + quiz */
type Org = 'ct' | 'gc' | 'trich' | 'hsv1' | 'hsvs' | 'pid' | 'mg' | 'doxy';
const STI: Record<Org, { name: string; hue: number; adult: string[]; preg: string[]; alt: string[]; follow: string[] }> = {
  ct: { name: 'Chlamydia', hue: 145, adult: ['Doxycycline 100 mg PO BID × 7 days'], preg: ['Azithromycin 1 g PO once', 'Alt: amoxicillin 500 mg TID × 7 days', 'Test of cure ~4 weeks after treatment'], alt: ['Azithromycin 1 g PO once', 'Levofloxacin 500 mg daily × 7 days', 'Infant pneumonia/conjunctivitis: erythromycin 50 mg/kg/day ÷4 × 14 d'], follow: ['Retest ~3 months after treatment', 'EPT allowed where legal (shared decision for MSM)'] },
  gc: { name: 'Gonorrhea', hue: 205, adult: ['Ceftriaxone 500 mg IM once (1 g if ≥150 kg)', 'Add doxycycline 100 mg BID × 7 d if chlamydia not excluded'], preg: ['Ceftriaxone 500 mg IM once; azithromycin 1 g if chlamydia not excluded'], alt: ['Cephalosporin allergy: gentamicin 240 mg IM + azithromycin 2 g PO', 'No ceftriaxone: cefixime 800 mg PO once', 'DGI arthritis: ceftriaxone 1 g IM/IV q24h'], follow: ['Pharyngeal: test of cure 7–14 days after treatment', 'Urogenital/rectal: no test of cure; retest at 3 months', 'Treat partners from the last 60 days'] },
  trich: { name: 'Trichomoniasis', hue: 330, adult: ['Women: metronidazole 500 mg BID × 7 days', 'Men: metronidazole 2 g PO once'], preg: ['Treat symptomatic pregnant women; avoid tinidazole'], alt: ['Tinidazole 2 g PO once'], follow: ['Retest all sexually active women ~3 months after treatment', 'Treat current partners; EPT may have a role'] },
  hsv1: { name: 'Genital HSV, first episode', hue: 15, adult: ['Acyclovir 400 mg TID × 7–10 days', 'Valacyclovir 1 g BID × 7–10 days', 'Famciclovir 250 mg TID × 7–10 days'], preg: ['Suppression from 36 weeks: acyclovir 400 mg TID or valacyclovir 500 mg BID'], alt: ['Severe disease: acyclovir 5–10 mg/kg IV q8h, then oral to >10 days total'], follow: ['Treat every first episode, even if mild'] },
  hsvs: { name: 'HSV suppression', hue: 30, adult: ['Acyclovir 400 mg BID', 'Valacyclovir 500 mg or 1 g daily', 'Famciclovir 250 mg BID'], preg: ['From 36 weeks: acyclovir 400 mg TID or valacyclovir 500 mg BID'], alt: ['Valacyclovir 500 mg daily may be less effective with ≥10 recurrences/year'], follow: ['Reassess need periodically'] },
  pid: { name: 'Pelvic inflammatory disease', hue: 280, adult: ['Ceftriaxone 500 mg IM once', '+ doxycycline 100 mg BID × 14 days', '+ metronidazole 500 mg BID × 14 days'], preg: ['Admit for IV therapy with ID input'], alt: ['Inpatient: ceftriaxone 1 g IV q24h + doxycycline 100 mg q12h + metronidazole 500 mg q12h', 'Or cefoxitin 2 g IV q6h / cefotetan 2 g IV q12h + doxycycline'], follow: ['Reassess within 72 h: no improvement → admit, IV', 'Treat partners from 60 days before onset'] },
  mg: { name: 'Mycoplasma genitalium', hue: 60, adult: ['Macrolide-resistant or unknown: doxycycline 100 mg BID × 7 d, then moxifloxacin 400 mg daily × 7 d', 'Macrolide-sensitive: doxycycline × 7 d, then azithromycin 1 g, then 500 mg daily × 3 d'], preg: ['Expert input'], alt: [], follow: ['Test for recurrent NGU/cervicitis; consider in PID', 'Do not screen asymptomatic people'] },
  doxy: { name: 'Doxy-PEP', hue: 100, adult: ['Doxycycline 200 mg once, within 72 h after oral, anal or vaginal sex (max 200 mg per 24 h)'], preg: ['Not recommended for pregnant people (tetracycline)'], alt: [], follow: ['Recommended for MSM and transgender women with ≥1 bacterial STI in the past 12 months', 'No recommendation for cisgender women (Kenyan trial negative)', 'STI testing at baseline and every 3–6 months'] },
};
const QUIZ: { stem: string; opts: string[]; a: number; why: string }[] = [
  { stem: 'Urethral gonorrhea, 160 kg, chlamydia NAAT pending.', opts: ['Ceftriaxone 500 mg IM', 'Ceftriaxone 1 g IM + doxycycline 7 d', 'Azithromycin 2 g', 'Cefixime 400 mg'], a: 1, why: '≥150 kg gets 1 g ceftriaxone; chlamydia not excluded, so add doxycycline 100 mg BID × 7 days.' },
  { stem: 'Pregnant, 12 weeks, chlamydia NAAT positive.', opts: ['Doxycycline 7 d', 'Azithromycin 1 g once, test of cure in 4 weeks', 'Levofloxacin 7 d', 'No treatment until 2nd trimester'], a: 1, why: 'Doxycycline is avoided in pregnancy; azithromycin 1 g, then test of cure ~4 weeks.' },
  { stem: 'Woman with trichomonas, not pregnant.', opts: ['Metronidazole 2 g once', 'Metronidazole 500 mg BID × 7 d', 'Tinidazole 500 mg BID', 'Fluconazole 150 mg'], a: 1, why: 'The 7-day course outperformed the single dose in women; men get 2 g once.' },
  { stem: 'Pharyngeal gonorrhea treated with ceftriaxone. Next?', opts: ['Nothing', 'Test of cure 7–14 days later', 'Retest at 6 months', 'Repeat ceftriaxone at 1 week'], a: 1, why: 'Pharyngeal infection is harder to eradicate: test of cure 7–14 days after treatment.' },
  { stem: 'Recurrent NGU after doxycycline; M. genitalium positive, resistance testing unavailable.', opts: ['Azithromycin 1 g', 'Doxycycline 7 d then moxifloxacin 7 d', 'Ceftriaxone', 'Metronidazole'], a: 1, why: 'Without resistance results, assume macrolide resistance: doxycycline then moxifloxacin 400 mg × 7 days.' },
];
function StiTx() {
  const [org, setOrg] = useState<Org>('gc');
  const [quiz, setQuiz] = useState(false);
  const [qi, setQi] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const o = STI[org];
  const q = QUIZ[qi % QUIZ.length];
  return (
    <Frame id="sti-tx" title="STI regimen cards" sub="CDC 2021 STI guidelines, 2024 doxy-PEP" src={['in-cdc-sti', 'in-cdc-ct', 'in-cdc-gc', 'in-cdc-trich', 'in-cdc-hsv', 'in-cdc-pid', 'in-cdc-mgen', 'in-doxypep']}>
      <Segmented value={quiz ? 'q' : 'c'} onChange={(v) => setQuiz(v === 'q')} options={[{ v: 'c', l: 'Regimen cards' }, { v: 'q', l: 'Quiz' }]} />
      {!quiz ? (
        <>
          <div className="mt-3"><Chips label="Infection" value={org} onChange={setOrg} options={(Object.keys(STI) as Org[]).map((k) => ({ v: k, l: STI[k].name }))} /></div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-live="polite">
            <Box title="Recommended" hue={o.hue}><Lines items={o.adult} /></Box>
            <Box title="Pregnancy" hue={330}><Lines items={o.preg} /></Box>
            {o.alt.length > 0 && <Box title="Alternatives / special cases" hue={40}><Lines items={o.alt} /></Box>}
            <Box title="Follow-up, partners" hue={205}><Lines items={o.follow} /></Box>
          </div>
        </>
      ) : (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Case {(qi % QUIZ.length) + 1} of {QUIZ.length}</span><span>{score} right</span></div>
          <div className="rounded-xl border-2 border-dashed p-3 font-medium">{q.stem}</div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {q.opts.map((t, i) => (
              <button key={t} type="button" disabled={pick !== null} onClick={() => { setPick(i); if (i === q.a) setScore((s) => s + 1); }}
                className={cn('rounded-xl border p-2 text-left text-sm transition hover:border-primary', pick !== null && i === q.a && 'ring-2 ring-emerald-500', pick === i && i !== q.a && 'ring-2 ring-rose-500')}>{t}</button>
            ))}
          </div>
          {pick !== null && (
            <div className="mt-2 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
              <b>{pick === q.a ? 'Right. ' : 'Not quite. '}</b>{q.why}
              <div className="mt-2 flex justify-end"><Button onClick={() => { setQi(qi + 1); setPick(null); }}>Next</Button></div>
            </div>
          )}
        </div>
      )}
    </Frame>
  );
}

/* ═════════════ 11. Duke-ISCVID 2023 */
const D_MICRO = [
  'Typical organism in ≥2 separate blood culture sets (S. aureus, S. lugdunensis, E. faecalis, streptococci except S. pneumoniae/S. pyogenes, Granulicatella, Abiotrophia, Gemella, HACEK)',
  'Nontypical organism in ≥3 separate sets (CoNS, C. striatum/jeikeium, Serratia, P. aeruginosa, C. acnes, NTM, Candida count as typical with intracardiac prosthetic material)',
  'Positive blood PCR for Coxiella burnetii, Bartonella or Tropheryma whipplei',
  'Coxiella phase I IgG >1:800, or Bartonella henselae/quintana IgG ≥1:800',
];
const D_IMG = [
  'Echo and/or cardiac CT: vegetation, perforation, aneurysm, abscess, pseudoaneurysm or fistula',
  'New significant regurgitation or new partial prosthetic dehiscence vs prior imaging',
  '[18F]FDG PET/CT: abnormal activity at a valve, graft, lead or prosthetic material',
];
const D_MINOR = [
  'Predisposition: prior IE, prosthetic valve, valve repair, CHD, >mild regurgitation/stenosis, CIED, HOCM, injection drug use',
  'Fever >38.0 °C (100.4 °F)',
  'Vascular: emboli, septic infarcts, cerebral/splenic abscess, mycotic aneurysm, ICH, conjunctival hemorrhage, Janeway lesions, purulent purpura',
  'Immunologic: positive RF, Osler nodes, Roth spots, immune-complex glomerulonephritis',
  'Microbiologic short of major: positive cultures not meeting major, or positive test from another sterile site',
  'Imaging: abnormal FDG PET/CT activity within 3 months of prosthetic implantation',
  'New regurgitant murmur on auscultation (only if echo unavailable)',
];
const D_REJ = ['Firm alternative diagnosis', 'Resolution with <4 days of antibiotics', 'No IE at surgery/autopsy after <4 days of antibiotics'];
function Duke() {
  const [micro, setMicro] = useState<boolean[]>([true, false, false, false]);
  const [img, setImg] = useState<boolean[]>([false, false, false]);
  const [surg, setSurg] = useState(false);
  const [minor, setMinor] = useState<boolean[]>([true, true, false, false, false, false, false]);
  const [path, setPath] = useState(false);
  const [rej, setRej] = useState<boolean[]>([false, false, false]);
  const tog = (a: boolean[], i: number) => a.map((v, j) => (j === i ? !v : v));
  const x = { pathologic: path, majorMicro: micro.some(Boolean), majorImaging: img.some(Boolean), majorSurgical: surg, minors: minor.filter(Boolean).length, rejected: rej.some(Boolean) };
  const res = dukeClassify(x);
  const M = dukeMajors(x);
  const cellCls = (Mj: number, mn: number) => dukeClassify({ pathologic: false, majorMicro: Mj >= 1, majorImaging: Mj >= 2, majorSurgical: false, minors: mn, rejected: false }).cls;
  const hue = { definite: 0, possible: 40, rejected: 145 } as const;
  const List = ({ title, items, val, set }: { title: string; items: string[]; val: boolean[]; set: (v: boolean[]) => void }) => (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-sm font-semibold">{title}</legend>
      {items.map((t, i) => <label key={t} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={val[i]} onChange={() => set(tog(val, i))} /><span>{t}</span></label>)}
    </fieldset>
  );
  return (
    <Frame id="duke" title="2023 Duke-ISCVID calculator" sub="Tick what is present; the grid shows where the patient lands" src={['in-duke-2023']}>
      <Presets items={[
        { label: 'S. aureus bacteremia + vegetation', apply: () => { setMicro([true, false, false, false]); setImg([true, false, false]); setMinor([false, true, false, false, false, false, false]); setRej([false, false, false]); setPath(false); setSurg(false); } },
        { label: 'Culture-negative, fever + emboli + IDU', apply: () => { setMicro([false, false, false, false]); setImg([false, false, false]); setMinor([true, true, true, false, false, false, false]); setRej([false, false, false]); setPath(false); setSurg(false); } },
        { label: 'Q fever titer + murmur', apply: () => { setMicro([false, false, false, true]); setImg([false, false, false]); setMinor([true, false, false, false, false, false, false]); setRej([false, false, false]); } },
      ]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <List title="Major · microbiologic" items={D_MICRO} val={micro} set={setMicro} />
          <List title="Major · imaging" items={D_IMG} val={img} set={setImg} />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={surg} onChange={() => setSurg(!surg)} /><span><b>Major · surgical:</b> IE seen at heart surgery (counts only without a major imaging criterion)</span></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={path} onChange={() => setPath(!path)} /><span><b>Pathologic:</b> organisms or active endocarditis in a vegetation, abscess or tissue</span></label>
        </div>
        <div className="space-y-3">
          <List title="Minor criteria" items={D_MINOR} val={minor} set={setMinor} />
          <List title="Rejection" items={D_REJ} val={rej} set={setRej} />
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr] sm:items-center">
        <svg viewBox="0 0 300 150" className="h-auto w-full max-w-sm" role="img" aria-label={`Major ${M}, minor ${x.minors}: ${res.cls}`}>
          <text x={4} y={12} fontSize={10} fill="currentColor" className="text-muted-foreground">major ↓ / minor →</text>
          {[0, 1, 2].map((Mj) => Array.from({ length: 8 }, (_, mn) => {
            const cl = cellCls(Mj, mn);
            const on = Math.min(M, 2) === Mj && Math.min(x.minors, 7) === mn;
            return (
              <g key={`${Mj}-${mn}`}>
                <rect x={30 + mn * 33} y={20 + Mj * 40} width={30} height={36} rx={5} fill={c(hue[cl], on ? 0.9 : 0.25)} stroke={on ? 'currentColor' : 'none'} strokeWidth={2} />
                {Mj === 0 && <text x={45 + mn * 33} y={146} textAnchor="middle" fontSize={10} fill="currentColor">{mn}</text>}
              </g>
            );
          }))}
          {[0, 1, 2].map((Mj) => <text key={Mj} x={16} y={42 + Mj * 40} textAnchor="middle" fontSize={11} fill="currentColor">{Mj === 2 ? '≥2' : Mj}</text>)}
        </svg>
        <div className="space-y-2">
          <div className="flex gap-2"><Stat label="Major" value={M} /><Stat label="Minor" value={x.minors} /></div>
          <Verdict tone={res.cls === 'definite' ? 'stop' : res.cls === 'possible' ? 'warn' : 'ok'} title={`${res.cls[0].toUpperCase()}${res.cls.slice(1)} IE`}>
            Rule: {res.rule}. {res.cls === 'possible' ? 'Next: TEE (and CT or PET/CT for prosthetic material), repeat cultures before antibiotics, serology for culture-negative cases.' : res.cls === 'definite' ? 'Next: ID and cardiac surgery input (endocarditis team), TEE for complications, pathogen-directed IV therapy.' : 'Look for the alternative diagnosis; reconsider if new data appear.'}
          </Verdict>
          <div className="flex gap-3 text-xs">{(['definite', 'possible', 'rejected'] as const).map((k) => <span key={k} className="flex items-center gap-1"><span className="inline-block h-2.5 w-4 rounded" style={{ background: c(hue[k], 0.7) }} />{k}</span>)}</div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">2023 changes: no timing or separate-venipuncture rule for blood cultures; cardiac CT and PET/CT added; new surgical major criterion; HOCM, CIED and more organisms added.</p>
    </Frame>
  );
}

export const TOOLS_INFECTION: Record<string, () => ReactElement> = {
  'hiv-test': () => <HivTest />,
  'pep-prep': () => <PepPrep />,
  'tst': () => <Tst />,
  'ltbi': () => <Ltbi />,
  'tb-regimen': () => <TbRegimen />,
  'csf': () => <Csf />,
  'menin-empiric': () => <MeninEmpiric />,
  'cap': () => <Cap />,
  'syphilis': () => <Syphilis />,
  'sti-tx': () => <StiTx />,
  'duke': () => <Duke />,
};
