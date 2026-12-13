import { NOT_CONFIRMED, SOURCES } from '@/content/sources';
import { useProgress } from '@/store/progress';
import { Button } from '@/components/ui/Button';

export default function Sources() {
  const reset = useProgress((s) => s.reset);
  const sorted = [...SOURCES].sort((a, b) => b.year - a.year || a.label.localeCompare(b.label));
  const partial = SOURCES.filter((s) => s.note).length;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sources and how they were checked</h1>
        <p className="mt-1 text-muted-foreground">Formulas, definitions, regulations, cases and guidance were checked against the primary text (eCFR, Federal Register, court opinions, CDC, USPSTF, Cochrane, reporting-guideline papers, AMA Code) in December 2026. Every fact links to its source. An asterisk marks one of the {partial} sources read only as an abstract or summary.</p>
      </div>
      <section className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
        <h2 className="font-semibold">Not confirmed in full text</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{NOT_CONFIRMED.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">{SOURCES.length} sources</h2>
        <ul className="divide-y rounded-2xl border">
          {sorted.map((s) => (
            <li key={s.id} className="flex items-start gap-3 p-3 text-sm">
              <span className="w-12 shrink-0 font-semibold tabular-nums text-muted-foreground">{s.year}</span>
              <span className="min-w-0 flex-1">
                <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">{s.label}</a>
                {s.note && <span className="block text-xs text-muted-foreground">* {s.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-2xl border p-4 text-sm">
        <h2 className="font-semibold">Your progress</h2>
        <p className="mt-1 text-muted-foreground">Saved in this browser only. Works offline after the first visit.</p>
        <Button variant="outline" className="mt-3" onClick={() => { if (confirm('Clear all progress?')) reset(); }}>Reset progress</Button>
      </section>
    </div>
  );
}
