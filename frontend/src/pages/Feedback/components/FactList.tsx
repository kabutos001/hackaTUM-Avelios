import type { FeedbackFact } from '../../../types/api';

interface FactListProps {
  title: string;
  facts: FeedbackFact[];
  emptyText: string;
}

export default function FactList({ title, facts, emptyText }: FactListProps) {
  return (
    <section>
      <h2 className="text-base font-semibold text-gray-900">
        {title} ({facts.length})
      </h2>
      {facts.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">{emptyText}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {facts.map((fact) => (
            <li key={fact.topic} className="rounded-xl border border-gray-200 px-3 py-2">
              <p className="text-sm font-medium text-gray-900">
                {fact.topic}
                {fact.key && (
                  <span className="bg-vip-tile-purple text-vip-purple ml-2 rounded-full px-2 py-0.5 text-xs">
                    key
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-sm text-gray-600">{fact.fact}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
