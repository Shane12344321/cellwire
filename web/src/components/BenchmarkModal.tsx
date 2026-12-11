import React from 'react';
import { Award, CheckCircle2, X, XCircle } from 'lucide-react';
import type { BenchmarkResults } from '../types';

interface BenchmarkModalProps {
  results: BenchmarkResults | null;
  onClose: () => void;
}

export const BenchmarkModal: React.FC<BenchmarkModalProps> = ({ results, onClose }) => {
  if (!results) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-700 bg-[#081221] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                {results.total_cases}-Case Clinical Oncology Resistance Benchmark
              </h2>
              <p className="text-xs text-slate-400">
                Reproducible via <code className="text-cyan-300">node pipeline/build_and_verify_native.mjs</code> against <code className="text-cyan-300">data/cell.rl</code> (zero paid API keys)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Top 3 Arm Score Cards */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-700/70 bg-emerald-950/35 p-4">
              <div className="text-xs font-semibold text-emerald-300">Relate Cypher 25 Signed Graph</div>
              <div className="text-3xl font-extrabold text-white mt-1">
                {(results.arms.relate_cypher25.accuracy * 100).toFixed(1)}%
              </div>
              <div className="text-xs text-emerald-200/80 mt-0.5">
                {results.arms.relate_cypher25.correct}/{results.arms.relate_cypher25.total} passed · avg {results.arms.relate_cypher25.avg_ms} ms
              </div>
            </div>
            <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-4">
              <div className="text-xs font-semibold text-slate-300">1-Hop Drug-Target Lookup</div>
              <div className="text-3xl font-extrabold text-amber-300 mt-1">
                {(results.arms.one_hop_table.accuracy * 100).toFixed(1)}%
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {results.arms.one_hop_table.correct}/{results.arms.one_hop_table.total} passed (blind to multi-hop bypass/cycles)
              </div>
            </div>
            <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-4">
              <div className="text-xs font-semibold text-slate-300">Flat TF-IDF / Vector RAG</div>
              <div className="text-3xl font-extrabold text-rose-300 mt-1">
                {(results.arms.flat_tfidf_rag.accuracy * 100).toFixed(1)}%
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {results.arms.flat_tfidf_rag.correct}/{results.arms.flat_tfidf_rag.total} passed (similarity ≠ signed causal path)
              </div>
            </div>
          </div>

          {/* By Category */}
          <div className="rounded-xl border border-slate-800 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10.5px]">
                <tr>
                  <th className="px-3.5 py-2.5">Clinical Category</th>
                  <th className="px-3.5 py-2.5 text-right">Relate Cypher 25</th>
                  <th className="px-3.5 py-2.5 text-right">1-Hop Table</th>
                  <th className="px-3.5 py-2.5 text-right">Flat TF-IDF RAG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {Object.entries(results.by_category).map(([cat, row]) => (
                  <tr key={cat} className="bg-slate-950/60">
                    <td className="px-3.5 py-2 font-medium text-slate-200">{cat}</td>
                    <td className="px-3.5 py-2 text-right font-mono font-bold text-emerald-400">
                      {row.relate_cypher25}/{row.total}
                    </td>
                    <td className="px-3.5 py-2 text-right font-mono text-amber-300">
                      {row.one_hop_table}/{row.total}
                    </td>
                    <td className="px-3.5 py-2 text-right font-mono text-rose-300">
                      {row.flat_tfidf_rag}/{row.total}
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
                  <th className="px-3 py-2">Clinical Question</th>
                  <th className="px-3 py-2 text-center">Relate</th>
                  <th className="px-3 py-2 text-center">1-Hop</th>
                  <th className="px-3 py-2 text-center">RAG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {results.cases.map((c) => (
                  <tr key={c.id} className="bg-slate-950/50">
                    <td className="px-3 py-2 font-mono text-[10.5px] text-slate-400 whitespace-nowrap">{c.id}</td>
                    <td className="px-3 py-2">
                      <div className="text-slate-200">{c.question}</div>
                      <div className="text-[10.5px] font-mono text-cyan-400/90 mt-0.5">{c.relate_evidence}</div>
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.relate_pass ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mx-auto" /> : <XCircle className="w-4 h-4 text-rose-400 mx-auto" />}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.one_hop_pass ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mx-auto" /> : <XCircle className="w-4 h-4 text-rose-400 mx-auto" />}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.rag_pass ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mx-auto" /> : <XCircle className="w-4 h-4 text-rose-400 mx-auto" />}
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
