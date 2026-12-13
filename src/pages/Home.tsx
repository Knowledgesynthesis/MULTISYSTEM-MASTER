import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useProgress } from '@/store/progress';
import { topicMastery } from '@/lib/mastery';
import { PILLARS, PILLAR_ORDER as ORDER, TOPICS } from '@/content/topics';
import { QUESTIONS } from '@/content/questions';
import { CASES } from '@/content/cases';
import { Card } from '@/components/ui/Card';
import { Ring } from '@/components/ui/Ring';
import { TopicIcon } from '@/components/ui/TopicIcon';

const CHANGED = [
  'HIPAA right of access: 15 days instead of 30 from July 19, 2027, with free inspection and copies sent to a personal health app.',
  'Joint Commission National Performance Goals replaced the Patient Safety Goals in January 2026.',
  'Medical aid in dying is now legal in 13 states and DC, with Delaware, New York and Illinois added in 2026.',
  'The US lost measles elimination status in 2026 after 6,943 cases this year.',
  'CONSORT 2025 (30 items), SPIRIT 2025 and Core GRADE replace their older versions.',
  'Breast screening starts at 40, every 2 years to 74 (USPSTF 2024).',
];



export default function Home() {
  const p = useProgress();
  const ms = TOPICS.map((t) => ({ t, v: topicMastery(t.id, p) }));
  const overall = ms.reduce((a, m) => a + m.v, 0) / ms.length;
  const right = Object.entries(p.answers).filter(([, v]) => v).length;
  const next = ms.find((m) => m.v < 0.7)?.t ?? TOPICS[0];

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden p-5 sm:p-7">
        <div className="absolute -right-12 -top-12 h-52 w-52 rounded-full bg-primary/10" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-bold tracking-tight">BioEthics &amp; Population Lab</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">Biostatistics, epidemiology, evidence, patient safety, ethics and health law, built around things you can move and test. Every rule links to its source.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to={`/learn/${next.id}`} className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2 font-medium text-primary-foreground">{overall > 0 ? 'Continue' : 'Start'}: {next.name} <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/practice" className="inline-flex items-center gap-1 rounded-xl border px-4 py-2 font-medium">Quiz me</Link>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Ring value={overall} size={96} stroke={9} label={`Mastery ${Math.round(overall * 100)}%`} />
            <div className="text-sm text-muted-foreground"><div className="font-semibold text-foreground">Mastery</div>{right}/{QUESTIONS.length} questions<br />{Object.values(p.cases).filter(Boolean).length}/{CASES.length} cases</div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {ORDER.map((pid) => {
          const pl = PILLARS[pid];
          return (
            <Card key={pid} className="min-w-0 p-4">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-semibold" style={{ color: `hsl(${pl.hue} 60% 42%)` }}>{pl.name}</h2>
                <span className="text-xs text-muted-foreground">{pl.blurb}</span>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {ms.filter((m) => m.t.pillar === pid).map(({ t, v }) => (
                  <Link key={t.id} to={`/learn/${t.id}`} className="flex min-w-0 items-center gap-3 rounded-xl p-1.5 hover:bg-muted">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `hsl(${t.hue} 70% 50% / .15)` }}><TopicIcon name={t.icon} className="h-5 w-5" style={{ color: `hsl(${t.hue} 65% 40%)` }} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{t.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t.oneLiner}</span>
                    </span>
                    <Ring value={v} size={34} stroke={4} color={`hsl(${t.hue} 65% 45%)`} label={`${t.name} ${Math.round(v * 100)}%`} />
                  </Link>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="p-4">
        <h2 className="mb-3 font-semibold">What changed lately</h2>
        <ul className="grid gap-2 text-sm md:grid-cols-2">{CHANGED.map((c) => <li key={c} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{c}</li>)}</ul>
        <Link to="/sources" className="mt-3 inline-flex items-center gap-1 text-sm text-primary">Sources and what was checked <ArrowRight className="h-3 w-3" /></Link>
      </Card>
    </div>
  );
}
