import type { ReactNode } from 'react';

export default function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-4 mb-6 border-b border-line">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="text-sm text-ink-soft mt-1 max-w-prose">{description}</p>}
      </div>
      {action}
    </div>
  );
}
