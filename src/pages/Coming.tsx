import PageHeader from '@/components/PageHeader';

/** Honest placeholder for pages built in later phases. No fake data. */
export default function Coming({ title, phase, note }: { title: string; phase: number; note: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="panel p-6 max-w-xl">
        <p className="text-sm font-medium">Not built yet (Phase {phase})</p>
        <p className="text-sm text-ink-soft mt-1">{note}</p>
      </div>
    </>
  );
}
