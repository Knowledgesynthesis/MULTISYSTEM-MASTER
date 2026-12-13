import { useMemo, useState } from 'react';
import { Activity, Clock, Lightbulb, RotateCcw, FastForward, Flag } from 'lucide-react';
import { Frame } from '@/components/tools/Frame';
import { Button } from '@/components/ui/Button';
import { Segmented, Verdict } from '@/components/ui/Controls';
import { Ring } from '@/components/ui/Ring';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import {
  SHOCK_PRESETS, SHOCK_END_MIN, initShock, applyShock, advanceShock, endShock, shockVitals, hintShock, gradeShock, fmtT,
  type ShockPresetId, type ShockState, type ShockAction, type Fluid, type O2Level, type GradeStatus,
} from '@/lib/clinical/engines';
import { MiniChart, ModelBadge, Pill, C } from './charts';

const STATUS_TONE: Record<GradeStatus, 'ok' | 'warn' | 'stop' | 'info' | 'muted'> = { pass: 'ok', late: 'warn', missed: 'stop', na: 'muted', info: 'info' };
const STATUS_TEXT: Record<GradeStatus, string> = { pass: 'Pass', late: 'Late / partial', missed: 'Missed', na: 'Not needed', info: 'Note' };

function VitalTile({ label, value, unit, tone }: { label: string; value: string; unit: string; tone: 'ok' | 'warn' | 'stop' | 'muted' }) {
  const color = { ok: C.green, warn: C.amber, stop: C.red, muted: undefined }[tone];
  return (
    <div className="min-w-0 rounded-xl bg-zinc-950 px-2.5 py-2 text-white ring-1 ring-white/10">
      <div className="truncate text-[10px] uppercase tracking-wide text-white/60">{label}</div>
      <div className="font-mono text-xl font-bold tabular-nums leading-tight" style={{ color: color ?? '#fff' }}>{value}</div>
      <div className="truncate text-[10px] text-white/50">{unit}</div>
    </div>
  );
}

export default function ShockSim() {
  const [preset, setPreset] = useState<ShockPresetId>('pna');
  const [s, setS] = useState<ShockState>(() => initShock('pna'));
  const [fluid, setFluid] = useState<Fluid>('balanced');
  const [hint, setHint] = useState<{ text: string; src: string[] } | null>(null);
  const p = SHOCK_PRESETS[preset];
  const v = shockVitals(s);
  const lastLac = s.lactateDraws[s.lactateDraws.length - 1];
  const perKg = s.fluidML / p.weight;

  const reset = (id: ShockPresetId) => { setPreset(id); setS(initShock(id)); setHint(null); setFluid('balanced'); };
  const act = (a: ShockAction) => { setS((x) => applyShock(x, a)); setHint(null); };
  const advance = () => { setS((x) => advanceShock(x)); setHint(null); };

  const grade = useMemo(() => (s.ended ? gradeShock(s) : []), [s]);

  // Bundle tracker: each item's elapsed share of its time target.
  const tracker = useMemo(() => {
    const ring = (label: string, doneT: number | null, limit: number, show = true) => {
      if (!show) return null;
      const done = doneT !== null;
      const frac = done ? 1 : Math.min(1, s.t / limit);
      const color = done ? (doneT! <= limit ? C.green : C.amber) : s.t > limit ? C.red : C.blue;
      return { label, frac, color, sub: done ? `T+${fmtT(doneT!)}` : s.t > limit ? 'overdue' : `due ${fmtT(limit)}` };
    };
    const fluidGoal = p.child ? 40 : 30;
    const fluidLimit = p.child ? 60 : 180;
    const fluidHit = (() => { let c = 0; for (const b of s.boluses) { c += b.ml; if (c / p.weight >= fluidGoal) return b.t; } return null; })();
    return [
      ring('Lactate', s.lactateDraws[0]?.t ?? null, 60),
      ring('Cultures', s.culturesT, 60),
      ring('Antimicrobials', s.abxT, 60),
      ring(p.child ? '40 mL/kg' : p.hf ? 'Fluid (cautious)' : '30 mL/kg', fluidHit, fluidLimit),
      ring(p.child ? 'Vasoactive' : 'Vasopressor', s.pressorStartT, 120, v.map < p.mapLo || s.pressorStartT !== null),
      ring('Source control', s.sourceT, 360, p.sourceNeeded),
    ].filter(Boolean) as { label: string; frac: number; color: string; sub: string }[];
  }, [s, p, v.map]);

  const mapTone = v.map >= p.mapLo ? 'ok' : v.map >= p.mapLo - 7 ? 'warn' : 'stop';
  const xTicks = [0, 60, 120, 180, 240, 300, 360];
  const xFmt = (t: number) => `${t / 60}h`;
  const hist = s.hist;
  const lacPts = s.lactateDraws.map((d) => [d.t, d.v] as [number, number]);
  const pressorName = s.agent === 'epi' ? 'Epinephrine' : 'Norepinephrine';
  const bigBolus = p.bolusOptions.map((ml) => ({ ml, perKg: Math.round(ml / p.weight) }));

  return (
    <Frame id="shock-sim" title="Septic shock: the first 6 hours" sub="Turn-based. Each Advance moves the clock 15 minutes. Act, reassess, and compare with the guideline at the end." src={p.child ? ['ea-ssc-peds-2026', 'ea-phoenix'] : ['ea-ssc-2026', 'ea-ssc-2021', 'ea-sepsis3', 'ea-hour1']}>
      <div className="space-y-4">
        <Segmented label="Patient" value={preset} onChange={reset} options={(Object.keys(SHOCK_PRESETS) as ShockPresetId[]).map((id) => ({ v: id, l: SHOCK_PRESETS[id].label }))} />
        <p className="text-sm text-muted-foreground">{p.blurb} <span className="block pt-1 text-xs">{p.mapNote}</span></p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-lg font-bold tabular-nums"><Clock className="h-4 w-4" aria-hidden /> T+{fmtT(s.t)}<span className="text-xs font-normal text-muted-foreground">/ {fmtT(SHOCK_END_MIN)}</span></div>
          <ModelBadge />
        </div>

        {/* Monitor */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-zinc-900 p-2 sm:grid-cols-6" aria-label="Bedside monitor">
          <VitalTile label="MAP" value={String(Math.round(v.map))} unit="mm Hg" tone={mapTone} />
          <VitalTile label="HR" value={String(Math.round(v.hr))} unit="/min" tone={v.hr > 130 ? 'warn' : 'ok'} />
          <VitalTile label="SpO₂" value={String(Math.round(v.spo2))} unit={`% ${s.o2 === 'ra' ? 'air' : s.o2.toUpperCase()}`} tone={v.spo2 < 90 ? 'stop' : v.spo2 < 94 ? 'warn' : 'ok'} />
          <VitalTile label="Cap refill" value={v.crt.toFixed(1)} unit="s" tone={v.crt > 3 ? 'warn' : 'ok'} />
          <VitalTile label="Urine" value={v.uop.toFixed(1)} unit="mL/kg/h" tone={v.uop < 0.5 ? 'warn' : 'ok'} />
          <VitalTile label="Lactate" value={lastLac ? lastLac.v.toFixed(1) : '--'} unit={lastLac ? `mmol/L @${fmtT(lastLac.t)}` : 'not drawn'} tone={!lastLac ? 'muted' : lastLac.v >= 4 ? 'stop' : lastLac.v > 2 ? 'warn' : 'ok'} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>Fluid {s.fluidML} mL ({perKg.toFixed(0)} mL/kg)</span>
          <span>{pressorName} {s.pressor.toFixed(2)} µg/kg/min</span>
          {s.vaso && <span>Vasopressin 0.03 U/min</span>}
          <span>RR {Math.round(v.rr)}/min</span>
          <span>Lungs: {v.crackles === 'none' ? 'clear' : v.crackles === 'basal' ? 'basal crackles' : 'diffuse crackles'}</span>
        </div>

        {/* Bundle tracker */}
        <div>
          <div className="mb-1 text-sm font-medium">Bundle tracker</div>
          <div className="flex flex-wrap gap-3">
            {tracker.map((r) => (
              <div key={r.label} className="flex w-[72px] flex-col items-center text-center">
                <Ring value={r.frac} size={46} color={r.color} label={`${r.label}: ${r.sub}`} />
                <div className="mt-0.5 text-[11px] font-medium leading-tight">{r.label}</div>
                <div className="text-[10px] text-muted-foreground">{r.sub}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        {!s.ended && (
          <div className="space-y-3 rounded-2xl border p-3">
            <div className="text-sm font-medium">Orders at T+{fmtT(s.t)}</div>
            <div className="flex flex-wrap gap-1.5">
              <Button variant="outline" disabled={s.culturesT !== null} onClick={() => act({ k: 'cultures' })}>Blood cultures</Button>
              <Button variant="outline" onClick={() => act({ k: 'lactate' })}>Draw lactate</Button>
              <Button variant="outline" disabled={s.abxT !== null} onClick={() => act({ k: 'abx' })}>Antimicrobials</Button>
              <Button variant="outline" onClick={() => act({ k: 'reassess' })}><Activity className="h-4 w-4" aria-hidden />Reassess + POCUS</Button>
              <Button variant="outline" disabled={s.sourceT !== null} onClick={() => act({ k: 'source' })}>{p.sourceNeeded ? 'Source control' : 'Source search'}</Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Segmented label="Crystalloid" value={fluid} onChange={setFluid} options={[{ v: 'balanced', l: 'Balanced' }, { v: 'saline', l: '0.9% saline' }]} />
                <div className="flex flex-wrap gap-1.5">
                  {bigBolus.map((b) => <Button key={b.ml} variant="soft" onClick={() => act({ k: 'bolus', ml: b.ml, fluid })}>Bolus {b.ml} mL ({b.perKg} mL/kg)</Button>)}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-sm font-medium">{p.child ? 'Vasoactive' : 'Vasopressor'}: {pressorName} {s.pressor.toFixed(2)} µg/kg/min</div>
                {p.child && s.pressor === 0 && <Segmented value={s.agent} onChange={(a) => act({ k: 'agent', agent: a })} options={[{ v: 'epi', l: 'Epinephrine' }, { v: 'ne', l: 'Norepinephrine' }]} />}
                <div className="flex flex-wrap gap-1.5">
                  <Button variant="soft" onClick={() => act({ k: 'pressor', dose: s.pressor === 0 ? 0.05 : s.pressor + 0.05 })}>{s.pressor === 0 ? 'Start 0.05' : '+0.05'}</Button>
                  <Button variant="soft" disabled={s.pressor === 0} onClick={() => act({ k: 'pressor', dose: s.pressor - 0.05 })}>−0.05</Button>
                  <Button variant="ghost" disabled={s.pressor === 0} onClick={() => act({ k: 'pressor', dose: 0 })}>Stop</Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {!p.child && <Button variant="outline" disabled={s.vaso} onClick={() => act({ k: 'vaso' })}>Vasopressin 0.03 U/min</Button>}
                  <Button variant="outline" disabled={s.hydroT !== null} onClick={() => act({ k: 'hydro' })}>{p.child ? 'Hydrocortisone' : 'Hydrocortisone 50 mg q6h'}</Button>
                </div>
              </div>
            </div>
            <Segmented<O2Level> label="Oxygen / airway" value={s.o2} onChange={(level) => act({ k: 'o2', level })} options={[{ v: 'ra', l: 'Room air' }, { v: 'nc', l: 'Nasal cannula' }, { v: 'hfnc', l: 'High-flow' }, { v: 'vent', l: 'Intubate' }]} />
            <div className="flex flex-wrap gap-2 pt-1">
              <Button onClick={advance}><FastForward className="h-4 w-4" aria-hidden />Advance 15 min</Button>
              <Button variant="soft" onClick={() => setHint(hintShock(s))}><Lightbulb className="h-4 w-4" aria-hidden />Show the guideline move</Button>
              <Button variant="ghost" onClick={() => setS(endShock(s))}><Flag className="h-4 w-4" aria-hidden />End and debrief</Button>
              <Button variant="ghost" onClick={() => reset(preset)}><RotateCcw className="h-4 w-4" aria-hidden />Restart</Button>
            </div>
            {hint && <Verdict tone="info" title="Guideline move"><span>{hint.text}</span> <Cite ids={hint.src} className="mt-1" /></Verdict>}
          </div>
        )}

        {/* Trends */}
        <div className="grid gap-3 sm:grid-cols-3">
          <MiniChart title="MAP" unit="mm Hg" xMax={SHOCK_END_MIN} xTicks={xTicks} xFmt={xFmt} yMin={p.child ? 25 : 35} yMax={p.child ? 80 : 95} now={s.t}
            series={[{ label: 'MAP', color: C.red, pts: hist.map((h) => [h.t, h.map]) }]} lines={[{ y: p.mapLo, label: `${p.mapLo}`, color: C.green }]} />
          <MiniChart title="Lactate (measured)" unit="mmol/L" xMax={SHOCK_END_MIN} xTicks={xTicks} xFmt={xFmt} yMin={0} yMax={8} now={s.t}
            series={[{ label: 'Lactate', color: C.amber, pts: lacPts }]} lines={[{ y: 2, label: '2', color: C.green }, { y: 4, label: '4', color: C.red }]} />
          <MiniChart title="Cumulative fluid" unit="mL/kg" xMax={SHOCK_END_MIN} xTicks={xTicks} xFmt={xFmt} yMin={0} yMax={Math.max(70, Math.ceil(perKg / 10) * 10 + 10)} now={s.t}
            series={[{ label: 'Fluid', color: C.blue, pts: hist.map((h) => [h.t, h.fluidPerKg]) }]}
            bands={p.child ? [{ y0: 40, y1: 60, color: C.green, label: '40–60 in hour 1' }] : []}
            lines={p.child ? [] : [{ y: 30, label: '30 mL/kg by 3 h', color: C.green }]} />
        </div>

        {/* Log */}
        <div>
          <div className="mb-1 text-sm font-medium">Timeline</div>
          <ol className="max-h-56 space-y-1 overflow-y-auto rounded-xl bg-muted/50 p-2 text-sm" aria-live="polite">
            {[...s.log].reverse().map((l, i) => (
              <li key={s.log.length - i} className={cn('flex gap-2', l.kind === 'warn' && 'text-rose-700 dark:text-rose-300', l.kind === 'info' && 'text-muted-foreground')}>
                <span className="shrink-0 font-mono text-xs tabular-nums leading-5">{fmtT(l.t)}</span><span className="min-w-0">{l.text}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Debrief */}
        {s.ended && (
          <div className="space-y-2" aria-live="polite">
            <Verdict tone={grade.some((g) => g.status === 'missed') ? 'warn' : 'ok'} title={`Debrief: ${grade.filter((g) => g.status === 'pass').length} of ${grade.filter((g) => g.status !== 'na' && g.status !== 'info').length} graded items passed`}>
              Timing windows marked as app conventions are not guideline numbers. The patient's course is an illustrative model.
            </Verdict>
            <ul className="space-y-2">
              {grade.map((g) => (
                <li key={g.id} className="rounded-xl border p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{g.label}</span>
                    <Pill tone={STATUS_TONE[g.status]}>{STATUS_TEXT[g.status]}</Pill>
                  </div>
                  <div className="text-xs text-muted-foreground">Target: {g.target}. You: {g.when}.</div>
                  <div className="mt-1 text-sm">{g.why}</div>
                  <Cite ids={g.src} className="mt-1" />
                </li>
              ))}
            </ul>
            <Button variant="soft" onClick={() => reset(preset)}><RotateCcw className="h-4 w-4" aria-hidden />Run again</Button>
          </div>
        )}
      </div>
    </Frame>
  );
}
