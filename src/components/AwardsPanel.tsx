import { Trophy } from 'lucide-react';
import type { Insights } from '@shared/insights';
import { prettyDate, prettyRange } from '@shared/periods';
import { Section, TableWrap, classLabel } from '@/components/ui';

type A = Insights['awards']['last'];
const JOKES = ['Please hold your applause.', 'Certificate not included.', 'No trophy was harmed in the making of this award.', 'Nominations were not required.', 'Acceptance speech: "I forgot my ID."'];
const who = (d: A['defaulters'][number]) => `${d.name} (${classLabel(d.class, d.section)})`;

function Winner({ title, a, live }: { title: string; a: A; live?: boolean }) {
  return (
    <div className="p-4">
      <div className="text-xs text-ink-soft">{title}</div>
      {a.defaulters.length === 0 ? (
        <p className="mt-2 text-sm font-medium">{a.entries ? 'Nobody caught more than once. A quiet one.' : 'No entries yet.'}</p>
      ) : (
        <div className="mt-2 flex gap-3 items-start">
          <span className="h-10 w-10 rounded bg-kvs grid place-items-center shrink-0" aria-hidden><Trophy size={20} /></span>
          <div>
            {a.defaulters.map((d) => <div key={d.studentId} className="font-semibold leading-tight">{who(d)}</div>)}
            <div className="text-sm text-ink-soft mt-0.5">{a.defaulters[0].entries} entries on {a.defaulters[0].days} {a.defaulters[0].days === 1 ? 'day' : 'days'}{a.defaulters.length > 1 ? ` · ${a.defaulters.length}-way tie` : ''}{live ? ' so far' : ''}</div>
          </div>
        </div>
      )}
      <div className="text-xs text-ink-mute mt-3">{prettyRange({ from: a.weekStart, to: a.weekEnd })}</div>
    </div>
  );
}

export default function AwardsPanel({ awards, history = false }: { awards: Insights['awards']; history?: boolean }) {
  const { last, current } = awards, joke = JOKES[Math.abs(Date.parse(last.weekStart) / 86400000 / 7 | 0) % JOKES.length];
  return (
    <Section title="Defaulter of the Week" note={`${joke} Counts repeat recordings only and ignores possible duplicates. Needs 2 or more entries to win.`} className="lg:col-span-2">
      <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line">
        <Winner title="Last week's champion" a={last} />
        <Winner title="Leading this week" a={current} live />
        <div className="p-4">
          <div className="text-xs text-ink-soft">Last week's other awards</div>
          <dl className="mt-2 text-sm space-y-2">
            <div><dt className="text-ink-mute text-xs">Class of the Week</dt><dd className="font-semibold">{last.topClass ? `Class ${last.topClass.class} · ${last.topClass.entries} entries` : 'None'}</dd></div>
            <div><dt className="text-ink-mute text-xs">Reason of the Week</dt><dd className="font-semibold">{last.topReason ? `${last.topReason.reason} · ${last.topReason.entries}` : 'None'}</dd></div>
          </dl>
        </div>
      </div>
      {history && (
        <div className="border-t border-line">
          <h3 className="px-4 pt-3 text-sm font-semibold">Hall of fame</h3>
          <TableWrap><thead><tr>{['Week starting', 'Defaulter of the Week', 'Entries', 'Class of the Week', 'Reason of the Week'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{awards.history.map((a) => (
              <tr key={a.weekStart}><td className="td whitespace-nowrap">{prettyDate(a.weekStart)}</td>
                <td className="td">{a.defaulters.length ? a.defaulters.map(who).join(', ') : <span className="text-ink-mute">{a.entries ? 'No repeat defaulter' : 'No entries'}</span>}</td>
                <td className="td tabular-nums">{a.defaulters[0]?.entries ?? ''}</td><td className="td">{a.topClass ? `Class ${a.topClass.class}` : ''}</td><td className="td">{a.topReason?.reason ?? ''}</td></tr>))}</tbody></TableWrap>
        </div>
      )}
    </Section>
  );
}
