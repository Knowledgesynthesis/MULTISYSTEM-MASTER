import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Frame, Stat } from '@/components/tools/Frame';
import { Segmented, Slider, Toggle, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { avrPositive, avrTerminalR, qtBand, qtcBazett, qtcFridericia, rrSecFromHr, tcaRisk } from '@/lib/clinical/engines2';
import { EcgStrip } from './EcgStrip';
import { atWithBlock, bidirectional, bigeminy, chb, mobitz2, sineWave, sinus, torsades, wenckebach, type Lead, type Strip } from './ecgModel';
import { fmt } from './svg';

type Mode = 'normal' | 'na' | 'qt' | 'dig' | 'bb' | 'k';
type Dig = 'effect' | 'bigem' | 'bidi' | 'atb' | 'wb';
type Bb = 'brady' | 'av1' | 'mob1' | 'mob2' | 'av3';
type K = 'peaked' | 'wide' | 'sine';
const DUR = 6000;
const II_AVR: Lead[] = ['II', 'aVR'];
const II: Lead[] = ['II'];

export function ToxEcg() {
  const [mode, setModeRaw] = useState<Mode>('na');
  const [hr, setHr] = useState(75);
  const [qrs, setQrs] = useState(140);
  const [target, setTarget] = useState<number | null>(null);
  const [qt, setQt] = useState(520);
  const [qtHr, setQtHr] = useState(70);
  const [sex, setSex] = useState<'m' | 'f'>('f');
  const [ront, setRonT] = useState(false);
  const [dig, setDig] = useState<Dig>('effect');
  const [bb, setBb] = useState<Bb>('brady');
  const [rate, setRate] = useState(45);
  const [k, setK] = useState<K>('peaked');
  const [calA, setCalA] = useState<number | null>(null);
  const [calB, setCalB] = useState<number | null>(null);
  const [nextA, setNextA] = useState(true);

  const setMode = (m: Mode) => { setModeRaw(m); setCalA(null); setCalB(null); setNextA(true); setTarget(null); };
  const tap = (ms: number) => { if (nextA) setCalA(ms); else setCalB(ms); setNextA(!nextA); };

  // sodium bicarbonate: narrow the QRS step by step (illustrative)
  useEffect(() => {
    if (target == null) return;
    if (qrs <= target) { setTarget(null); return; }
    const id = window.setTimeout(() => setQrs((q) => Math.max(target, q - 3)), 45);
    return () => window.clearTimeout(id);
  }, [qrs, target]);

  const rAvrMm = avrTerminalR(qrs);
  const rsRatio = rAvrMm / 9;

  const { strip, leads, label } = useMemo((): { strip: Strip; leads: Lead[]; label: string } => {
    switch (mode) {
      case 'normal':
        return { strip: { beats: sinus({ hr, qt: Math.round(410 * Math.sqrt(rrSecFromHr(hr))) }, DUR) }, leads: II_AVR, label: `Normal sinus rhythm at ${hr} per minute, leads II and aVR` };
      case 'na':
        return { strip: { beats: sinus({ hr: 115, qrs, qt: 360 + (qrs - 90), rAvr: rAvrMm / 10 }, DUR) }, leads: II_AVR, label: `Sinus tachycardia with QRS ${qrs} ms and terminal R in aVR ${fmt(rAvrMm, 1)} mm` };
      case 'qt':
        return ront
          ? { strip: torsades(qtHr, qt, DUR), leads: II, label: 'Long QT with short-long-short sequence and R-on-T PVC starting torsades de pointes' }
          : { strip: { beats: sinus({ hr: qtHr, qt, tAmp: 0.32 }, DUR) }, leads: II, label: `Sinus rhythm at ${qtHr} per minute with QT ${qt} ms` };
      case 'dig': {
        const m: Record<Dig, [Strip, string]> = {
          effect: [{ beats: sinus({ hr: 72, qt: 330, scoop: 0.18 }, DUR) }, 'Digoxin effect: sagging ST depression, short QT'],
          bigem: [{ beats: bigeminy(70, DUR) }, 'Ventricular bigeminy'],
          bidi: [{ beats: bidirectional(150, DUR) }, 'Bidirectional ventricular tachycardia'],
          atb: [{ beats: atWithBlock(180, DUR) }, 'Atrial tachycardia with 2 to 1 block'],
          wb: [{ beats: wenckebach(80, DUR) }, 'Second-degree AV block, Mobitz I'],
        };
        return { strip: m[dig][0], leads: II, label: m[dig][1] };
      }
      case 'bb': {
        const m: Record<Bb, [Strip, string]> = {
          brady: [{ beats: sinus({ hr: rate, qt: 440 }, DUR) }, `${rate < 50 ? 'Sinus bradycardia' : 'Sinus rhythm'} at ${rate} per minute`],
          av1: [{ beats: sinus({ hr: rate, pr: 300, qt: 430 }, DUR) }, 'First-degree AV block, PR 300 ms'],
          mob1: [{ beats: wenckebach(Math.max(rate, 60), DUR) }, 'Mobitz I: progressive PR prolongation then a dropped beat'],
          mob2: [{ beats: mobitz2(Math.max(rate, 60), DUR) }, 'Mobitz II: constant PR with a blocked P wave'],
          av3: [{ beats: chb(Math.max(rate, 60), 38, DUR) }, 'Third-degree AV block with junctional escape near 38 per minute'],
        };
        return { strip: m[bb][0], leads: II, label: m[bb][1] };
      }
      case 'k': {
        const m: Record<K, [Strip, string]> = {
          peaked: [{ beats: sinus({ hr: 80, qt: 360, peaked: true, tAmp: 1.0 }, DUR) }, 'Hyperkalemia: tall, narrow, peaked T waves'],
          wide: [{ beats: sinus({ hr: 70, pr: 260, qrs: 170, qt: 460, peaked: true, tAmp: 0.8, pAmp: 0.05 }, DUR) }, 'Hyperkalemia: flat P, long PR, wide QRS'],
          sine: [sineWave(90, DUR), 'Hyperkalemia: sine-wave pattern'],
        };
        return { strip: m[k][0], leads: k === 'sine' ? II : II_AVR, label: m[k][1] };
      }
    }
  }, [mode, hr, qrs, rAvrMm, qt, qtHr, ront, dig, bb, rate, k]);

  const qb = qtcBazett(qt, qtHr);
  const qf = qtcFridericia(qt, qtHr);
  const band = qtBand(qb, sex);
  const risk = tcaRisk(qrs);
  const delta = calA != null && calB != null ? Math.abs(calB - calA) : null;

  return (
    <Frame id="tox-ecg" title="Toxicology ECG lab" sub="Generated tracings on standard paper: 25 mm/s, 10 mm/mV. One small box = 40 ms and 0.1 mV; one large box = 200 ms." src={['eb-boehnert1985', 'eb-liebelt1995', 'eb-drew2010']}>
      <Segmented<Mode> label="Pattern" value={mode} onChange={setMode} options={[
        { v: 'normal', l: 'Normal' }, { v: 'na', l: 'Na⁺ block' }, { v: 'qt', l: 'Long QT' }, { v: 'dig', l: 'Digoxin' }, { v: 'bb', l: 'β/CCB' }, { v: 'k', l: 'High K⁺' },
      ]} />

      <div className="mt-3">
        <EcgStrip strip={strip} leads={leads} durMs={DUR} calA={calA} calB={calB} onTap={tap} label={label} />
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground" aria-live="polite">
          <span>Calipers: tap the strip twice (A then B).{delta != null && <strong className="ml-1 text-foreground">Interval {delta} ms = {fmt(delta / 40, 1)} small boxes{delta > 0 ? ` (rate ${fmt(60000 / delta)}/min if R-R)` : ''}</strong>}</span>
          {(calA != null || calB != null) && <button type="button" className="underline" onClick={() => { setCalA(null); setCalB(null); setNextA(true); }}>Clear calipers</button>}
        </div>
        <details className="mt-1 text-xs">
          <summary className="cursor-pointer text-muted-foreground">Calipers by keyboard</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Slider label="Caliper A" value={calA ?? 0} min={0} max={DUR} step={20} unit=" ms" onChange={setCalA} />
            <Slider label="Caliper B" value={calB ?? 0} min={0} max={DUR} step={20} unit=" ms" onChange={setCalB} />
          </div>
        </details>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          {mode === 'normal' && (
            <>
              <Slider label="Heart rate" value={hr} min={45} max={130} unit="/min" onChange={setHr} />
              <div className="grid grid-cols-3 gap-2">
                <Stat label="PR" value="160 ms" />
                <Stat label="QRS" value="90 ms" />
                <Stat label="QTc (Bazett)" value="410 ms" />
              </div>
            </>
          )}
          {mode === 'na' && (
            <>
              <Slider label="QRS duration" value={qrs} min={80} max={200} step={2} unit=" ms" onChange={(v) => { setTarget(null); setQrs(v); }} />
              <Button onClick={() => setTarget(Math.max(90, Math.round(qrs * 0.78)))} disabled={qrs <= 92 || target != null}>Give sodium bicarbonate 1-2 mEq/kg</Button>
              <div className="grid grid-cols-3 gap-2">
                <Stat label="QRS" value={`${qrs} ms`} tone={risk === 'low' ? undefined : risk === 'seizure' ? 'hsl(35 90% 45%)' : 'hsl(350 75% 55%)'} />
                <Stat label="R in aVR" value={`${fmt(rAvrMm, 1)} mm`} tone={rAvrMm >= 3 ? 'hsl(350 75% 55%)' : undefined} />
                <Stat label="R/S aVR" value={fmt(rsRatio, 2)} tone={rsRatio >= 0.7 ? 'hsl(350 75% 55%)' : undefined} />
              </div>
            </>
          )}
          {mode === 'qt' && (
            <>
              <Slider label="Measured QT" value={qt} min={300} max={640} step={10} unit=" ms" onChange={setQt} />
              <Slider label="Heart rate" value={qtHr} min={40} max={130} unit="/min" onChange={setQtHr} hint={`R-R ${fmt(60000 / qtHr)} ms`} />
              <Segmented<'m' | 'f'> label="Sex (sets the 99th percentile)" value={sex} onChange={setSex} options={[{ v: 'f', l: 'Female (480)' }, { v: 'm', l: 'Male (470)' }]} />
              <div className="grid grid-cols-2 gap-2">
                <Stat label="QTc Bazett = QT/√RR" value={`${fmt(qb)} ms`} tone={band === 'high' ? 'hsl(350 75% 55%)' : band === 'prolonged' ? 'hsl(35 90% 45%)' : undefined} />
                <Stat label="QTc Fridericia = QT/∛RR" value={`${fmt(qf)} ms`} tone={qf > 500 ? 'hsl(350 75% 55%)' : undefined} />
              </div>
              <Toggle label="R-on-T PVC (short-long-short)" hint="Shows how drug-induced torsades usually starts" on={ront} onChange={setRonT} />
              {ront && band === 'normal' && <p className="text-xs text-muted-foreground">Torsades is drawn here on demand for illustration; the drug-induced form arises on a prolonged QT.</p>}
            </>
          )}
          {mode === 'dig' && (
            <Segmented<Dig> label="Digoxin tracing" value={dig} onChange={setDig} options={[
              { v: 'effect', l: 'Effect' }, { v: 'bigem', l: 'Bigeminy' }, { v: 'bidi', l: 'Bidirectional VT' }, { v: 'atb', l: 'AT + block' }, { v: 'wb', l: 'AV block' },
            ]} />
          )}
          {mode === 'bb' && (
            <>
              <Segmented<Bb> label="Rhythm" value={bb} onChange={setBb} options={[
                { v: 'brady', l: 'Sinus brady' }, { v: 'av1', l: '1st°' }, { v: 'mob1', l: '2nd° I' }, { v: 'mob2', l: '2nd° II' }, { v: 'av3', l: '3rd°' },
              ]} />
              <Slider label={bb === 'brady' || bb === 'av1' ? 'Sinus rate' : 'Atrial rate'} value={rate} min={30} max={100} unit="/min" onChange={setRate} hint={bb !== 'brady' && bb !== 'av1' && rate < 60 ? 'Block strips use an atrial rate of at least 60/min' : undefined} />
            </>
          )}
          {mode === 'k' && (
            <Segmented<K> label="Hyperkalemia pattern" value={k} onChange={setK} options={[{ v: 'peaked', l: 'Peaked T' }, { v: 'wide', l: 'Flat P, wide QRS' }, { v: 'sine', l: 'Sine wave' }]} />
          )}
        </div>

        <div className="min-w-0 space-y-3" aria-live="polite">
          {mode === 'normal' && (
            <ReadIt title="Read it" src={['eb-kusumoto2018', 'eb-drew2010']}>
              Measure PR (P onset to QRS onset), QRS (widest limb lead) and QT (QRS onset to T end). At 25 mm/s, rate = 1500 ÷ small boxes between R waves. Sinus bradycardia is a sinus rate below 50/min; first-degree AV block is PR above 200 ms.
            </ReadIt>
          )}
          {mode === 'na' && (
            <>
              <Verdict tone={risk === 'low' && !avrPositive(rAvrMm, rsRatio) ? 'ok' : risk === 'arrhythmia' ? 'stop' : 'warn'} title={
                risk === 'arrhythmia' ? `QRS ${qrs} ms: ventricular arrhythmia range (≥160 ms)` : risk === 'seizure' ? `QRS ${qrs} ms: seizure range (≥100 ms)` : `QRS ${qrs} ms: below 100 ms`
              }>
                {risk === 'low' ? 'In Boehnert 1985 no patient with a limb-lead QRS under 100 ms had a seizure or ventricular arrhythmia. ' : risk === 'seizure' ? 'Seizures occurred at any QRS of 100 ms or more (34% of that group). ' : 'Ventricular arrhythmias were seen only at QRS 160 ms or more. '}
                {avrPositive(rAvrMm, rsRatio) ? `Terminal R in aVR ${fmt(rAvrMm, 1)} mm meets Liebelt's ≥3 mm marker.` : `Terminal R in aVR ${fmt(rAvrMm, 1)} mm is under Liebelt's 3 mm marker.`}
              </Verdict>
              <ReadIt title="Read it" src={['eb-boehnert1985', 'eb-liebelt1995', 'eb-bruccoleri2016']}>
                Sodium-channel blockade (tricyclics, others) slows ventricular depolarization: the QRS widens and the terminal 40 ms swings rightward, giving a terminal R in aVR and a slurred S in I and II. Measure the maximal limb-lead QRS and the terminal R height in aVR. Thresholds: QRS ≥100 ms predicts seizures, ≥160 ms ventricular arrhythmias (Boehnert); R in aVR ≥3 mm or R/S ≥0.7 predicts both (Liebelt). Hypertonic sodium bicarbonate 1-2 mEq/kg IV bolus, targeting serum pH 7.45-7.55, narrows the QRS. The narrowing shown here is illustrative.
              </ReadIt>
            </>
          )}
          {mode === 'qt' && (
            <>
              <Verdict tone={band === 'high' ? 'stop' : band === 'prolonged' ? 'warn' : 'ok'} title={band === 'high' ? `QTc ${fmt(qb)} ms (Bazett): above 500 ms, highly abnormal` : band === 'prolonged' ? `QTc ${fmt(qb)} ms (Bazett): above the ${sex === 'm' ? 470 : 480} ms 99th percentile` : `QTc ${fmt(qb)} ms (Bazett): not prolonged`}>
                {band === 'high' ? 'QTc above 500 ms carries a 2- to 3-fold higher torsades risk. Stop QT-prolonging drugs, correct potassium and magnesium, and monitor. ' : ''}
                {qtHr > 85 ? 'At rates above 85/min Bazett overcorrects; compare Fridericia. ' : ''}
                A rise of 60 ms or more from the predrug baseline also calls for action.
              </Verdict>
              <ReadIt title="Read it" src={['eb-drew2010']}>
                Measure QT from QRS onset to T-wave end in the lead with the longest QT; exclude U waves that are separate from T. Bazett divides QT by √RR and Fridericia by ∛RR (RR in seconds). Drug-induced torsades usually begins after a short-long-short R-R sequence, with a PVC falling near the peak of a long-QT T wave (R on T). Macroscopic T-wave alternans is a rare warning sign.
              </ReadIt>
            </>
          )}
          {mode === 'dig' && (
            <ReadIt title={dig === 'effect' ? 'Effect, not toxicity' : 'Toxic rhythm'} src={['eb-djohan2020', 'eb-digifab']}>
              {dig === 'effect'
                ? 'The "reverse tick" (sagging ST depression into a biphasic T, short QT) shows the patient takes digoxin; it does not indicate toxicity. '
                : 'Increased automaticity plus slowed AV conduction: frequent PVCs and bigeminy, atrial tachycardia with block, non-paroxysmal junctional tachycardia, bidirectional VT, and AV block. '}
              Digoxin immune fab is indicated for severe ventricular arrhythmias, progressive bradycardia, or second- or third-degree block not responsive to atropine, and for potassium above 5.5 mEq/L in adults or 6 mEq/L in children. Hyperkalemia during digoxin toxicity signals Na⁺/K⁺-ATPase blockade, so read the T waves for the look-alike below.
            </ReadIt>
          )}
          {mode === 'bb' && (
            <ReadIt title="Read it" src={['eb-kusumoto2018']}>
              {({
                brady: 'Sinus bradycardia: sinus rate below 50/min. ',
                av1: 'First-degree AV block: every P conducts, PR above 200 ms. ',
                mob1: 'Mobitz I: PR lengthens beat to beat until a P wave fails to conduct. ',
                mob2: 'Mobitz II: constant PR with a periodic nonconducted P wave. ',
                av3: 'Third-degree block: no AV conduction; P waves march through an independent escape rhythm. ',
              } as Record<Bb, string>)[bb]}
              Beta-blocker and calcium-channel-blocker toxicity: ACC/AHA/HRS doses are calcium chloride 1-2 g IV every 10-20 min (or 0.2-0.4 mL/kg/h), glucagon 3-10 mg IV then 3-5 mg/h, and high-dose insulin 1 unit/kg IV then 0.5 units/kg/h with glucose and potassium monitoring.
            </ReadIt>
          )}
          {mode === 'k' && (
            <ReadIt title="The look-alike" src={['eb-littmann2018', 'eb-digifab']}>
              Hyperkalemia mimics drug toxicity: peaked T waves, then flattened P waves, PR prolongation and QRS widening, then a sine wave. It also coexists with acute digoxin toxicity. Peaked T waves alone rarely mark the life-threatening range; wide-complex rhythms, bradycardia and sine waves do. Unlike sodium-channel blockade, a wide QRS here comes with tall peaked T waves and small or absent P waves; the patterns shown are illustrative.
            </ReadIt>
          )}
        </div>
      </div>
    </Frame>
  );
}

function ReadIt({ title, src, children }: { title: string; src: string[]; children: ReactNode }) {
  return (
    <div className="rounded-xl border bg-muted/40 p-3 text-sm">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-1 font-semibold">{title}<Cite ids={src} /></div>
      <p className="leading-relaxed">{children}</p>
    </div>
  );
}
