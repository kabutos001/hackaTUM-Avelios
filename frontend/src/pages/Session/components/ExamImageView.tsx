import type { ExaminationImage } from '../../../types/api';

interface ExamImageViewProps {
  image: ExaminationImage;
  label: string;
}

/** The image itself, for the student to read, with its licence credit. */
export default function ExamImageView({ image, label }: ExamImageViewProps) {
  return (
    <figure className="mt-4">
      <a href={image.url} target="_blank" rel="noreferrer" title="Open full size">
        <img
          src={image.url}
          alt={label}
          className="border-vip-line w-full rounded-xl border bg-black object-contain"
        />
      </a>
      <figcaption className="text-vip-muted mt-1.5 text-[0.7rem]">
        Image:{' '}
        <a href={image.source} target="_blank" rel="noreferrer" className="underline">
          {image.author}
        </a>
        , {image.license}, via Wikimedia Commons
      </figcaption>
    </figure>
  );
}
