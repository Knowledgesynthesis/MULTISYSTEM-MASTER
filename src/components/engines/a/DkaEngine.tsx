import { useMemo, useState, type ReactElement } from 'react';
import { Lightbulb, Play, RotateCcw, Wand2, Check, X } from 'lucide-react';
import { Frame } from '@/components/tools/Frame';
import { Button } from '@/components/ui/Button';
import { Segmented, Slider, Toggle, Verdict } from '@/components/ui/Controls';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import {
  DKA_PRESETS, DKA_RULES, DKA_FLUID_LABEL, DEX_SIDE_ML, initDka, stepDka, dkaLabs, dkaResolution, hintDka, suggestDkaOrder, dkaSummary, dkaHourVolume,
  type DkaPresetId, type DkaState, type DkaOrder, type DkaFluid,
} from '@/lib/clinical/engines';
import { MiniChart, ModelBadge, Pill, C } from './charts';

type SeriesKey = 'glucose' | 'k' | 'hco3' | 'ag' | 'bhb' | 'osm';
const MAX_H = 48;

const blankOrder = (): DkaOrder => ({ fluid: 'ns', rate: 0, bolus: 0, insulin: 0, kPerL: 0, dextrose: 0, bicarb: false });

function Lab({ label, value, unit, tone }: { label: string; value: string; unit: string; tone?: 'ok' | 'warn' | 'stop' }) {
  const color = tone === 'stop' ? C.red : tone === 'warn' ? C.amber : undefined;
  return (
    <div className="min-w-0 rounded-xl bg-muted/60 px-2.5 py-1.5">
      <div className="truncate text-[11px] text-muted-foreground">{label}</div>
      <div className="text-lg font-bold tabular-nums leading-tight" style={{ color }}>{value}</div>
      <div className="text-[10px] text-muted-foreground">{unit}</div>
    </div>
  );
}

export default function DkaEngine() {
  const [preset, setPreset] = useState<DkaPresetId>('dka');
  const [s, setS] = useState<DkaState>(() => initDka('dka'));
  const p = DKA_PRESETS[preset];
  const child = p.mode === 'child';
  const R = DKA_RULES[p.mode];
  const [o, setO] = useState<DkaOrder>(() => blankOrder());
  const [hint, setHint] = useState<{ text: string; src: string[] } | null>(null);
  const [show, setShow] = useState<Record<SeriesKey, boolean>>({ glucose: true, k: true, hco3: true, ag: false, bhb: true, osm: false });
  const l = dkaLabs(s);
  const res = dkaResolution(s);
  const done = s.h >= MAX_H;
  const vol = dkaHourVolume(p, o);
  const last = s.hist[s.hist.length - 1];
  const sum = useMemo(() => dkaSummary(s), [s]);

  const reset = (id: DkaPresetId) => {
    setPreset(id); setS(initDka(id)); setO(blankOrder()); setHint(null);
    setShow((x) => ({ ...x, osm: DKA_PRESETS[id].kind === 'hhs', bhb: DKA_PRESETS[id].kind !== 'hhs' }));
  };
  const run = () => { setS((x) => stepDka(x, o)); setHint(null); setO((x) => ({ ...x, bolus: 0, bicarb: false })); };
  const set = <K extends keyof DkaOrder>(k: K, v: DkaOrder[K]) => setO((x) => ({ ...x, [k]: v }));

  const insulinOpts = child ? [0, 0.025, 0.05, 0.1] : [0, 0.05, 0.1, 0.14];
  const bolusOpts = child ? [0, 10, 20] : [0, 500, 1000];
  const xMax = Math.max(12, Math.ceil((s.h + 2) / 6) * 6);
  const xTicks = Array.from({ length: xMax / 6 + 1 }, (_, i) => i * 6);
  const pts = (k: keyof typeof last) => s.hist.map((h) => [h.h, h[k] as number] as [number, number]);
  const gMax = Math.max(300, Math.ceil(Math.max(...s.hist.map((h) => h.glucose)) / 100) * 100);
  const tone = (bad: boolean, worse = false): 'ok' | 'warn' | 'stop' => (worse ? 'stop' : bad ? 'warn' : 'ok');
  const hhsFall = s.hist.length >= 2 ? s.hist[s.hist.length - 2].osm - last.osm : 0;

  const charts: Record<SeriesKey, ReactElement> = {
    glucose: <MiniChart key="g" title="Glucose" unit="mg/dL" xMax={xMax} xTicks={xTicks} xFmt={(h) => `${h}h`} yMin={0} yMax={gMax} series={[{ label: 'Glucose', color: C.blue, pts: pts('glucose') }]}
      bands={child ? [] : [{ y0: 150, y1: 250, color: C.green, label: 'hold ~200 with dextrose' }]} lines={[{ y: R.dextroseAt, label: `add dextrose <${R.dextroseAt}`, color: C.amber }, { y: 70, label: '70', color: C.red }]} />,
    k: <MiniChart key="k" title="Potassium" unit="mmol/L" xMax={xMax} xTicks={xTicks} xFmt={(h) => `${h}h`} yMin={2} yMax={7} series={[{ label: 'K', color: C.violet, pts: pts('k') }]}
      bands={[{ y0: 4, y1: 5, color: C.green, label: 'keep 4–5' }]} lines={[{ y: 3.5, label: 'hold insulin <3.5', color: C.red }]} />,
    hco3: <MiniChart key="h" title="Bicarbonate" unit="mmol/L" xMax={xMax} xTicks={xTicks} xFmt={(h) => `${h}h`} yMin={0} yMax={30} series={[{ label: 'HCO₃', color: C.teal, pts: pts('hco3') }]} lines={[{ y: 18, label: '18', color: C.green }]} />,
    ag: <MiniChart key="a" title="Anion gap" unit="mmol/L" xMax={xMax} xTicks={xTicks} xFmt={(h) => `${h}h`} yMin={0} yMax={35} series={[{ label: 'AG', color: C.pink, pts: pts('ag') }]} lines={[{ y: 12, label: '12', color: C.green }]} />,
    bhb: <MiniChart key="b" title="β-hydroxybutyrate" unit="mmol/L" xMax={xMax} xTicks={xTicks} xFmt={(h) => `${h}h`} yMin={0} yMax={Math.max(7, Math.ceil(Math.max(...s.hist.map((h) => h.bhb))))} series={[{ label: 'β-OHB', color: C.amber, pts: pts('bhb') }]} lines={[{ y: R.bhbResolved, label: `resolved <${R.bhbResolved}`, color: C.green }]} />,
    osm: <MiniChart key="o" title="Effective osmolality" unit="mOsm/kg" xMax={xMax} xTicks={xTicks} xFmt={(h) => `${h}h`} yMin={270} yMax={Math.max(350, Math.ceil(Math.max(...s.hist.map((h) => h.osm)) / 10) * 10)} series={[{ label: 'Eff. osm', color: C.red, pts: pts('osm') }]} lines={[{ y: 300, label: '300', color: C.green }]} />,
  };
  const labels: Record<SeriesKey, string> = { glucose: 'Glucose', k: 'K', hco3: 'HCO₃', ag: 'Anion gap', bhb: 'β-OHB', osm: 'Eff. osm' };

  return (
    <Frame id="dka-engine" title="DKA and HHS, hour by hour" sub={child ? 'Pediatric mode: ISPAD 2022 consensus.' : 'Adult mode: 2024 ADA/EASD/JBDS/AACE/DTS consensus.'} src={child ? ['ea-ispad-2022', 'ea-ispad-2026'] : ['ea-ada-2024']}>
      <div className="space-y-4">
        <Segmented label="Patient" value={preset} onChange={reset} options={(Object.keys(DKA_PRESETS) as DkaPresetId[]).map((id) => ({ v: id, l: DKA_PRESETS[id].label }))} />
        <p className="text-sm text-muted-foreground">{p.blurb}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-lg font-bold tabular-nums">Hour {s.h}</div>
          <ModelBadge />
        </div>

        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          <Lab label="Glucose" value={Math.round(l.glucose).toString()} unit="mg/dL" tone={tone(l.glucose < 100 || l.glucose > 400, l.glucose < 70)} />
          <Lab label="K" value={l.k.toFixed(1)} unit="mmol/L" tone={tone(l.k < 4 || l.k > 5.5, l.k < 3.5 || l.k > 6)} />
          <Lab label="Venous pH" value={l.ph.toFixed(2)} unit={`PCO₂ ${Math.round(l.pco2)}`} tone={tone(l.ph < 7.3, l.ph < 7.0)} />
          <Lab label="HCO₃" value={l.hco3.toFixed(0)} unit="mmol/L" tone={tone(l.hco3 < 18, l.hco3 < 10)} />
          <Lab label="Anion gap" value={l.ag.toFixed(0)} unit="mmol/L" tone={tone(l.ag > 12)} />
          <Lab label="β-OHB" value={l.bhb.toFixed(1)} unit="mmol/L" tone={tone(l.bhb >= R.bhbResolved, l.bhb >= 3)} />
          <Lab label="Na (measured)" value={l.na.toFixed(0)} unit={`corrected ${l.naCorr.toFixed(0)}`} tone={tone(l.naCorr > 145 || l.naCorr < 135)} />
          <Lab label="Eff. osmolality" value={l.osm.toFixed(0)} unit={p.kind === 'hhs' && s.h > 0 ? `Δ ${(-hhsFall).toFixed(1)}/h` : 'mOsm/kg'} tone={tone(l.osm > 300, l.osm > 320)} />
          <Lab label="Urine output" value={s.uop.toFixed(1)} unit="mL/kg/h" tone={tone(s.uop < 0.5)} />
          <Lab label="Net fluid" value={`${last.netFluidPerKg >= 0 ? '+' : ''}${last.netFluidPerKg}`} unit={`mL/kg (deficit ~${p.deficitPerKg})`} />
        </div>

        {/* Resolution banner */}
        <div aria-live="polite" className={cn('rounded-xl border p-3', res.resolved ? 'border-emerald-500/50 bg-emerald-500/10' : 'bg-muted/40')}>
          <div className="mb-1 text-sm font-semibold">{res.resolved ? `${p.kind === 'hhs' ? 'HHS' : 'DKA'} resolved${s.resolvedAt !== null ? ` at hour ${s.resolvedAt}` : ''}` : 'Resolution criteria'}<span className="ml-2 text-xs font-normal text-muted-foreground">{p.kind === 'hhs' ? 'ADA 2024 (HHS)' : child ? 'ISPAD 2022' : 'ADA 2024'}</span></div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {res.met.map((m) => <li key={m.label} className="flex items-center gap-1">{m.ok ? <Check className="h-4 w-4 text-emerald-600" aria-label="met" /> : <X className="h-4 w-4 text-muted-foreground" aria-label="not met" />}{m.label}</li>)}
          </ul>
          {!child && p.kind === 'dka' && <p className="mt-1 text-xs text-muted-foreground">ADA 2024 no longer uses anion-gap closure to define resolution.</p>}
        </div>

        {/* Orders */}
        {!done && (
          <div className="space-y-3 rounded-2xl border p-3">
            <div className="text-sm font-medium">Orders for hour {s.h} → {s.h + 1}</div>
            <Segmented<DkaFluid> label="Fluid" value={o.fluid} onChange={(v) => set('fluid', v)} options={(['ns', 'balanced', 'half'] as DkaFluid[]).map((v) => ({ v, l: DKA_FLUID_LABEL[v] }))} />
            {child
              ? <Slider label="Rate (deficit + maintenance)" value={o.rate} min={0} max={10} step={0.5} unit=" mL/kg/h" onChange={(v) => set('rate', v)} hint={`${(o.rate * p.weight).toFixed(0)} mL/h`} />
              : <Slider label="Rate" value={o.rate} min={0} max={1000} step={50} unit=" mL/h" onChange={(v) => set('rate', v)} hint={`${(o.rate / p.weight).toFixed(1)} mL/kg/h`} />}
            <Segmented label={child ? 'Bolus over 20–30 min' : 'Extra bolus'} value={String(o.bolus)} onChange={(v) => set('bolus', Number(v))} options={bolusOpts.map((b) => ({ v: String(b), l: b === 0 ? 'None' : child ? `${b} mL/kg` : `${b} mL` }))} />
            <Segmented label="Insulin infusion (U/kg/h)" value={String(o.insulin)} onChange={(v) => set('insulin', Number(v))} options={insulinOpts.map((u) => ({ v: String(u), l: u === 0 ? 'Off' : String(u) }))} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Segmented label="Potassium in fluid (mmol/L)" value={String(o.kPerL)} onChange={(v) => set('kPerL', Number(v))} options={[0, 20, 30, 40].map((k) => ({ v: String(k), l: k === 0 ? 'None' : String(k) }))} />
              <Segmented label="Dextrose" value={String(o.dextrose)} onChange={(v) => set('dextrose', Number(v) as DkaOrder['dextrose'])} options={[{ v: '0', l: 'None' }, { v: '5', l: '5%' }, { v: '10', l: '10%' }]} />
            </div>
            {!child && o.dextrose > 0 && <p className="text-xs text-muted-foreground">Adults: dextrose runs as a side line of up to {DEX_SIDE_ML} mL/h within the hourly volume.</p>}
            {l.ph < R.bicarbBelowPh && (
              <Toggle label={child ? 'Sodium bicarbonate (pH <6.9)' : 'Sodium bicarbonate 100 mmol over 2 h (pH <7.0)'} on={o.bicarb} onChange={(v) => set('bicarb', v)} hint={child ? 'ISPAD: only with impaired cardiac contractility or life-threatening hyperkalemia.' : 'ADA 2024: only if pH <7.0.'} />
            )}
            <p className="text-xs text-muted-foreground">This hour: {vol.total.toFixed(0)} mL ({(vol.total / p.weight).toFixed(1)} mL/kg), K {vol.kMmol.toFixed(1)} mmol, dextrose {vol.dexG.toFixed(0)} g.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={run}><Play className="h-4 w-4" aria-hidden />Run 1 hour</Button>
              <Button variant="soft" onClick={() => setHint(hintDka(s))}><Lightbulb className="h-4 w-4" aria-hidden />What should I do this hour?</Button>
              <Button variant="ghost" onClick={() => setO(suggestDkaOrder(s))}><Wand2 className="h-4 w-4" aria-hidden />Fill guideline orders</Button>
              <Button variant="ghost" onClick={() => reset(preset)}><RotateCcw className="h-4 w-4" aria-hidden />Restart</Button>
            </div>
            {hint && <Verdict tone="info" title={`Hour ${s.h}: guideline move`}><span>{hint.text}</span> <Cite ids={hint.src} className="mt-1" /></Verdict>}
          </div>
        )}

        {child && (
          <Verdict tone="warn" title="Watch for cerebral edema every hour">
            Headache, vomiting, slowing heart rate, rising blood pressure, falling SpO₂, altered or fluctuating consciousness, cranial nerve palsy. Treat at once: mannitol 0.5–1 g/kg over 10–15 min or 3% saline 2.5–5 mL/kg; reduce fluid rate. <Cite ids={['ea-ispad-2022']} className="mt-1" />
          </Verdict>
        )}

        {/* Chart */}
        <div>
          <div className="mb-1 flex flex-wrap gap-1.5" role="group" aria-label="Chart series">
            {(Object.keys(labels) as SeriesKey[]).map((k) => (
              <button key={k} type="button" aria-pressed={show[k]} onClick={() => setShow((x) => ({ ...x, [k]: !x[k] }))}
                className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', show[k] ? 'border-primary bg-primary/10' : 'text-muted-foreground hover:bg-muted')}>{labels[k]}</button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">{(Object.keys(labels) as SeriesKey[]).filter((k) => show[k]).map((k) => charts[k])}</div>
        </div>

        {/* Hourly log */}
        {s.hist.length > 1 && (
          <div>
            <div className="mb-1 text-sm font-medium">Hourly log</div>
            <ol className="max-h-72 space-y-2 overflow-y-auto rounded-xl bg-muted/40 p-2 text-sm" aria-live="polite">
              {[...s.hist].slice(1).reverse().map((h) => (
                <li key={h.h} className="rounded-lg bg-background/60 p-2">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono font-semibold text-foreground">h{h.h}</span>
                    {h.order && <span>{DKA_FLUID_LABEL[h.order.fluid]} {child ? `${h.order.rate} mL/kg/h` : `${h.order.rate} mL/h`}{h.order.bolus ? ` + bolus ${h.order.bolus}${child ? ' mL/kg' : ' mL'}` : ''}; insulin {h.order.insulin} U/kg/h; K {h.order.kPerL}; dextrose {h.order.dextrose}%{h.order.bicarb ? '; bicarbonate' : ''}</span>}
                  </div>
                  <ul className="space-y-1">
                    {h.notes.map((n, i) => (
                      <li key={i} className="flex items-start gap-2"><Pill tone={n.tone}>{n.tone === 'stop' ? 'Safety' : n.tone === 'warn' ? 'Caution' : n.tone === 'ok' ? 'OK' : 'Why'}</Pill><span className="min-w-0">{n.text}</span></li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </div>
        )}

        {(res.resolved || done) && s.h > 0 && (
          <Verdict tone={sum.stops ? 'warn' : 'ok'} title="Debrief">
            <ul className="list-disc space-y-0.5 pl-4">
              <li>{sum.resolvedAt !== null ? `Resolved at hour ${sum.resolvedAt}.` : `Not resolved by hour ${s.h}.`}</li>
              <li>Safety-rule breaks: {sum.stops}; cautions: {sum.warns}.</li>
              <li>Lowest K {sum.minK.toFixed(1)} mmol/L; lowest glucose {Math.round(sum.minG)} mg/dL{sum.hypoHours ? ` (${sum.hypoHours} h below 70)` : ''}.</li>
              <li>Fastest glucose fall {Math.round(sum.maxFall)} mg/dL/h{p.kind === 'hhs' ? `; fastest osmolality fall ${sum.maxOsmFall.toFixed(1)} mOsm/kg/h (target ≤3–8)` : ''}.</li>
              <li>Next: SC basal insulin 1–2 h before stopping the infusion{p.sglt2 ? '; stop the SGLT2 inhibitor' : ''}.</li>
            </ul>
            <Cite ids={child ? ['ea-ispad-2022'] : ['ea-ada-2024']} className="mt-1" />
          </Verdict>
        )}
      </div>
    </Frame>
  );
}
