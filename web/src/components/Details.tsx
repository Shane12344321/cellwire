import { BookOpen, ArrowUpRight, CircleAlert } from 'lucide-react';
import type { CellNode, HybridHit, PathReceipt, SignedPathResult } from '../types';
import { Dialog } from './Dialog';

export function Evidence({ receipt: r }: { receipt: PathReceipt }) {
  return (
    <article className="receipt">
      <h3>
        {r.from} <span className={r.sign > 0 ? 'mint' : 'rose'}>{r.sign > 0 ? '→' : '⊣'}</span> {r.to}
      </h3>
      <p>
        {r.sign > 0 ? 'Activates' : 'Inhibits'} · {r.mechanism || 'Mechanism unspecified'} · Score {r.score}
      </p>
      <p>
        {r.timescale?.replaceAll('_', ' ')} {r.residues.length > 0 && ' · ' + r.residues.join(', ')}
      </p>
      {r.sentence && <blockquote>{r.sentence}</blockquote>}
      <div className="links">
        {r.pmids.map((id) => (
          <a key={id} href={`https://pubmed.ncbi.nlm.nih.gov/${id}/`} target="_blank" rel="noreferrer">
            <BookOpen />
            PubMed {id}
            <ArrowUpRight />
          </a>
        ))}
        {!r.pmids.length && 'No PubMed ID in this record.'}
      </div>
    </article>
  );
}

export function NodeDetail({
  node,
  twins,
  select,
  close,
}: {
  node: CellNode;
  twins: HybridHit[];
  select: (id: string) => void;
  close: () => void;
}) {
  return (
    <Dialog title={node.name} onClose={close}>
      <div className="node-detail" key={node.id}>
        <h3>{node.role_label || node.entity_type}</h3>
        <p>
          {node.entity_type} · {node.compartments.join(', ') || node.compartment}
        </p>
        <p>
          {node.in_deg} incoming · {node.out_deg} outgoing
        </p>
        <p>{node.summary}</p>
        {!!twins.length && (
          <>
            <h3>Similar roles</h3>
            <p>Vector similarity in Relate</p>
            <div className="rows">
              {twins.map((t) => (
                <button key={t.id} onClick={() => select(t.id)}>
                  {t.name}
                  <span>{(t.score * 100).toFixed(1)}%</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

export function RouteList({
  routes,
  current,
  choose,
}: {
  routes: SignedPathResult[];
  current: number;
  choose: (i: number) => void;
}) {
  return (
    <div className="rows">
      {routes.map((route, i) => (
        <button key={i} aria-pressed={current === i} onClick={() => choose(i)}>
          <span>
            {route.nodeNames
              .map((nm, j) => (j ? (route.receipts[j - 1].sign > 0 ? ' → ' : ' ⊣ ') : '') + nm)
              .join('')}
          </span>
          <small>{route.hops} hops</small>
        </button>
      ))}
    </div>
  );
}

export function Guide() {
  return (
    <div className="guide">
      <h3>Explore human cell signaling</h3>
      <p>
        Choose a scenario. Compare the baseline with a blocked target, or use the mutation lab to inspect a
        temporary graph change.
      </p>
      <h3>Follow the signal</h3>
      <p>
        Trace a route one step at a time. Select a molecule to inspect its role, or a line to read the
        supporting record. Arrows activate and flat ends inhibit. A ring with a cross marks a blocked target.
      </p>
      <h3>Read the map</h3>
      <p>
        Cell view is an illustrated schematic. Positions and molecular icons are illustrative. Network view
        adds the scenario’s surrounding connections. Drag to pan and use the zoom controls to inspect a
        region.
      </p>
      <h3>Check the evidence</h3>
      <p>
        CellWire runs Relate in your browser. The saved verification report covers software checks. SIGNOR 4.0
        supplies the curated interactions. Individual records can include conflicting signs and indirect
        links.
      </p>
      <p>
        <CircleAlert /> Results describe possible routes in a selected graph. Counts cover returned paths
        only. Signal animation shows order, without modeling concentrations, timing or treatment outcomes. For
        education only.
      </p>
      <a target="_blank" rel="noreferrer" href="https://signor.uniroma2.it/">
        SIGNOR 4.0 · CC BY 4.0 <ArrowUpRight />
      </a>
    </div>
  );
}
