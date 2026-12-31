import styles from './MachineYouTube.module.css';

// Public demos from @SpectrapackMachines. Match the displayed machine, never a category guess.
const demos = new Map([
  ['automatic-web-sealer-with-shrink-tunnel-box', 'vRTH8c58LgA'],
  ['automatic-web-sealer-with-shrink-tunnel-bottles', 'nMFK3LHtfgw'],
  ['semi-automatic-web-sealer-with-shrink-tunnel', 'nwnB5cqE2Mc'],
  ['web-sealer-machine', 'WW4X_4SluR4'],
  ['fully-automatic-l-sealer-with-shrink-tunnel-machine', '8cvWZHpwrNM'],
  ['automatic-l-sealer-spalst-303', '8cvWZHpwrNM'],
  ['l-sealer-with-shrink-tunnel-machine', '3oNJkF_m9fc'],
  ['l-sealer-with-shrink-tunnel-machine-indian', '3oNJkF_m9fc'],
  ['automatic-carton-taping-with-box-strapping', 'MVkHUaFmAek'],
  ['pallet-stretch-wrapping', 'uyzJ4GshFRw'],
  ['pallet-stretch-wrapping-machine', 'uyzJ4GshFRw'],
  ['pallet-stretch-wrap-machine', 'uyzJ4GshFRw'],
  ['shrink-tunnel-machine', 'XBY67GoNAac'],
  ['portable-shrink-tunnel', 'gWhVor-O5pA'],
  ['chamber-shrink-tunnel', '5HdIoeW86Rg'],
  ['piston-paste-filling-machine', 'igdtTdbg_Yc'],
  ['band-sealer-machine', 'bAX3m4_Q0jE'],
]);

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
