import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, RotateCcw } from 'lucide-react';
import { CLINICAL_STORIES } from '../data/stories';
import type { CellNode, CellSeed, PathReceipt, SignedPathResult } from '../types';
import { CellCanvas } from './CellCanvas';
import { MoleculeIcon } from './MoleculeIcon';

const visitKey = 'cellwire.walkthrough.v1';
export function needsWalkthrough() {
  try {
    return localStorage.getItem(visitKey) !== '1';
  } catch {
    return true;
  }
}
export function rememberVisit() {
  try {
    localStorage.setItem(visitKey, '1');
  } catch {
    // Private browsing can disable storage. Still let the visitor leave the tour.
  }
}

interface TourProps {
  seed: CellSeed;
  after?: SignedPathResult;
  getPath: (applied: boolean) => Promise<SignedPathResult>;
  onExit: () => void;
  onSelect: (node: CellNode) => void;
  onEdge: (edge: PathReceipt) => void;
  paused: boolean;
}

const story = CLINICAL_STORIES[0];
const actions = ['Follow the signal', 'Block EGFR', 'Check the evidence', 'Explore CellWire'];

export function Walkthrough({ seed, after, getPath, onExit, onSelect, onEdge, paused }: TourProps) {
  const [paths, setPaths] = useState<SignedPathResult[]>([]);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const [applied, setApplied] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const lesson = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const route = paths[applied ? 1 : 0];

  useEffect(() => {
    let cancelled = false;
    // Use the same live query as the explorer, without changing the visitor's chosen scenario.
    async function load() {
      try {
        const before = await getPath(false);
        if (cancelled) return;
        const blocked = after ?? (await getPath(true));
        if (cancelled) return;
        if (!before?.receipts.length || !blocked?.receipts.length) setError(true);
        else setPaths([before, blocked]);
      } catch {
        if (!cancelled) setError(true);
      }
    }
    // Strict Mode can immediately discard the first mount.
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [getPath, after]);

  useEffect(() => {
    if (!route || step === null || paused) return;
    const timer = setTimeout(() => setStep(step < route.hops ? step + 1 : null), 1300);
    return () => clearTimeout(timer);
  }, [route, step, paused]);

  useEffect(() => {
    if (lesson.current) lesson.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
    if (paths.length) window.scrollTo(0, 0);
  }, [page, paths]);

  if (error)
    return (
      <div className="loading" role="alert">
        <p>We couldn’t load both routes for this walkthrough.</p>
        <button className="primary" onClick={onExit}>
          Open explorer
        </button>
      </div>
    );
  if (!route)
    return (
      <div role="status" className="loading">
        Finding the signal…
      </div>
    );

  const go = (next: number) => {
    setPage(next);
    // Keep the selected comparison when inspecting its evidence and coming back.
    if (next < 2) setApplied(false);
    if (next === 2 && page === 1) setApplied(true);
    setStep(next === 1 || next === 2 ? 0 : null);
  };
  const source = paths[1].nodeNames[0];
  const receipt = route.receipts[0];
  const nodeAt = (index: number) => seed.nodes.find((n) => n.id === route.nodeIds[index]);
  const titles = [
    'What tells a cell to divide?',
    'How the signal travels',
    applied ? 'A second way in' : 'The original route',
    'What backs this arrow?',
  ];

  return (
    <main className="walkthrough" style={{ '--path': applied ? '#ffce70' : '#64efd0' } as CSSProperties}>
      <CellCanvas
        guideFocus={page === 0 ? 'start' : page === 3 ? 'evidence' : 'route'}
        nodes={seed.nodes}
        edges={seed.regulates}
        focus={story.focusNodes}
        blocked={applied ? story.blockedNames : []}
        drugApplied={applied}
        route={route}
        step={step}
        loss={false}
        track="bypass"
        onSelect={onSelect}
        onEdge={onEdge}
        plain
        setPlain={() => {}}
      />
      <aside ref={lesson} className="lesson" aria-label="CellWire walkthrough">
        <div className="lesson-inner">
          <div className="tour-progress" id="tour-progress">
            Step {page + 1} of {actions.length}
            <div aria-hidden="true">
              {actions.map((label, i) => (
                <i key={label} className={i <= page ? 'filled' : ''} />
              ))}
            </div>
          </div>
          <div className="lesson-copy" key={page}>
            <h2 ref={heading} tabIndex={-1} aria-describedby="tour-progress tour-message">
              {titles[page]}
            </h2>
            {page === 0 && (
              <>
                <p id="tour-message">
                  Follow a growth signal through this cell. Then try blocking its starting point to see if the
                  message still gets through.
                </p>
                <div className="tour-start">
                  <MoleculeIcon node={nodeAt(0)} />
                  <div>
                    <h3>Meet {route.nodeNames[0]}</h3>
                    <p>This protein acts like an antenna. It picks up the signal at the cell’s surface.</p>
                  </div>
                </div>
              </>
            )}
            {page === 1 && (
              <>
                <p id="tour-message">
                  The <strong>green arrows</strong> show proteins passing the message along. The final label,{' '}
                  <b>proliferation</b>, means cells divide.
                </p>
                <div className="tour-relay">
                  {route.nodeNames.map((name, i) => (
                    <div key={i} className={step === i ? 'here' : step !== null && step < i ? 'ahead' : ''}>
                      <MoleculeIcon node={nodeAt(i)} />
                      {i === route.hops ? 'Division' : name}
                      {i < route.hops && <ArrowRight aria-hidden="true" />}
                    </div>
                  ))}
                </div>
                <div className="tour-question">
                  <button className="retrace" onClick={() => setStep(0)}>
                    <RotateCcw /> Replay signal
                  </button>
                  <p>If a drug blocks EGFR, can the cell still get the message to divide?</p>
                </div>
              </>
            )}
            {page === 2 && (
              <>
                <p id="tour-message">
                  {applied ? (
                    <>
                      The <span className="rose">red ×</span> marks EGFR as blocked. The{' '}
                      <strong>gold route</strong> starts at {source} and still leads to cell division. That’s
                      a <b>bypass</b>.
                    </>
                  ) : (
                    <>
                      Before the drug, <strong>EGFR</strong> picks up the signal. Follow the green arrows to
                      cell division, then switch to <b>After drug</b> to see what changes.
                    </>
                  )}
                </p>
                <div className="segments compare" role="group" aria-label="Compare routes">
                  {[false, true].map((value) => (
                    <button
                      key={String(value)}
                      aria-pressed={applied === value}
                      onClick={() => {
                        setApplied(value);
                        setStep(0);
                      }}
                    >
                      {value ? 'After drug' : 'Before drug'}
                    </button>
                  ))}
                </div>
                <div className="tour-result" aria-live="polite">
                  <MoleculeIcon node={nodeAt(0)} />
                  <div>
                    <b>{route.nodeNames[0]}</b>
                    <small>{applied ? 'New start' : 'Original start'}</small>
                  </div>
                  <ArrowRight />
                  <MoleculeIcon node={nodeAt(route.hops)} />
                  <div>
                    <b>Division</b>
                    <small>Same endpoint</small>
                  </div>
                </div>
                <p className="tour-tip">Use the same two buttons in the explorer to compare routes.</p>
              </>
            )}
            {page === 3 && (
              <>
                <p id="tour-message">
                  The highlighted arrow means{' '}
                  <strong>
                    {receipt.from} {receipt.sign > 0 ? 'activates' : 'inhibits'} {receipt.to}
                  </strong>
                  . Select the arrow or open its record below to see the source.
                </p>
                <button className="tour-source" onClick={() => onEdge(receipt)}>
                  <BookOpen />
                  <span>
                    View evidence
                    <small>
                      {receipt.pmids.length ? 'PubMed ' + receipt.pmids[0] : 'Interaction record'}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
                <p className="tour-tip">
                  Try another scenario at the top of the explorer. Select a molecule to learn its role or an
                  arrow to check its source.
                </p>
                <p className="tour-note">
                  The map shows possible routes. It can’t predict how a patient will respond.
                </p>
              </>
            )}
          </div>
          <div className="tour-actions">
            {page > 0 && (
              <button className="previous" onClick={() => go(page - 1)}>
                <ArrowLeft /> Back
              </button>
            )}
            <button
              className="primary"
              onClick={() => (page === actions.length - 1 ? onExit() : go(page + 1))}
            >
              {actions[page]}
              <ArrowRight />
            </button>
          </div>
        </div>
      </aside>
    </main>
  );
}
