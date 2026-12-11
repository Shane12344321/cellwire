import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleHelp,
  CirclePlay,
  Dna,
  GitBranch,
  Network,
  Repeat2,
  Route,
  Search,
  ShieldCheck,
  SquareTerminal,
  ChevronUp,
  Database,
  X,
} from 'lucide-react';
import { Walkthrough, needsWalkthrough, rememberVisit } from './components/Walkthrough';
import { Dialog } from './components/Dialog';
import { Evidence, Guide, NodeDetail } from './components/Details';
import { CLINICAL_STORIES, type ClinicalStory } from './data/stories';
import { CellCanvas } from './components/CellCanvas';
import { AuditPanel } from './components/AuditPanel';
import { CypherDrawer } from './components/CypherDrawer';
import { BenchmarkModal } from './components/BenchmarkModal';
import type {
  CellNode,
  CellSeed,
  CypherLogEntry,
  HybridHit,
  PathReceipt,
  ReboundCycleResult,
  SignedPathResult,
  SurgeryReport,
  VerificationResults,
} from './types';

const navigation = [
  { label: 'EGFR bypass', Icon: Route },
  { label: 'mTOR rebound', Icon: Repeat2 },
  { label: 'BRAF feedback', Icon: GitBranch },
  { label: 'Mutation lab', Icon: Dna },
];
export type Track = 'bypass' | 'feedback' | 'apoptosis';
export function App() {
  const [walking, setWalking] = useState(needsWalkthrough);
  const replayButton = useRef<HTMLButtonElement>(null);
  const exitWalkthrough = useCallback(() => {
    rememberVisit();
    setWalking(false);
    requestAnimationFrame(() => replayButton.current?.focus({ preventScroll: true }));
  }, []);
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<string, { resolve: (v: any) => void; reject: (e: Error) => void }>>(
    new Map(),
  );

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [seed, setSeed] = useState<CellSeed | null>(null);
  const [hydrationMs, setHydrationMs] = useState<number>(0);
  const [parityOk, setParityOk] = useState<boolean>(false);

  const [activeStory, setActiveStory] = useState<ClinicalStory>(CLINICAL_STORIES[0]);
  const [drugApplied, setDrugApplied] = useState<boolean>(true);
  const [plainEnglish, setPlainEnglish] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);

  const [bypassPaths, setBypassPaths] = useState<SignedPathResult[]>([]);
  const [reboundLoops, setReboundLoops] = useState<ReboundCycleResult[]>([]);
  const [apoptosisPaths, setApoptosisPaths] = useState<SignedPathResult[]>([]);
  const [drugGroundTruth, setDrugGroundTruth] = useState<Record<string, unknown>[]>([]);
  const [surgeryReport, setSurgeryReport] = useState<SurgeryReport | null>(null);
  const [track, setTrack] = useState<Track>('bypass');
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<number | null>(null);
  const [dialog, setDialog] = useState<'search' | 'help' | 'console' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searched, setSearched] = useState(false);
  const selectedId = useRef('');
  const searchId = useRef(0);
  const choose = useCallback((kind: Track, i = 0) => {
    setStep(null);
    setIndex(i);
    setTrack(kind);
  }, []);

  const [selectedNode, setSelectedNode] = useState<CellNode | null>(null);
  const [structuralTwins, setStructuralTwins] = useState<HybridHit[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<PathReceipt | null>(null);
  const [logs, setLogs] = useState<CypherLogEntry[]>([]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchHits, setSearchHits] = useState<HybridHit[]>([]);
  const [showBench, setShowBench] = useState<boolean>(false);
  const [benchResults, setBenchResults] = useState<VerificationResults | null>(null);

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
    setLogs((prev) => [...newLogs, ...prev].slice(0, 40));
  }, []);

  const analyze = useCallback(
    async (story: ClinicalStory, applyDrug: boolean) => {
      const res = await callWorker<{
        bypassPaths: SignedPathResult[];
        reboundLoops: ReboundCycleResult[];
        apoptosisPaths: SignedPathResult[];
        drugGroundTruth: Record<string, unknown>[];
        logs: CypherLogEntry[];
      }>('analyzeStory', {
        sources: applyDrug ? story.sources : story.baselineSources,
        target: story.target,
        blockedNames: applyDrug ? story.blockedNames : [],
        reboundAnchors: applyDrug ? story.reboundAnchors : [],
        drugNames: applyDrug ? story.drugNames : [],
      });

      appendLogs(res.logs);
      return res;
    },
    [appendLogs, callWorker],
  );
  const getWalkthroughPath = useCallback(
    async (applied: boolean) => {
      const { bypassPaths } = await analyze(CLINICAL_STORIES[0], applied);
      return bypassPaths[0];
    },
    [analyze],
  );

  const loadStory = useCallback(
    async (story: ClinicalStory, applyDrug = true) => {
      setActiveStory(story);
      setDrugApplied(applyDrug);
      choose('bypass');
      setFailed(null);
      setSelectedReceipt(null);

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
          const res = await analyze(story, applyDrug);
          setBypassPaths(res.bypassPaths);
          setReboundLoops(res.reboundLoops);
          setApoptosisPaths(res.apoptosisPaths);
          setDrugGroundTruth(res.drugGroundTruth);
          if (res.reboundLoops.length) choose('feedback');
          setSurgeryReport(null);
        }
      } catch (err) {
        setFailed(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [callWorker, appendLogs, choose, analyze],
  );

  // Boot Dedicated Relate WASM Module Worker (passes document.baseURI so Vite dev, preview, & GH Pages all resolve!)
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
      for (const pending of pendingRef.current.values()) pending.reject(new Error('Worker stopped'));
      pendingRef.current.clear();
      setStatus('error');
      setErrorMsg(ev.message || 'Relate WASM worker crashed');
    };

    (async () => {
      try {
        const res = await callWorker<{
          hydrationMs: number;
          parityOk: boolean;
          seed: CellSeed;
        }>('init', { useOpfs: false, baseUri: document.baseURI });
        setSeed(res.seed);
        setHydrationMs(res.hydrationMs);
        setParityOk(res.parityOk);
        setStatus('ready');

        const benchUrl = new URL('data/benchmark_results.json', document.baseURI).href;
        fetch(benchUrl)
          .then((r) => (r.ok ? r.json() : null))
          .then((b) => b && setBenchResults(b))
          .catch(() => {});

        await loadStory(CLINICAL_STORIES[0], true);
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      worker.terminate();
      pendingRef.current.clear();
    };
  }, [callWorker, loadStory]);

  const nodeByName = useMemo(() => {
    const m = new Map<string, CellNode>();
    for (const n of seed?.nodes ?? []) m.set(n.name, n);
    return m;
  }, [seed]);

  const handleSelectNode = useCallback(
    async (node: CellNode) => {
      selectedId.current = node.id;
      setStructuralTwins([]);
      setSelectedNode(node);
      setStep(null);
      try {
        const res = await callWorker<{ twins: HybridHit[]; log: CypherLogEntry }>('structuralTwins', {
          entityName: node.name,
        });
        if (selectedId.current === node.id) setStructuralTwins(res.twins);
        appendLogs([res.log]);
      } catch {
        if (selectedId.current === node.id) setStructuralTwins([]);
      }
    },
    [callWorker, appendLogs],
  );

  const handleSelectNodeByName = useCallback(
    (name: string) => {
      const n = nodeByName.get(name);
      if (n) handleSelectNode(n);
    },
    [nodeByName, handleSelectNode],
  );

  const handleRunSurgery = useCallback(
    async (mutation: 'KRAS_G12D' | 'BRAF_V600E' | 'PTEN_LOSS', drugs: string[]) => {
      setBusy(true);
      choose('bypass');
      setFailed(null);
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
      } catch (err) {
        setFailed(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [callWorker, appendLogs, choose],
  );

  const closeDialog = () => setDialog(null);
  const openSearch = useCallback(() => {
    setSearchQuery('');
    setSearchHits([]);
    setSearched(false);
    setDialog('search');
  }, []);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (walking) {
        if (e.key === 'Escape' && !document.querySelector('dialog[open]')) exitWalkthrough();
        return;
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'k' &&
        status === 'ready' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault();
        openSearch();
      }
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [openSearch, status, walking, exitWalkthrough]);

  useEffect(() => {
    const id = ++searchId.current;
    const q = searchQuery.trim();
    setSearched(false);
    setSearchHits([]);
    setSearchError(false);
    setSearching(!!q);
    if (!q || dialog !== 'search') return;
    const timer = setTimeout(async () => {
      try {
        const res = await callWorker<{ hits: HybridHit[]; log: CypherLogEntry }>('hybridSearch', { q });
        if (searchId.current === id) {
          setSearchHits(res.hits);
          appendLogs([res.log]);
        }
      } catch {
        if (searchId.current === id) setSearchError(true);
      } finally {
        if (searchId.current === id) {
          setSearching(false);
          setSearched(true);
        }
      }
    }, 160);
    return () => clearTimeout(timer);
  }, [searchQuery, dialog, appendLogs, callWorker]);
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
    [callWorker, appendLogs],
  );

  const groups = { bypass: bypassPaths, feedback: reboundLoops, apoptosis: apoptosisPaths };
  const route = groups[track][index];
  useEffect(() => {
    if (step === null || !route || dialog || showBench) return;
    const timer = setTimeout(() => setStep(step >= route.hops ? null : step + 1), 1300);
    return () => clearTimeout(timer);
  }, [step, route, dialog, showBench]);
  const selectId = (id: string) => {
    const node = seed?.nodes.find((n) => n.id === id);
    if (node) {
      closeDialog();
      handleSelectNode(node);
    }
  };
  const counts = seed?.manifest.counts;
  const inspectEdge = (receipt: PathReceipt) => {
    setStep(null);
    setSelectedReceipt(receipt);
  };
  const checks = benchResults?.oracle_checks,
    suite = benchResults?.integration_suite;
  const accent =
    track === 'feedback'
      ? '#f6a5fa'
      : track === 'apoptosis'
        ? '#9ecaff'
        : drugApplied
          ? '#ffce70'
          : '#64efd0';
  const lab = activeStory.kind === 'surgery';
  const mutation = lab ? surgeryReport?.mutation.split('_')[0] : undefined;
  const ready = status === 'ready' && !!seed;
  return (
    <div
      className={walking ? 'workspace walking' : 'workspace'}
      style={{ '--path': accent } as React.CSSProperties}
    >
      <header className="mast">
        <h1>
          <img width="38" height="38" src="./mark.svg" alt="" />
          CellWire
        </h1>
        {walking ? (
          <button className="skip-tour" onClick={exitWalkthrough}>
            Skip walkthrough <X />
          </button>
        ) : (
          <>
            <nav aria-label="Scenarios">
              {CLINICAL_STORIES.map((story, i) => {
                const { Icon, label } = navigation[i];
                return (
                  <button
                    key={story.id}
                    aria-pressed={activeStory === story}
                    disabled={!ready || busy}
                    onClick={() => {
                      if (activeStory !== story) loadStory(story);
                    }}
                  >
                    <Icon />
                    {label}
                  </button>
                );
              })}
            </nav>
            <div className="tools">
              <button
                ref={replayButton}
                className="start-tour"
                disabled={!ready || busy}
                onClick={() => {
                  setStep(null);
                  setWalking(true);
                }}
              >
                <CirclePlay /> Walkthrough
              </button>
              <button disabled={!ready} className="search" onClick={openSearch} aria-label="Search molecules">
                <Search />
                <span>Search molecules</span>
                <kbd>⌘ K</kbd>
              </button>
              <button
                className="icon"
                aria-label="Explorer guide"
                title="Explorer guide"
                onClick={() => setDialog('help')}
              >
                <CircleHelp />
              </button>
            </div>
          </>
        )}
      </header>
      {status === 'error' ? (
        <div className="loading">
          <h2>Couldn’t start Relate</h2>
          <p>{errorMsg}</p>
          <button className="primary" onClick={() => location.reload()}>
            Retry
          </button>
        </div>
      ) : !ready ? (
        <div className="loading">
          <img src="./mark.svg" width="66" alt="" />
          Loading signaling network…
        </div>
      ) : (
        <>
          {walking && !busy && (
            <Walkthrough
              seed={seed}
              after={
                activeStory === CLINICAL_STORIES[0] && drugApplied && !failed ? bypassPaths[0] : undefined
              }
              getPath={getWalkthroughPath}
              onExit={exitWalkthrough}
              onSelect={handleSelectNode}
              onEdge={inspectEdge}
              paused={!!selectedNode || !!selectedReceipt}
            />
          )}
          {walking && busy && <div className="loading">Finding the signal…</div>}
          <main hidden={walking}>
            <CellCanvas
              nodes={seed.nodes}
              edges={seed.regulates}
              focus={activeStory.focusNodes}
              route={busy || failed ? undefined : route}
              blocked={drugApplied ? activeStory.blockedNames : []}
              mutation={mutation}
              loss={surgeryReport?.mutation === 'PTEN_LOSS'}
              step={step}
              track={track}
              drugApplied={drugApplied}
              onSelect={handleSelectNode}
              onEdge={inspectEdge}
              plain={plainEnglish}
              setPlain={setPlainEnglish}
            />
            {failed ? (
              <aside className="loading">
                <p>{failed}</p>
                <button className="primary" onClick={() => loadStory(activeStory, drugApplied)}>
                  Retry scenario
                </button>
              </aside>
            ) : (
              <AuditPanel
                key={activeStory.id}
                story={activeStory}
                applied={drugApplied}
                apply={(v) => loadStory(activeStory, v)}
                plain={plainEnglish}
                groups={groups}
                track={track}
                index={index}
                choose={choose}
                step={step}
                toggle={() => setStep(step === null ? 0 : null)}
                drugs={drugGroundTruth}
                report={surgeryReport}
                run={handleRunSurgery}
                busy={busy}
                select={handleSelectNodeByName}
                evidence={inspectEdge}
                nodes={nodeByName}
              />
            )}
          </main>
        </>
      )}
      <footer className="status">
        <div title={`Initialization took ${hydrationMs} ms`}>
          <i className={parityOk ? 'online' : ''} />
          <b>Relate WASM</b>
          <span className="version">v{seed?.manifest.relate_version}</span>
          {counts && (
            <span className="counts">
              <Database />
              {counts.nodes.toLocaleString()} nodes <Network />
              {counts.total_relationships.toLocaleString()} edges
            </span>
          )}
          {ready && !parityOk && <strong className="rose">Count mismatch</strong>}
        </div>
        <div>
          <button
            aria-label="Verification report"
            onClick={() => setShowBench(true)}
            disabled={!checks || !suite}
          >
            <ShieldCheck />
            <span>Verification</span>
            {checks && suite && (
              <b>
                {checks.signed_bfs_passed + checks.adversarial_regressions_passed + suite.passed}/
                {checks.signed_bfs_total + checks.adversarial_regressions_total + suite.total}
              </b>
            )}
          </button>
          <button
            disabled={!ready || busy}
            aria-label="Cypher inspector"
            onClick={() => setDialog('console')}
          >
            <SquareTerminal />
            Cypher<span> inspector</span>
            <ChevronUp />
          </button>
        </div>
      </footer>
      {dialog === 'search' && (
        <Dialog title="Search molecules" onClose={closeDialog}>
          <form
            className="field"
            onSubmit={(e) => {
              e.preventDefault();
              if (searchHits.length) selectId(searchHits[0].id);
            }}
          >
            <Search />
            <input
              aria-label="Search by name or role"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or role…"
            />
            {searchQuery && (
              <button type="button" aria-label="Clear" onClick={() => setSearchQuery('')}>
                <X />
              </button>
            )}
          </form>
          <div className="rows">
            {searchHits.map((h) => (
              <button key={h.id} onClick={() => selectId(h.id)}>
                <div>
                  <b>{h.name}</b> · {h.role_label}
                  <small>{h.neighbors?.join(', ')}</small>
                </div>
                <small>{h.compartment}</small>
              </button>
            ))}
            {searching
              ? 'Searching…'
              : searchError
                ? 'Search failed. Try a different term.'
                : searched && !searchHits.length
                  ? 'No results. Try another name.'
                  : !searchQuery.trim()
                    ? 'Try EGFR, growth antenna or AKT.'
                    : ''}
          </div>
        </Dialog>
      )}
      {dialog === 'help' && (
        <Dialog title="CellWire guide" onClose={closeDialog}>
          <Guide />
        </Dialog>
      )}
      <CypherDrawer
        logs={logs}
        open={dialog === 'console'}
        close={closeDialog}
        onRunCustom={handleCustomCypher}
      />
      {showBench && <BenchmarkModal results={benchResults} onClose={() => setShowBench(false)} />}
      {selectedNode && (
        <NodeDetail
          node={selectedNode}
          key={selectedNode.id}
          twins={structuralTwins}
          select={selectId}
          close={() => setSelectedNode(null)}
        />
      )}
      {selectedReceipt && (
        <Dialog title="Interaction evidence" onClose={() => setSelectedReceipt(null)}>
          <Evidence receipt={selectedReceipt} />
        </Dialog>
      )}
    </div>
  );
}
export default App;
