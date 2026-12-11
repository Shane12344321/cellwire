import { MoleculeIcon } from './MoleculeIcon';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pill,
  Play,
  RotateCcw,
  Square,
  Activity,
  GitBranch,
} from 'lucide-react';
import type { CellNode, SignedPathResult, SurgeryReport, PathReceipt } from '../types';
import type { Track } from '../App';
import type { ClinicalStory } from '../data/stories';
import { Dialog } from './Dialog';
import { Evidence, RouteList } from './Details';

interface PanelProps {
  story: ClinicalStory;
  applied: boolean;
  apply: (applied: boolean) => void;
  plain: boolean;
  groups: Record<Track, SignedPathResult[]>;
  track: Track;
  index: number;
  choose: (track: Track, index?: number) => void;
  step: number | null;
  toggle: () => void;
  drugs: Record<string, unknown>[];
  report: SurgeryReport | null;
  run: (mutation: NonNullable<ClinicalStory['mutation']>, drugs: string[]) => void;
  busy: boolean;
  select: (name: string) => void;
  evidence: (r: PathReceipt) => void;
  nodes: Map<string, CellNode>;
}
const names: Record<Track, string> = {
  feedback: 'Feedback loops',
  bypass: 'Bypass paths',
  apoptosis: 'Apoptosis paths',
};
const titles = {
  bypass: 'EGFR bypass',
  combo: 'BRAF feedback',
  rebound: 'mTOR rebound',
  surgery: 'Mutation lab',
};
const mutations = ['KRAS_G12D', 'BRAF_V600E', 'PTEN_LOSS'] as const;
const drugsList = [
  'erlotinib',
  'cetuximab',
  'crizotinib',
  'vemurafenib',
  'trametinib',
  'everolimus',
  'alpelisib',
];

function Lab({ report, run, busy, story }: PanelProps) {
  const [cuts, setCuts] = useState(story.surgeryDrugs ?? []);
  const mutation = mutations.find((m) => m === report?.mutation) ?? mutations[0];
  return (
    <div className="lab">
      <div className="segments">
        {mutations.map((m) => (
          <button disabled={busy} key={m} aria-pressed={m === mutation} onClick={() => run(m, cuts)}>
            {m.replace('_', ' ')}
          </button>
        ))}
      </div>
      <fieldset disabled={busy}>
        <legend>Drug selection</legend>
        {drugsList.map((d) => (
          <button
            aria-pressed={cuts.includes(d)}
            key={d}
            onClick={() => setCuts(cuts.includes(d) ? cuts.filter((c) => c !== d) : [...cuts, d])}
          >
            {d}
          </button>
        ))}
      </fieldset>
      <button disabled={busy} className="primary" onClick={() => run(mutation, cuts)}>
        <RotateCcw />
        Run audit and roll back
      </button>
      {report && (
        <>
          <p>
            {report.mutation.replace('_', ' ')} · {report.drugs.join(' + ') || 'No drugs'}
            <br />
            {report.removedBrakes} regulatory links removed · {report.severedDrugEdges} drug cuts
          </p>
          <p>
            {report.proliferationPaths.length} growth paths · {report.apoptosisPaths.length} apoptosis paths
          </p>
          <details className={report.parityVerified ? 'mint' : 'rose'}>
            <summary>
              {report.parityVerified ? 'Rollback verified' : 'Rollback mismatch'} · {report.elapsedMs} ms
            </summary>
            <small>
              Topology before / after
              <br />
              {report.preChecksum.digest} / {report.postRollbackChecksum.digest}
            </small>
          </details>
        </>
      )}
    </div>
  );
}

export function AuditPanel(props: PanelProps) {
  const {
    story,
    applied,
    apply,
    plain,
    groups,
    track,
    index,
    choose,
    step,
    toggle,
    drugs,
    report,
    busy,
    select,
    evidence,
    nodes,
  } = props;
  const [modal, setModal] = useState<'list' | 'evidence' | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [track]);
  useEffect(() => {
    const el = panel.current;
    if (!el || step === null || window.innerWidth <= 900) return;
    const row = el.querySelector('.tracing');
    if (!row) return;
    const box = row.getBoundingClientRect(),
      frame = el.getBoundingClientRect();
    if (box.bottom > frame.bottom || box.top < frame.top) el.scrollTop += box.top - frame.top - 60;
  }, [step]);
  const lab = story.kind === 'surgery';
  const routes = groups[track],
    route = routes[index];
  const [src] = route?.nodeNames ?? [];
  const goal = story.target === 'Proliferation' ? 'cell growth' : story.target.toLowerCase();
  const title = applied ? names[track] : track === 'bypass' ? 'Baseline paths' : names[track];
  const blocked = story.blockedNames.join(', ');
  const caption = !route
    ? 'No matching route in this search.'
    : track === 'apoptosis'
      ? `This path connects ${src} to apoptosis, the cell’s self-destruct process.`
      : track === 'feedback'
        ? `This loop returns to ${src} after ${route.hops} steps. Its overall effect in the graph is inhibitory.`
        : !applied
          ? `With no target blocked, the signal travels from ${src} to ${goal} in ${route.hops} steps.`
          : lab
            ? `A path from ${src} to ${goal} remains in the temporary graph.`
            : `Even with ${blocked} blocked, a signal from ${src} can still reach ${goal}.`;
  return (
    <aside className="inspector" aria-label="Pathway inspector" aria-busy={busy}>
      <div ref={panel} className="scroll-panel" key={story.id}>
        <h2>{lab && report ? report.mutation.replace('_', ' ') : titles[story.kind]}</h2>
        {lab ? (
          <Lab {...props} />
        ) : (
          <>
            <div className="drug">
              <Pill />
              {story.drugBadge}
            </div>
            <div className="segments compare">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  disabled={busy}
                  aria-pressed={applied === value}
                  onClick={() => apply(value)}
                >
                  {value ? 'After drug' : 'Before drug'}
                </button>
              ))}
            </div>
          </>
        )}
        <p className="caption" aria-live="polite">
          {busy
            ? 'Finding pathways…'
            : plain
              ? caption
              : route
                ? `${route.nodeNames.map((n, i) => (i ? (route.receipts[i - 1].sign < 0 ? ' ⊣ ' : ' → ') : '') + n).join('')} · ${route.hops} hops · net ${route.netSign > 0 ? '+1' : '−1'}`
                : caption}
        </p>
        {!busy && (
          <>
            <div className="track-top">
              <button className="track-select" onClick={() => setModal('list')} title="Browse all pathways">
                {title}
                <ChevronDown />
              </button>
              {routes.length > 0 && (
                <div className="pager">
                  <button
                    aria-label="Previous pathway"
                    disabled={routes.length === 1}
                    onClick={() => choose(track, (index + routes.length - 1) % routes.length)}
                  >
                    <ChevronLeft />
                  </button>
                  <button onClick={() => setModal('list')}>
                    {index + 1} <span>/ {routes.length}</span>
                  </button>
                  <button
                    aria-label="Next pathway"
                    disabled={routes.length === 1}
                    onClick={() => choose(track, (index + 1) % routes.length)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              )}
            </div>
            {route ? (
              <div key={track + index + applied} className="chain">
                {route.nodeNames.map((name, i) => {
                  const node = nodes.get(name),
                    edge = route.receipts[i];
                  return (
                    <div
                      key={i}
                      className={step === i ? 'tracing' : step !== null && step < i ? 'waiting' : ''}
                    >
                      <button className="molecule" onClick={() => select(name)}>
                        <MoleculeIcon node={node} />
                        <div>
                          <b>{name}</b>
                          <small>
                            {plain && node?.role_label !== name
                              ? node?.role_label || node?.compartment
                              : node?.compartment}
                          </small>
                        </div>
                        <ChevronRight />
                      </button>
                      {edge && (
                        <button
                          className={edge.sign > 0 ? 'link-step' : 'link-step negative'}
                          title="Inspect interaction evidence"
                          onClick={() => evidence(edge)}
                        >
                          <span>
                            <ArrowDown />
                          </span>
                          {plain
                            ? edge.sign > 0
                              ? 'Activates'
                              : 'Inhibits'
                            : (edge.sign > 0 ? '→ ' : '⊣ ') +
                              (edge.mechanism || 'Regulation') +
                              (edge.residues.length ? ' · ' + edge.residues.slice(0, 2).join(', ') : '')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p>Only a bounded set of paths is searched. Try another pathway group.</p>
            )}
            <div className="related">
              {(Object.keys(groups) as Track[])
                .filter((t) => t !== track && (t !== 'feedback' || groups.feedback.length))
                .map((t) => (
                  <button key={t} onClick={() => choose(t)}>
                    {t === 'apoptosis' ? <Activity /> : <GitBranch />}
                    {t === 'bypass' && !applied ? 'Baseline paths' : names[t]}{' '}
                    <small>{groups[t].length}</small>
                    <ChevronRight />
                  </button>
                ))}
              {!!drugs.length && (
                <details>
                  <summary>Recorded drug effects</summary>
                  {drugs.map((d, i) => (
                    <p key={i}>
                      {String(d.drug)} {Number(d.sign) > 0 ? '→' : '⊣'} {String(d.target)} ·{' '}
                      {String(d.effect)}
                    </p>
                  ))}
                </details>
              )}
            </div>
          </>
        )}
      </div>
      <div className="actions">
        <button className="primary" disabled={!route || busy} onClick={toggle}>
          {step !== null ? (
            <>
              <Square fill="currentColor" />
              Stop trace
            </>
          ) : (
            <>
              <Play fill="currentColor" />
              Trace signal
            </>
          )}
        </button>
        <button disabled={busy || !route} onClick={() => setModal('evidence')}>
          <BookOpen />
          Evidence
        </button>
      </div>
      {modal === 'list' && (
        <Dialog title="Choose a pathway" onClose={() => setModal(null)}>
          {(Object.keys(groups) as Track[]).map(
            (t) =>
              groups[t].length > 0 && (
                <section key={t}>
                  <h3>
                    {t === 'bypass' && !applied ? 'Baseline paths' : names[t]} · {groups[t].length}
                  </h3>
                  <RouteList
                    current={t === track ? index : -1}
                    routes={groups[t]}
                    choose={(i) => {
                      choose(t, i);
                      setModal(null);
                    }}
                  />
                </section>
              ),
          )}
          {!Object.values(groups).some((g) => g.length) && <p>No pathways returned.</p>}
        </Dialog>
      )}
      {modal === 'evidence' && route && (
        <Dialog title="Pathway evidence" onClose={() => setModal(null)}>
          <p>
            SIGNOR 4.0 · {route.hops} interactions · Net sign {route.netSign > 0 ? '+1' : '−1'}
          </p>
          {route.receipts.map((r, i) => (
            <Evidence key={i} receipt={r} />
          ))}
        </Dialog>
      )}
    </aside>
  );
}
