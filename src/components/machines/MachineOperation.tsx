import { machineOperation } from '@/lib/machine-operation';
import styles from './MachineOperation.module.css';

export default function MachineOperation({ slug, title }: { slug: string; title: string }) {
  const operation = machineOperation(slug);
  if (!operation) return null;
  return (
    <section id="machine-operation" className={styles.section} aria-labelledby="machine-operation-heading">
      <div className="container">
        <div className={styles.heading}>
          <div>
            <span className="section-label">From infeed to finished pack</span>
            <h2 id="machine-operation-heading">How the {title.toLowerCase()} works</h2>
          </div>
          <p>{operation.summary}</p>
        </div>
        <ol className={styles.steps}>
          {operation.steps.map((step, index) => <li key={step}>
            <span className={styles.number} aria-hidden="true">0{index + 1}</span>
            <h3>{step}</h3>
          </li>)}
        </ol>
        <div className={styles.trial}>
          <div><strong>Prove the fit with your product.</strong><p>{operation.check}</p></div>
          <a href="#product-enquiry" className="btn btn-primary">Discuss a sample trial</a>
        </div>
      </div>
    </section>
  );
}
