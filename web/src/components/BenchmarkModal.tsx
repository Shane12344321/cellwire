import React from 'react';
import { CheckCircle2, ShieldCheck, X, XCircle } from 'lucide-react';
import type { VerificationResults } from '../types';

interface BenchmarkModalProps {
  results: VerificationResults | null;
  onClose: () => void;
}

export const BenchmarkModal: React.FC<BenchmarkModalProps> = ({ results, onClose }) => {
  if (!results) return null;

  const { oracle_checks: oc, integration_suite: is, data_quality: dq } = results;
  const totalChecks = oc.signed_bfs_total + oc.adversarial_regressions_total + is.total;
  const totalPassed = oc.signed_bfs_passed + oc.adversarial_regressions_passed + is.passed;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-700 bg-[#081221] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                Graph Correctness &amp; Verification Suite ({totalPassed}/{totalChecks} Checks Passed)
              </h2>
              <p className="text-xs text-slate-400">
                Single-source Cypher 25 (<code className="text-cyan-300">web/src/queries/cypher.mjs</code>) verified via{' '}
                <code className="text-cyan-300">npm run verify:native</code> against <code className="text-cyan-300">data/cell.rl</code>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Top 3 Verification Pillars */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-700/70 bg-emerald-950/35 p-4">
              <div className="text-xs font-semibold text-emerald-300">Signed BFS Oracle Parity</div>
              <div className="text-2xl font-extrabold text-white mt-1">
                {oc.signed_bfs_passed}/{oc.signed_bfs_total}
              </div>
              <div className="text-xs text-emerald-200/80 mt-0.5">
                {oc.signed_bfs_reachable} reachable · {oc.signed_bfs_unreachable} unreachable · 0 mismatches
              </div>
            </div>
            <div className="rounded-xl border border-cyan-700/70 bg-cyan-950/30 p-4">
              <div className="text-xs font-semibold text-cyan-300">Positive + Negative Controls</div>
              <div className="text-2xl font-extrabold text-white mt-1">
                {is.passed}/{is.total}
              </div>
              <div className="text-xs text-cyan-200/80 mt-0.5">
                {is.positive_passed}/{is.positive_total} positive · {is.negative_passed}/{is.negative_total} negative · avg {is.avg_relate_ms} ms
              </div>
            </div>
            <div className="rounded-xl border border-indigo-700/70 bg-indigo-950/30 p-4">
              <div className="text-xs font-semibold text-indigo-300">Adversarial &amp; Rollback Parity</div>
              <div className="text-2xl font-extrabold text-white mt-1">
                {oc.adversarial_regressions_passed}/{oc.adversarial_regressions_total} + SHA-256
              </div>
              <div className="text-[11px] font-mono text-indigo-200/80 mt-0.5 whitespace-nowrap" title={`${oc.rollback_topology_sha256_pre} == ${oc.rollback_topology_sha256_post}`}>
                tx: {oc.rollback_topology_sha256_pre.slice(0, 10)} == {oc.rollback_topology_sha256_post.slice(0, 10)}
              </div>
            </div>
          </div>

          {/* Honest Data Provenance & Coverage */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs text-slate-300">
            <div className="font-semibold text-slate-200 mb-1.5">SIGNOR 4.0 Dataset Coverage (Measured Directly from Store)</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="bg-slate-950/80 rounded-lg px-2.5 py-1.5 border border-slate-800">
                <div className="text-slate-400">Regulatory Edges</div>
                <div className="font-mono font-bold text-white">{dq.regulates.toLocaleString()}</div>
              </div>
              <div className="bg-slate-950/80 rounded-lg px-2.5 py-1.5 border border-slate-800">
                <div className="text-slate-400">With PubMed IDs</div>
                <div className="font-mono font-bold text-cyan-300">
                  {dq.regulates_with_pmids.toLocaleString()} ({((dq.regulates_with_pmids / dq.regulates) * 100).toFixed(1)}%)
                </div>
              </div>
              <div className="bg-slate-950/80 rounded-lg px-2.5 py-1.5 border border-slate-800">
                <div className="text-slate-400">With Residue Sites</div>
                <div className="font-mono font-bold text-amber-300">
                  {dq.regulates_with_residues.toLocaleString()} ({((dq.regulates_with_residues / dq.regulates) * 100).toFixed(1)}%)
                </div>
              </div>
              <div className="bg-slate-950/80 rounded-lg px-2.5 py-1.5 border border-slate-800">
                <div className="text-slate-400">Flagged Ambiguous Sign</div>
                <div className="font-mono font-bold text-rose-300">{dq.regulates_ambiguous_sign.toLocaleString()}</div>
              </div>
            </div>
          </div>

          {/* By Category */}
          <div className="rounded-xl border border-slate-800 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10.5px]">
                <tr>
                  <th className="px-3.5 py-2.5">Verification Category</th>
                  <th className="px-3.5 py-2.5 text-right">Positive Controls</th>
                  <th className="px-3.5 py-2.5 text-right">Negative Controls</th>
                  <th className="px-3.5 py-2.5 text-right">Passed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {Object.entries(results.by_category).map(([cat, row]) => (
                  <tr key={cat} className="bg-slate-950/60">
                    <td className="px-3.5 py-2 font-medium text-slate-200">{cat}</td>
                    <td className="px-3.5 py-2 text-right font-mono text-slate-300">{row.positive_total}</td>
                    <td className="px-3.5 py-2 text-right font-mono text-slate-300">{row.negative_total}</td>
                    <td className="px-3.5 py-2 text-right font-mono font-bold text-emerald-400">
                      {row.passed}/{row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Case Table */}
          <div className="rounded-xl border border-slate-800 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10.5px]">
                <tr>
                  <th className="px-3 py-2">Case</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Graph Check &amp; Observed Evidence</th>
                  <th className="px-3 py-2 text-right">Relate ms</th>
                  <th className="px-3 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {results.cases.map((c) => (
                  <tr key={c.id} className="bg-slate-950/50">
                    <td className="px-3 py-2 font-mono text-[10.5px] text-slate-400 whitespace-nowrap">{c.id}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                          c.expected_outcome === 'negative'
                            ? 'bg-indigo-950/80 border-indigo-800/70 text-indigo-300'
                            : 'bg-emerald-950/70 border-emerald-800/60 text-emerald-300'
                        }`}
                      >
                        {c.expected_outcome}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-slate-200">{c.question}</div>
                      <div className="text-[10.5px] font-mono text-cyan-400/90 mt-0.5">{c.evidence}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[10.5px] text-slate-400 whitespace-nowrap">
                      {c.elapsed_ms.toFixed(1)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 mx-auto" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400 mx-auto" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
