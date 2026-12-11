import type { VerificationResults } from '../types';
import { Dialog } from './Dialog';

export function BenchmarkModal({
  results,
  onClose,
}: {
  results: VerificationResults | null;
  onClose: () => void;
}) {
  if (!results) return null;
  const { oracle_checks: o, integration_suite: s, data_quality: d } = results;
  return (
    <Dialog title="Graph verification" onClose={onClose} wide>
      <p>
        Saved report · Relate {results.relate_version} · {new Date(results.generated_at).toLocaleDateString()}
      </p>
      <div className="report">
        <div>
          <strong>
            {o.signed_bfs_passed}/{o.signed_bfs_total}
          </strong>
          Signed BFS checks
        </div>
        <div>
          <strong>
            {s.passed}/{s.total}
          </strong>
          Integration checks
        </div>
        <div>
          <strong>
            {o.adversarial_regressions_passed}/{o.adversarial_regressions_total}
          </strong>
          Regression checks
        </div>
      </div>
      <p>
        {o.signed_bfs_reachable} reachable · {o.signed_bfs_unreachable} unreachable · {s.positive_passed}/
        {s.positive_total} positive and {s.negative_passed}/{s.negative_total} negative controls ·{' '}
        {s.avg_relate_ms} ms average
      </p>
      <details>
        <summary>Rollback topology {o.rollback_parity_verified ? 'verified' : 'mismatch'}</summary>
        <pre>
          {[
            o.rollback_topology_sha256_pre,
            o.rollback_topology_sha256_mutated,
            o.rollback_topology_sha256_post,
          ].join('\n')}
        </pre>
      </details>
      <h3>SIGNOR 4.0 coverage</h3>
      <p>
        {d.regulates.toLocaleString()} regulatory links · {d.regulates_with_pmids.toLocaleString()} with
        citations · {d.regulates_with_residues.toLocaleString()} with residues · {d.regulates_ambiguous_sign}{' '}
        with conflicting signs
      </p>
      {Object.entries(results.by_category).map(([category, c]) => (
        <details key={category}>
          <summary>
            {category} · {c.passed}/{c.total}
          </summary>
          {results.cases
            .filter((t) => t.category === category)
            .map((t) => (
              <article key={t.id}>
                <small className={t.passed ? 'mint' : 'rose'}>
                  {t.id} · {t.expected_outcome} · {t.passed ? 'Passed' : 'Failed'} · {t.elapsed_ms.toFixed(1)}{' '}
                  ms
                </small>
                <p>{t.question}</p>
                <p>{t.evidence}</p>
              </article>
            ))}
        </details>
      ))}
      <p>
        Reproduce from the web directory with <code>npm run verify:native</code>. This rebuilds the native
        store and report.
      </p>
    </Dialog>
  );
}
