import styles from './page.module.css';

export const LEAD_LIST_PAGE_SIZE = 100;

export default function LeadListPagination({ page, total, onChange }: {
  page: number; total: number; onChange: (page: number) => void;
}) {
  const pages = Math.ceil(total / LEAD_LIST_PAGE_SIZE);
  if (pages <= 1) return null;
  return <nav className={styles.loadMore} aria-label="Lead list pages">
    <span>{(page - 1) * LEAD_LIST_PAGE_SIZE + 1}–{Math.min(page * LEAD_LIST_PAGE_SIZE, total)} of {total} matching leads</span>
    <button className="btn btn-outline btn-sm" disabled={page === 1} onClick={() => onChange(page - 1)}>Previous</button>
    <label>Page <select aria-label="Lead list page" value={page} onChange={event => onChange(Number(event.target.value))}>
      {Array.from({ length: pages }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} of {pages}</option>)}
    </select></label>
    <button className="btn btn-outline btn-sm" disabled={page === pages} onClick={() => onChange(page + 1)}>Next</button>
  </nav>;
}
