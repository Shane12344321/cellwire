import React from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  GitBranch,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  CellNode,
  HybridHit,
  PathReceipt,
  ReboundCycleResult,
  SignedPathResult,
  SurgeryReport,
} from '../types';
import type { ClinicalStory } from '../data/stories';

interface AuditPanelProps {
  story: ClinicalStory;
  plainEnglish: boolean;
  bypassPaths: SignedPathResult[];
  reboundLoops: ReboundCycleResult[];
  apoptosisPaths: SignedPathResult[];
  drugGroundTruth: Record<string, unknown>[];
  surgeryReport: SurgeryReport | null;
  selectedNode: CellNode | null;
  structuralTwins: HybridHit[];
  selectedReceipt: PathReceipt | null;
  onRunSurgery: (mutation: 'KRAS_G12D' | 'BRAF_V600E' | 'PTEN_LOSS', drugs: string[]) => void;
  onSelectReceipt: (r: PathReceipt) => void;
  onSelectNodeByName: (name: string) => void;
  busy: boolean;
}

export const AuditPanel: React.FC<AuditPanelProps> = ({
  story,
  plainEnglish,
  bypassPaths,
  reboundLoops,
  apoptosisPaths,
  drugGroundTruth,
  surgeryReport,
  selectedNode,
  structuralTwins,
  selectedReceipt,
  onRunSurgery,
  onSelectReceipt,
  onSelectNodeByName,
  busy,
}) => {
  const [surgMutation, setSurgMutation] = React.useState<'KRAS_G12D' | 'BRAF_V600E' | 'PTEN_LOSS'>('KRAS_G12D');
  const [surgDrugs, setSurgDrugs] = React.useState<string[]>(['trametinib', 'everolimus']);

  const toggleDrug = (d: string) => {
    setSurgDrugs((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto pr-1">
      {/* Story Narrative Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 bg-cyan-950/80 border border-cyan-800/60 px-2 py-0.5 rounded-full">
            {story.drugBadge}
          </span>
          <span className="text-[11px] text-slate-400 font-mono">SIGNOR 4.0 · CC BY 4.0</span>
        </div>
        <h2 className="text-base font-bold text-white leading-snug">
          {plainEnglish ? story.plainTitle : story.molecularTitle}
        </h2>
        <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
          {plainEnglish ? story.plainTakeaway : story.molecularTakeaway}
        </p>
      </div>

      {/* Surgery Controls (Story 4) */}
      {story.kind === 'surgery' && (
        <div className="rounded-xl border border-orange-800/60 bg-orange-950/25 p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-orange-300 mb-2">
            <FlaskConical className="w-4 h-4" />
            Multi-Statement BEGIN / ROLLBACK Surgery
          </div>
          <div className="grid grid-cols-3 gap-1.5 mb-2.5">
            {(['KRAS_G12D', 'BRAF_V600E', 'PTEN_LOSS'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setSurgMutation(m)}
                className={`text-[11px] font-mono py-1.5 px-2 rounded-lg border transition ${
                  surgMutation === m
                    ? 'bg-orange-600/30 border-orange-400 text-orange-100 font-bold'
                    : 'bg-slate-900/80 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-400 mb-1.5">Select drug combo cut inside tx:</div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {['erlotinib', 'cetuximab', 'crizotinib', 'vemurafenib', 'trametinib', 'everolimus', 'alpelisib'].map((d) => (
              <button
                key={d}
                onClick={() => toggleDrug(d)}
                className={`text-[11px] px-2 py-1 rounded-md border transition ${
                  surgDrugs.includes(d)
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <button
            disabled={busy}
            onClick={() => onRunSurgery(surgMutation, surgDrugs)}
            className="w-full flex items-center justify-center gap-2 text-xs font-bold py-2 px-3 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 transition disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Run BEGIN → 4-Query Audit → ROLLBACK
          </button>

          {surgeryReport && (
            <div className="mt-3 pt-2.5 border-t border-orange-900/60 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Mutated edges deleted:</span>
                <span className="font-mono text-orange-300">
                  {surgeryReport.removedBrakes} brakes + {surgeryReport.severedDrugEdges} drug cuts
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Surviving Proliferation tracks:</span>
                <span className={`font-mono font-bold ${surgeryReport.proliferationPaths.length === 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {surgeryReport.proliferationPaths.length}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>TP53 → Apoptosis intact:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {surgeryReport.apoptosisPaths.length > 0 ? `YES (${surgeryReport.apoptosisPaths.length} paths)` : 'NO'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] bg-emerald-950/60 border border-emerald-800/60 rounded-lg px-2.5 py-1.5 text-emerald-200">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Rollback Parity
                </span>
                <span className="font-mono">
                  {surgeryReport.preChecksum.digest} == {surgeryReport.postRollbackChecksum.digest} ({surgeryReport.elapsedMs}ms)
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bypass Paths Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <GitBranch className="w-3.5 h-3.5" />
            Active Bypass Tracks ({bypassPaths.length})
          </div>
          <span className="text-[10px] font-mono text-slate-400">Cypher 25 QPP SHORTEST</span>
        </div>
        {bypassPaths.length === 0 ? (
          <div className="text-xs text-emerald-300 flex items-center gap-1.5 bg-emerald-950/40 border border-emerald-800/50 rounded-lg p-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            No activating mechanistic bypass paths found to {story.target}!
          </div>
        ) : (
          <div className="space-y-2">
            {bypassPaths.slice(0, 3).map((p, idx) => (
              <div key={idx} className="rounded-lg bg-slate-950/75 border border-amber-900/50 p-2.5">
                <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono text-amber-200">
                  {p.nodeNames.map((nm, i) => (
                    <React.Fragment key={i}>
                      <button
                        onClick={() => onSelectNodeByName(nm)}
                        className="px-1.5 py-0.5 rounded bg-amber-950/80 hover:bg-amber-900/80 border border-amber-800/60 cursor-pointer"
                      >
                        {nm}
                      </button>
                      {i < p.nodeNames.length - 1 && (
                        <span
                          onClick={() => p.receipts[i] && onSelectReceipt(p.receipts[i])}
                          className="text-amber-500 cursor-pointer hover:text-amber-300"
                          title="Click to inspect phosphorylation & PubMed receipt"
                        >
                          →
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-400">
                  <span>{p.hops} hops · net sign {p.netSign > 0 ? '+1 (activates)' : '−1 (inhibits)'}</span>
                  {p.receipts[0]?.pmids?.[0] && (
                    <a
                      href={`https://pubmed.ncbi.nlm.nih.gov/${p.receipts[0].pmids[0]}/`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-400 hover:underline inline-flex items-center gap-0.5"
                    >
                      PMID:{p.receipts[0].pmids[0]} <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Paradoxical Negative-Feedback Rebound Loops */}
      {reboundLoops.length > 0 && (
        <div className="rounded-xl border border-fuchsia-900/60 bg-fuchsia-950/20 p-3.5">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-300">
              <AlertTriangle className="w-3.5 h-3.5" />
              Paradoxical Rebound Loops ({reboundLoops.length})
            </div>
            <span className="text-[10px] font-mono text-fuchsia-400/80">TRAIL net = −1</span>
          </div>
          <div className="space-y-2">
            {reboundLoops.slice(0, 3).map((c, idx) => (
              <div key={idx} className="rounded-lg bg-slate-950/80 border border-fuchsia-900/50 p-2.5">
                <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono text-fuchsia-200">
                  {c.nodeNames.map((nm, i) => (
                    <React.Fragment key={i}>
                      <button
                        onClick={() => onSelectNodeByName(nm)}
                        className="px-1.5 py-0.5 rounded bg-fuchsia-950/80 hover:bg-fuchsia-900/80 border border-fuchsia-800/60 cursor-pointer"
                      >
                        {nm}
                      </button>
                      {i < c.nodeNames.length - 1 && (
                        <span
                          onClick={() => c.receipts[i] && onSelectReceipt(c.receipts[i])}
                          className={`cursor-pointer font-bold ${c.receipts[i]?.sign < 0 ? 'text-rose-400' : 'text-emerald-400'}`}
                        >
                          {c.receipts[i]?.sign < 0 ? '−|' : '→'}
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <div className="mt-1 text-[10.5px] text-slate-400">
                  {c.hops}-hop negative feedback · residues:{' '}
                  <span className="font-mono text-fuchsia-300">
                    {c.receipts.flatMap((r) => r.residues).slice(0, 4).join(', ') || 'direct'}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {drugGroundTruth.some((d) => Number(d.sign) > 0) && (
            <div className="mt-2.5 text-[11px] bg-emerald-950/50 border border-emerald-800/60 rounded-lg p-2 text-emerald-200">
              <strong>Primary Wet-Lab Corroboration in SIGNOR:</strong>{' '}
              {drugGroundTruth
                .filter((d) => Number(d.sign) > 0)
                .slice(0, 2)
                .map((d) => `${String(d.drug)} up-regulates ${String(d.target)} (score ${String(d.score)})`)
                .join(' · ')}
            </div>
          )}
        </div>
      )}

      {/* Selected Edge Receipt Inspector */}
      {selectedReceipt && (
        <div className="rounded-xl border border-cyan-800/60 bg-slate-900/90 p-3.5 text-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono font-bold text-cyan-300">
              {selectedReceipt.from} {selectedReceipt.sign > 0 ? '→' : '−|'} {selectedReceipt.to}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
              {selectedReceipt.timescale} · score {selectedReceipt.score}
            </span>
          </div>
          <div className="text-slate-300 mb-1">
            <strong>Mechanism:</strong> {selectedReceipt.mechanism}
            {selectedReceipt.residues.length > 0 && (
              <> · <strong>Residues:</strong> <code className="text-amber-300">{selectedReceipt.residues.join(', ')}</code></>
            )}
          </div>
          {selectedReceipt.sentence && (
            <p className="text-[11px] text-slate-400 italic leading-relaxed mb-1.5">“{selectedReceipt.sentence}”</p>
          )}
          <div className="flex flex-wrap gap-2">
            {selectedReceipt.pmids.map((pm) => (
              <a
                key={pm}
                href={`https://pubmed.ncbi.nlm.nih.gov/${pm}/`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-cyan-400 hover:underline inline-flex items-center gap-0.5"
              >
                PubMed:{pm} <ExternalLink className="w-2.5 h-2.5" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Selected Node + Vector Structural Twins */}
      {selectedNode && (
        <div className="rounded-xl border border-slate-700/80 bg-slate-900/85 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-bold text-white text-sm">{selectedNode.name}</span>
              {selectedNode.role_label && (
                <span className="ml-2 text-cyan-300 font-medium">{selectedNode.role_label}</span>
              )}
            </div>
            <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
              {selectedNode.compartment}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            All compartments: <span className="text-slate-300">{selectedNode.compartments.join(', ')}</span> ·
            in={selectedNode.in_deg}, out={selectedNode.out_deg}
          </div>
          {structuralTwins.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-slate-800">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-indigo-300 mb-1.5">
                <Sparkles className="w-3 h-3" />
                Structural Role Twins (Relate Cypher 25 VECTOR SEARCH)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {structuralTwins.slice(0, 5).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => onSelectNodeByName(t.name)}
                    className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-950/70 border border-indigo-800/60 text-indigo-200 hover:bg-indigo-900/80 cursor-pointer"
                  >
                    {t.name} <span className="text-indigo-400">{(t.score * 100).toFixed(0)}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Apoptosis Gauge + Honest Limits */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center justify-between text-emerald-300 font-semibold">
          <span className="inline-flex items-center gap-1">
            <Activity className="w-3.5 h-3.5" />
            Emergency Brake (TP53 → Apoptosis)
          </span>
          <span className="font-mono">{apoptosisPaths.length} intact tracks</span>
        </div>
        <div className="pt-1.5 border-t border-slate-800/80 leading-relaxed">
          <strong className="text-slate-300">Honest Limits:</strong> Signed path products detect <em>structural causal potential</em> in curated SIGNOR 4.0 signaling topology—not quantitative ODE kinetics or tissue-specific gene expression. Edges preserve <code className="text-slate-300">timescale</code> (<code className="text-slate-300">fast_ptm</code> vs <code className="text-slate-300">slow_expression</code>) and <code className="text-slate-300">assay_tax_id</code> provenance.
        </div>
      </div>
    </div>
  );
};
