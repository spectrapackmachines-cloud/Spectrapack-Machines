import styles from './MachineYouTube.module.css';

import { demos } from '@/lib/machine-demos';

export function demosFirst<T>(items: T[], slug: (item: T) => string): T[] {
  const linked: T[] = [];
  const others: T[] = [];
  for (const item of items) (demos.has(slug(item)) ? linked : others).push(item);
  return [...linked, ...others];
}

export default function MachineYouTube({ slug, title, active = true }: {
  slug?: string;
  title: string;
  active?: boolean;
}) {
  const id = slug && demos.get(slug);
  if (!id) return null;
  return (
    <a className={styles.demo} href={'https://www.youtube.com/watch?v=' + id}
      target="_blank" rel="noopener noreferrer" tabIndex={active ? undefined : -1}
      aria-label={`Watch ${title} on YouTube (opens in a new tab)`}>
      <svg aria-hidden="true" width="21" height="16" viewBox="0 0 24 18">
        <rect y="1" width="24" height="16" rx="5" fill="#e00000" />
        <path d="M10 5v8l7-4z" fill="white" />
      </svg>
      YouTube
    </a>
  );
}
