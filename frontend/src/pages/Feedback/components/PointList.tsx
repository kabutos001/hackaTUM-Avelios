export default function PointList({ title, points }: { title: string; points: string[] }) {
  if (points.length === 0) return null;
  return (
    <section>
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
        {points.map((point) => (
          <li key={point} className="text-sm text-gray-700">
            {point}
          </li>
        ))}
      </ul>
    </section>
  );
}
