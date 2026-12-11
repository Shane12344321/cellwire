import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Cpu, Dna, Search, Sparkles } from 'lucide-react';
import { CLINICAL_STORIES, type ClinicalStory } from './data/stories';
import { CellCanvas } from './components/CellCanvas';
import { AuditPanel } from './components/AuditPanel';
import { CypherDrawer } from './components/CypherDrawer';
import { BenchmarkModal } from './components/BenchmarkModal';
import type {
  BenchmarkResults,
  CellNode,
  CellSeed,
  CypherLogEntry,
  HybridHit,
  PathReceipt,
  ReboundCycleResult,
  SignedPathResult,
  SurgeryReport,
} from './types';

export function App() {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<string, { resolve: (v: any) => void; reject: (e: Error) => void }>>(new Map());

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [seed, setSeed] = useState<CellSeed | null>(null);
  const [hydrationMs, setHydrationMs] = useState<number>(0);
  const [parityOk, setParityOk] = useState<boolean>(false);

  const [activeStory, setActiveStory] = useState<ClinicalStory>(CLINICAL_STORIES[0]);
  const [plainEnglish, setPlainEnglish] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);

  const [bypassPaths, setBypassPaths] = useState<SignedPathResult[]>([]);
  const [reboundLoops, setReboundLoops] = useState<ReboundCycleResult[]>([]);
  const [apoptosisPaths, setApoptosisPaths] = useState<SignedPathResult[]>([]);
  const [drugGroundTruth, setDrugGroundTruth] = useState<Record<string, unknown>[]>([]);
  const [surgeryReport, setSurgeryReport] = useState<SurgeryReport | null>(null);

  const [selectedNode, setSelectedNode] = useState<CellNode | null>(null);
  const [structuralTwins, setStructuralTwins] = useState<HybridHit[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<PathReceipt | null>(null);
  const [logs, setLogs] = useState<CypherLogEntry[]>([]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchHits, setSearchHits] = useState<HybridHit[]>([]);
  const [showBench, setShowBench] = useState<boolean>(false);
  const [benchResults, setBenchResults] = useState<BenchmarkResults | null>(null);

  const callWorker = useCallback(<T = any,>(type: string, payload?: unknown): Promise<T> => {
    return new Promise((resolve, reject) => {
      const w = workerRef.current;
      if (!w) return reject(new Error('Worker not ready'));
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      pendingRef.current.set(id, { resolve, reject });
      w.postMessage({ id, type, payload });
    });
  }, []);

  const appendLogs = useCallback((newLogs: CypherLogEntry[]) => {
    setLogs((prev) => [...newLogs, ...prev].slice(0, 30));
  }, []);

  const loadStory = useCallback(
    async (story: ClinicalStory) => {
      setActiveStory(story);
      setSelectedReceipt(null);
      setSurgeryReport(null);
      setBusy(true);
      try {
        if (story.kind === 'surgery' && story.mutation) {
          const res = await callWorker<{ report: SurgeryReport; logs: CypherLogEntry[] }>('runSurgery', {
            mutation: story.mutation,
            drugs: story.surgeryDrugs ?? ['trametinib', 'everolimus'],
          });
          setSurgeryReport(res.report);
          setBypassPaths(res.report.proliferationPaths);
          setReboundLoops(res.report.reboundLoops);
          setApoptosisPaths(res.report.apoptosisPaths);
          setDrugGroundTruth([]);
          appendLogs(res.logs);
        } else {
          const res = await callWorker<{
            bypassPaths: SignedPathResult[];
            reboundLoops: ReboundCycleResult[];
            apoptosisPaths: SignedPathResult[];
            drugGroundTruth: Record<string, unknown>[];
            logs: CypherLogEntry[];
          }>('analyzeStory', {
            sources: story.sources,
            target: story.target,
            blockedNames: story.blockedNames,
            reboundAnchors: story.reboundAnchors,
            drugNames: story.drugNames,
          });
          setBypassPaths(res.bypassPaths);
          setReboundLoops(res.reboundLoops);
          setApoptosisPaths(res.apoptosisPaths);
          setDrugGroundTruth(res.drugGroundTruth);
          appendLogs(res.logs);
          const firstRec = res.reboundLoops[0]?.receipts?.[0] ?? res.bypassPaths[0]?.receipts?.[0] ?? null;
          setSelectedReceipt(firstRec);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [callWorker, appendLogs]
  );

  // Boot Dedicated Relate WASM Module Worker
  useEffect(() => {
    const worker = new Worker(new URL('./worker/relate.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (ev: MessageEvent) => {
      const { id, ok, data, error } = ev.data;
      const p = pendingRef.current.get(id);
      if (!p) return;
      pendingRef.current.delete(id);
      if (ok) p.resolve(data);
      else p.reject(new Error(error || 'Worker error'));
    };

    worker.onerror = (ev) => {
      setStatus('error');
      setErrorMsg(ev.message || 'Relate WASM worker crashed');
    };

    (async () => {
      try {
        const res = await callWorker<{
          hydrationMs: number;
          parityOk: boolean;
          seed: CellSeed;
        }>('init', { useOpfs: false });
        setSeed(res.seed);
        setHydrationMs(res.hydrationMs);
        setParityOk(res.parityOk);
        setStatus('ready');

        // Load benchmark JSON if present
        fetch('./data/benchmark_results.json')
          .then((r) => (r.ok ? r.json() : null))
          .then((b) => b && setBenchResults(b))
          .catch(() => {});

        await loadStory(CLINICAL_STORIES[0]);
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      worker.terminate();
    };
  }, [callWorker, loadStory]);

  const nodeByName = useMemo(() => {
    const m = new Map<string, CellNode>();
    for (const n of seed?.nodes ?? []) m.set(n.name, n);
    return m;
  }, [seed]);

  const handleSelectNode = useCallback(
    async (node: CellNode) => {
      setSelectedNode(node);
      try {
        const res = await callWorker<{ twins: HybridHit[]; log: CypherLogEntry }>('structuralTwins', {
          entityName: node.name,
        });
        setStructuralTwins(res.twins);
        appendLogs([res.log]);
      } catch {
        setStructuralTwins([]);
      }
    },
    [callWorker, appendLogs]
  );

  const handleSelectNodeByName = useCallback(
    (name: string) => {
      const n = nodeByName.get(name);
      if (n) handleSelectNode(n);
    },
    [nodeByName, handleSelectNode]
  );

  const handleRunSurgery = useCallback(
    async (mutation: 'KRAS_G12D' | 'BRAF_V600E' | 'PTEN_LOSS', drugs: string[]) => {
      setBusy(true);
      try {
        const res = await callWorker<{ report: SurgeryReport; logs: CypherLogEntry[] }>('runSurgery', {
          mutation,
          drugs,
        });
        setSurgeryReport(res.report);
        setBypassPaths(res.report.proliferationPaths);
        setReboundLoops(res.report.reboundLoops);
        setApoptosisPaths(res.report.apoptosisPaths);
        appendLogs(res.logs);
      } finally {
        setBusy(false);
      }
    },
    [callWorker, appendLogs]
  );

  const handleSearch = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!searchQuery.trim()) {
        setSearchHits([]);
        return;
      }
      try {
        const res = await callWorker<{ hits: HybridHit[]; log: CypherLogEntry }>('hybridSearch', {
          q: searchQuery.trim(),
        });
        setSearchHits(res.hits);
        appendLogs([res.log]);
      } catch {
        setSearchHits([]);
      }
    },
    [searchQuery, callWorker, appendLogs]
  );

  const handleCustomCypher = useCallback(
    async (cypher: string) => {
      try {
        const res = await callWorker<{ rows: unknown[]; log: CypherLogEntry }>('customCypher', { cypher });
        appendLogs([res.log]);
        return { rows: res.rows };
      } catch (err) {
        return { rows: [], error: err instanceof Error ? err.message : String(err) };
      }
    },
    [callWorker, appendLogs]
  );

  const mutationNodeName =
    activeStory.kind === 'surgery'
      ? surgeryReport?.mutation === 'BRAF_V600E'
        ? 'BRAF'
        : surgeryReport?.mutation === 'PTEN_LOSS'
          ? 'PTEN'
          : 'KRAS'
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#060b14] text-slate-100">
      {/* Top Header */}
      <header className="relative z-30 border-b border-slate-800/90 bg-slate-950/85 backdrop-blur-md px-4 py-2.5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-500 flex items-center justify-center text-slate-950 shadow-lg shadow-cyan-500/20">
              <Dna className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white">CellWire</h1>
                <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-emerald-950/90 text-emerald-300 border border-emerald-800/70">
                  {status === 'ready' && seed
                    ? `Relate WASM v1.6.0 · ${seed.manifest.counts.nodes.toLocaleString()} nodes · ${seed.manifest.counts.total_relationships.toLocaleString()} edges · ${hydrationMs}ms${parityOk ? ' · parity ✓' : ''}`
                    : status === 'error'
                      ? 'Engine Error'
                      : 'Hydrating Relate WASM…'}
                </span>
              </div>
              <p className="text-[11.5px] text-slate-400">
                Inside a Living Human Cell — Cancer Drug Bypasses &amp; Paradoxical Feedback Loops on Embedded Cypher 25
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Hybrid Fulltext Search */}
            <form onSubmit={handleSearch} className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search cell (EGFR, AKT, mTOR)…"
                className="w-56 pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700/90 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              {searchHits.length > 0 && (
                <div className="absolute left-0 mt-1.5 w-80 rounded-xl border border-slate-700 bg-slate-950 shadow-2xl z-40 p-2 space-y-1">
                  <div className="flex items-center justify-between px-2 py-1 text-[10px] font-mono text-cyan-400">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Cypher 25 FULLTEXT SEARCH
                    </span>
                    <button type="button" onClick={() => setSearchHits([])} className="text-slate-400 hover:text-white cursor-pointer">
                      close
                    </button>
                  </div>
                  {searchHits.map((h) => (
                    <button
                      type="button"
                      key={h.id}
                      onClick={() => {
                        handleSelectNodeByName(h.name);
                        setSearchHits([]);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800/80 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">
                          {h.name} {h.role_label && <span className="text-cyan-300 font-normal">· {h.role_label}</span>}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{h.compartment}</span>
                      </div>
                      {h.neighbors.length > 0 && (
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          Connected: {h.neighbors.join(', ')}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* Plain English / Molecular Toggle */}
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs">
              <button
                onClick={() => setPlainEnglish(true)}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  plainEnglish ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Plain English
              </button>
              <button
                onClick={() => setPlainEnglish(false)}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  !plainEnglish ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Molecular
              </button>
            </div>

            {/* 32-Case Benchmark Button */}
            {benchResults && (
              <button
                onClick={() => setShowBench(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/50 transition cursor-pointer"
              >
                <Award className="w-3.5 h-3.5 text-amber-400" />
                Benchmark ({(benchResults.arms.relate_cypher25.accuracy * 100).toFixed(0)}% vs{' '}
                {(benchResults.arms.flat_tfidf_rag.accuracy * 100).toFixed(0)}% RAG)
              </button>
            )}
          </div>
        </div>

        {/* 4 Guided Clinical Story Tabs */}
        <div className="max-w-[1600px] mx-auto mt-2.5 flex flex-wrap items-center gap-2">
          {CLINICAL_STORIES.map((st) => {
            const active = st.id === activeStory.id;
            return (
              <button
                key={st.id}
                disabled={status !== 'ready' || busy}
                onClick={() => loadStory(st)}
                className={`text-xs px-3.5 py-1.5 rounded-xl border transition cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500/25 to-emerald-500/20 border-cyan-400 text-white font-bold shadow-md shadow-cyan-950/50'
                    : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {st.shortTitle}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 grid lg:grid-cols-12 gap-4 min-h-0">
        {status === 'loading' ? (
          <div className="lg:col-span-12 flex flex-col items-center justify-center py-28 text-slate-300 gap-3">
            <Cpu className="w-10 h-10 text-cyan-400 animate-pulse" />
            <div className="text-sm font-semibold">Booting Relate v1.6.0 WebAssembly engine &amp; hydrating SIGNOR 4.0…</div>
            <div className="text-xs text-slate-500">100% client-side in a dedicated Web Worker — zero server calls</div>
          </div>
        ) : status === 'error' ? (
          <div className="lg:col-span-12 rounded-xl border border-rose-800 bg-rose-950/30 p-6 text-rose-200">
            <h2 className="font-bold text-base mb-1">Failed to initialize Relate WASM</h2>
            <p className="text-xs font-mono">{errorMsg}</p>
          </div>
        ) : (
          <>
            <div className="lg:col-span-8 min-h-[520px] lg:h-[calc(100vh-215px)]">
              <CellCanvas
                nodes={seed?.nodes ?? []}
                edges={seed?.regulates ?? []}
                focusNodeNames={activeStory.focusNodes}
                blockedNames={activeStory.blockedNames}
                mutationNode={mutationNodeName}
                bypassPaths={bypassPaths}
                reboundLoops={reboundLoops}
                apoptosisPaths={apoptosisPaths}
                plainEnglish={plainEnglish}
                selectedNodeId={selectedNode?.id ?? null}
                selectedReceipt={selectedReceipt}
                onSelectNode={handleSelectNode}
                onSelectEdge={setSelectedReceipt}
              />
            </div>

            <div className="lg:col-span-4 lg:h-[calc(100vh-215px)]">
              <AuditPanel
                story={activeStory}
                plainEnglish={plainEnglish}
                bypassPaths={bypassPaths}
                reboundLoops={reboundLoops}
                apoptosisPaths={apoptosisPaths}
                drugGroundTruth={drugGroundTruth}
                surgeryReport={surgeryReport}
                selectedNode={selectedNode}
                structuralTwins={structuralTwins}
                selectedReceipt={selectedReceipt}
                onRunSurgery={handleRunSurgery}
                onSelectReceipt={setSelectedReceipt}
                onSelectNodeByName={handleSelectNodeByName}
                busy={busy}
              />
            </div>
          </>
        )}
      </main>

      {/* Bottom Live Cypher 25 Inspector */}
      <CypherDrawer logs={logs} onRunCustom={handleCustomCypher} />

      {/* 32-Case Benchmark Modal */}
      {showBench && <BenchmarkModal results={benchResults} onClose={() => setShowBench(false)} />}
    </div>
  );
}

export default App;
