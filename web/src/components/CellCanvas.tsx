import React, { useMemo } from 'react';
import type {
  CellNode,
  PathReceipt,
  ReboundCycleResult,
  RegulatesEdge,
  SignedPathResult,
} from '../types';

interface CellCanvasProps {
  nodes: CellNode[];
  edges: RegulatesEdge[];
  focusNodeNames: string[];
  blockedNames: string[];
  mutationNode?: string | null;
  bypassPaths: SignedPathResult[];
  reboundLoops: ReboundCycleResult[];
  apoptosisPaths: SignedPathResult[];
  plainEnglish: boolean;
  selectedNodeId: string | null;
  selectedReceipt: PathReceipt | null;
  onSelectNode: (node: CellNode) => void;
  onSelectEdge: (receipt: PathReceipt) => void;
}

export const CellCanvas: React.FC<CellCanvasProps> = ({
  nodes,
  edges,
  focusNodeNames,
  blockedNames,
  mutationNode,
  bypassPaths,
  reboundLoops,
  apoptosisPaths,
  plainEnglish,
  selectedNodeId,
  selectedReceipt,
  onSelectNode,
  onSelectEdge,
}) => {
  const nodeById = useMemo(() => {
    const m = new Map<string, CellNode>();
    for (const n of nodes) m.set(n.id, n);
    return m;
  }, [nodes]);

  const nodeByName = useMemo(() => {
    const m = new Map<string, CellNode>();
    for (const n of nodes) m.set(n.name, n);
    return m;
  }, [nodes]);

  // Visible node set = active story focus + every node in any active bypass/rebound/apoptosis path + selected node
  const visibleNodes = useMemo(() => {
    const ids = new Set<string>();
    for (const nm of focusNodeNames) {
      const n = nodeByName.get(nm);
      if (n) ids.add(n.id);
    }
    for (const p of [...bypassPaths, ...apoptosisPaths]) {
      for (const id of p.nodeIds) ids.add(id);
    }
    for (const c of reboundLoops) {
      for (const id of c.nodeIds) ids.add(id);
    }
    if (selectedNodeId) ids.add(selectedNodeId);
    return Array.from(ids)
      .map((id) => nodeById.get(id))
      .filter((n): n is CellNode => Boolean(n));
  }, [focusNodeNames, bypassPaths, reboundLoops, apoptosisPaths, selectedNodeId, nodeById, nodeByName]);

  const visibleIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  // Highlighted edge lookup maps
  const { bypassEdgeKeys, reboundEdgeKeys, apopEdgeKeys, receiptByKey } = useMemo(() => {
    const bKeys = new Set<string>();
    const rKeys = new Set<string>();
    const aKeys = new Set<string>();
    const recMap = new Map<string, PathReceipt>();

    const register = (paths: { nodeIds: string[]; receipts: PathReceipt[] }[], target: Set<string>) => {
      for (const p of paths) {
        for (let i = 0; i < p.nodeIds.length - 1; i++) {
          const k = `${p.nodeIds[i]}->${p.nodeIds[i + 1]}`;
          target.add(k);
          if (p.receipts[i]) recMap.set(k, p.receipts[i]);
        }
      }
    };

    register(bypassPaths.slice(0, 2), bKeys);
    register(reboundLoops.slice(0, 2), rKeys);
    register(apoptosisPaths.slice(0, 1), aKeys);
    return { bypassEdgeKeys: bKeys, reboundEdgeKeys: rKeys, apopEdgeKeys: aKeys, receiptByKey: recMap };
  }, [bypassPaths, reboundLoops, apoptosisPaths]);

  // Background context edges between visible nodes
  const visibleEdges = useMemo(() => {
    return edges.filter(
      (e) =>
        visibleIdSet.has(e.src) &&
        visibleIdSet.has(e.tgt) &&
        !e.summary_shortcut &&
        e.score >= 0.5
    );
  }, [edges, visibleIdSet]);

  const blockedSet = useMemo(() => new Set(blockedNames), [blockedNames]);

  function edgePath(a: CellNode, b: CellNode, curveOffset = 0) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Trim start & end slightly so arrowheads sit cleanly at node borders
    const padA = a.compartment === 'Phenotype' ? 24 : 18;
    const padB = b.compartment === 'Phenotype' ? 26 : 20;
    const sx = a.x + (dx / dist) * padA;
    const sy = a.y + (dy / dist) * padA;
    const ex = b.x - (dx / dist) * padB;
    const ey = b.y - (dy / dist) * padB;

    const mx = (sx + ex) / 2 - (dy / dist) * (16 + curveOffset);
    const my = (sy + ey) / 2 + (dx / dist) * (16 + curveOffset);
    return { d: `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`, mx, my };
  }

  return (
    <div className="relative w-full h-full rounded-2xl border border-slate-800/90 bg-[#07101e] overflow-hidden shadow-2xl">
      {/* Subtle Legend Overlay */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 text-[11px] bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800/90">
        <span className="inline-flex items-center gap-1.5 text-emerald-300">
          <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" /> Activates (+)
        </span>
        <span className="inline-flex items-center gap-1.5 text-rose-300">
          <span className="w-2.5 h-0.5 bg-rose-400 inline-block" /> Inhibits (−)
        </span>
        <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
          <span className="w-2.5 h-1 bg-amber-400 rounded inline-block" /> Bypass Track
        </span>
        <span className="inline-flex items-center gap-1.5 text-fuchsia-300 font-semibold">
          <span className="w-2.5 h-1 bg-fuchsia-400 rounded inline-block" /> Feedback Rebound
        </span>
      </div>

      <svg
        viewBox="0 0 1000 640"
        className="w-full h-full select-none"
        role="img"
        aria-label="Interactive cross-section of a living human cell showing signaling cascades, bypass tracks, and feedback loops"
      >
        <defs>
          <radialGradient id="cellGlow" cx="50%" cy="46%" r="54%">
            <stop offset="0%" stopColor="#0f2942" stopOpacity="0.85" />
            <stop offset="68%" stopColor="#081526" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#050b14" stopOpacity="1" />
          </radialGradient>
          <radialGradient id="nucleusGlow" cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor="#312e81" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0.18" />
          </radialGradient>
          <radialGradient id="mitoGlow" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#7c2d12" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#431407" stopOpacity="0.12" />
          </radialGradient>
          <filter id="glowAmber" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glowFuchsia" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Arrow & T-bar Markers */}
          <marker id="arr-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
          </marker>
          <marker id="arr-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
          </marker>
          <marker id="arr-emerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
          </marker>
          <marker id="arr-fuchsia" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#e879f9" />
          </marker>
          <marker id="tbar-rose" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <line x1="7" y1="1" x2="7" y2="9" stroke="#fb7185" strokeWidth="2.4" />
          </marker>
          <marker id="tbar-fuchsia" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <line x1="7" y1="0.5" x2="7" y2="9.5" stroke="#f472b6" strokeWidth="2.8" />
          </marker>
        </defs>

        {/* Background */}
        <rect x="0" y="0" width="1000" height="640" fill="url(#cellGlow)" />

        {/* Extracellular Space Label */}
        <text x="980" y="24" textAnchor="end" fontSize="10" fontWeight="700" letterSpacing="1.8" fill="#38bdf8" opacity="0.55">
          EXTRACELLULAR SIGNALS &amp; DRUGS
        </text>

        {/* Living Cell Outer Plasma Membrane (Curved Lipid Bilayer) */}
        <path
          d="M 48 565 C 25 220, 145 92, 500 92 C 855 92, 975 220, 952 565"
          fill="#0a1c31"
          fillOpacity="0.48"
          stroke="#2dd4bf"
          strokeOpacity="0.35"
          strokeWidth="12"
        />
        <path
          d="M 48 565 C 25 220, 145 92, 500 92 C 855 92, 975 220, 952 565"
          fill="none"
          stroke="#5eead4"
          strokeOpacity="0.55"
          strokeWidth="1.6"
          strokeDasharray="6 6"
        />
        <text x="58" y="212" fontSize="9.5" fontWeight="700" letterSpacing="1.6" fill="#2dd4bf" opacity="0.65">
          PLASMA MEMBRANE
        </text>
        <text x="86" y="295" fontSize="9.5" fontWeight="700" letterSpacing="1.6" fill="#64748b" opacity="0.65">
          CYTOPLASM
        </text>

        {/* Mitochondrion Organelle (Right) */}
        <g opacity="0.9">
          <rect
            x="728"
            y="224"
            width="178"
            height="174"
            rx="72"
            fill="url(#mitoGlow)"
            stroke="#fb923c"
            strokeOpacity="0.4"
            strokeWidth="2"
          />
          <path
            d="M 744 275 Q 785 262, 810 282 T 886 276 M 744 330 Q 790 345, 825 322 T 888 335"
            fill="none"
            stroke="#fb923c"
            strokeOpacity="0.18"
            strokeWidth="1.5"
          />
          <text x="817" y="244" textAnchor="middle" fontSize="9.5" fontWeight="700" letterSpacing="1.5" fill="#fdba74" opacity="0.72">
            MITOCHONDRION
          </text>
        </g>

        {/* Cell Nucleus (Lower Center Core) */}
        <g>
          <ellipse
            cx="500"
            cy="516"
            rx="212"
            ry="62"
            fill="url(#nucleusGlow)"
            stroke="#818cf8"
            strokeOpacity="0.48"
            strokeWidth="2"
            strokeDasharray="10 5"
          />
          <text x="556" y="558" textAnchor="middle" fontSize="9.5" fontWeight="700" letterSpacing="1.6" fill="#a5b4fc" opacity="0.72">
            CELL NUCLEUS · DNA TRANSCRIPTION
          </text>
        </g>

        {/* Cell Fate Footer Band */}
        <line x1="120" y1="586" x2="880" y2="586" stroke="#1e293b" strokeWidth="1" />
        <text x="122" y="610" fontSize="9.5" fontWeight="700" letterSpacing="1.6" fill="#94a3b8" opacity="0.7">
          CELL FATE
        </text>

        {/* Background Context Edges */}
        <g>
          {visibleEdges.map((e) => {
            const k = `${e.src}->${e.tgt}`;
            if (bypassEdgeKeys.has(k) || reboundEdgeKeys.has(k) || apopEdgeKeys.has(k)) return null;
            const a = nodeById.get(e.src);
            const b = nodeById.get(e.tgt);
            if (!a || !b) return null;
            const { d } = edgePath(a, b, e.sign < 0 ? -10 : 6);
            return (
              <path
                key={`${k}:${e.sign}`}
                d={d}
                fill="none"
                stroke={e.sign > 0 ? '#1e4e5f' : '#5b2338'}
                strokeOpacity={0.34}
                strokeWidth={1.15}
                markerEnd={e.sign > 0 ? 'url(#arr-muted)' : 'url(#tbar-rose)'}
                className="cursor-pointer hover:stroke-slate-300 transition-colors"
                onClick={() =>
                  onSelectEdge({
                    from: a.name,
                    to: b.name,
                    sign: e.sign,
                    mechanism: e.mechanism,
                    residues: e.residues,
                    pmids: e.pmids,
                    score: e.score,
                    timescale: e.timescale,
                    sentence: e.sentence,
                  })
                }
              />
            );
          })}
        </g>

        {/* Highlighted Apoptosis Safety Paths */}
        <g>
          {Array.from(apopEdgeKeys).map((k) => {
            const [src, tgt] = k.split('->');
            const a = nodeById.get(src);
            const b = nodeById.get(tgt);
            const rec = receiptByKey.get(k);
            if (!a || !b || !rec) return null;
            const { d } = edgePath(a, b, 4);
            return (
              <path
                key={`apop-${k}`}
                d={d}
                fill="none"
                stroke="#34d399"
                strokeOpacity={0.78}
                strokeWidth={2.4}
                strokeDasharray="5 4"
                markerEnd={rec.sign > 0 ? 'url(#arr-emerald)' : 'url(#tbar-rose)'}
                className="cursor-pointer"
                onClick={() => onSelectEdge(rec)}
              />
            );
          })}
        </g>

        {/* Highlighted Active Bypass Paths (Amber Glowing Flow) */}
        <g filter="url(#glowAmber)">
          {Array.from(bypassEdgeKeys).map((k) => {
            const [src, tgt] = k.split('->');
            const a = nodeById.get(src);
            const b = nodeById.get(tgt);
            const rec = receiptByKey.get(k);
            if (!a || !b || !rec) return null;
            const { d, mx, my } = edgePath(a, b, 10);
            const isSel = selectedReceipt?.from === rec.from && selectedReceipt?.to === rec.to;
            return (
              <g key={`bypass-${k}`} className="cursor-pointer" onClick={() => onSelectEdge(rec)}>
                <path
                  d={d}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth={isSel ? 4.4 : 3.2}
                  className="edge-flow-active"
                  markerEnd={rec.sign > 0 ? 'url(#arr-amber)' : 'url(#tbar-rose)'}
                />
                {!plainEnglish && rec.residues.length > 0 && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect x="-26" y="-8" width="52" height="15" rx="4" fill="#1e1b0f" stroke="#fbbf24" strokeWidth="0.8" />
                    <text textAnchor="middle" y="3" fontSize="8.5" fill="#fde68a" fontFamily="ui-monospace, monospace">
                      {rec.residues[0]}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Highlighted Paradoxical Negative-Feedback Rebound Loops (Fuchsia Pulsing Flow) */}
        <g filter="url(#glowFuchsia)">
          {Array.from(reboundEdgeKeys).map((k) => {
            const [src, tgt] = k.split('->');
            const a = nodeById.get(src);
            const b = nodeById.get(tgt);
            const rec = receiptByKey.get(k);
            if (!a || !b || !rec) return null;
            const { d, mx, my } = edgePath(a, b, -14);
            const isSel = selectedReceipt?.from === rec.from && selectedReceipt?.to === rec.to;
            return (
              <g key={`rebound-${k}`} className="cursor-pointer" onClick={() => onSelectEdge(rec)}>
                <path
                  d={d}
                  fill="none"
                  stroke={rec.sign < 0 ? '#f472b6' : '#e879f9'}
                  strokeWidth={isSel ? 4.6 : 3.4}
                  className="edge-flow-rebound"
                  markerEnd={rec.sign > 0 ? 'url(#arr-fuchsia)' : 'url(#tbar-fuchsia)'}
                />
                {rec.residues.length > 0 && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect x="-26" y="-8" width="52" height="15" rx="4" fill="#2a0f2e" stroke="#f472b6" strokeWidth="0.9" />
                    <text textAnchor="middle" y="3" fontSize="8.5" fill="#fbcfe8" fontFamily="ui-monospace, monospace">
                      {rec.residues[0]}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Nodes */}
        <g>
          {visibleNodes.map((n) => {
            const isBlocked = blockedSet.has(n.name);
            const isMutated = mutationNode === n.name;
            const isSelected = selectedNodeId === n.id;
            const isInBypass = bypassPaths.some((p) => p.nodeIds.includes(n.id));
            const isInRebound = reboundLoops.some((c) => c.nodeIds.includes(n.id));
            const isPhenotype = n.compartment === 'Phenotype';

            const fillColor = isBlocked
              ? '#3f121d'
              : isMutated
                ? '#451a03'
                : isPhenotype
                  ? n.name === 'Apoptosis'
                    ? '#064e3b'
                    : '#3b1c0a'
                  : isInRebound
                    ? '#3b0764'
                    : isInBypass
                      ? '#2e2107'
                      : n.compartment === 'Membrane'
                        ? '#083344'
                        : n.compartment === 'Mitochondrion'
                          ? '#2c1206'
                          : n.compartment === 'Nucleus'
                            ? '#1e1b4b'
                            : '#0f172a';

            const strokeColor = isSelected
              ? '#ffffff'
              : isBlocked
                ? '#f43f5e'
                : isMutated
                  ? '#f97316'
                  : isInRebound
                    ? '#e879f9'
                    : isInBypass
                      ? '#fbbf24'
                      : isPhenotype
                        ? n.name === 'Apoptosis'
                          ? '#34d399'
                          : '#f59e0b'
                        : n.compartment === 'Membrane'
                          ? '#22d3ee'
                          : n.compartment === 'Nucleus'
                            ? '#818cf8'
                            : '#475569';

            const compactRole = (label: string) => {
              const map: Record<string, string> = {
                'Backup Growth Antenna': 'Backup Antenna',
                'Insulin Growth Antenna': 'Insulin Antenna',
                'PI3K Partner Antenna': 'Partner Antenna',
                'Growth Output & Feedback Brake': 'Feedback Brake',
                'Emergency Brake (Guardian)': 'Emergency Brake',
                'Master Survival Relay': 'Survival Relay',
                'Survival Relay Family': 'Survival Relay',
                'Master Growth Switch': 'Growth Switch',
                'Survival Gene Switch': 'Gene Switch',
                'Division Gatekeeper': 'Gatekeeper',
                'Primary Signal Relay': 'Signal Relay',
                'Backup Signal Relay': 'Backup Relay',
                'Master Growth Hub': 'Growth Hub',
                'Growth Kinase Core': 'Growth Core',
                'Accelerator Pedal': 'Accelerator',
                'Insulin Docking Link': 'Insulin Link',
                'Growth Messenger 1': 'Messenger 1',
                'Growth Messenger 2': 'Messenger 2',
                'Cell Self-Destruct': 'Self-Destruct',
              };
              const mapped = map[label] ?? label;
              return mapped.length > 16 ? mapped.slice(0, 15) + '…' : mapped;
            };
            const topLabel = plainEnglish && n.role_label ? compactRole(n.role_label) : n.name;
            const subLabel = plainEnglish && n.role_label ? n.name : n.entity_type === 'complex' ? 'complex' : '';
            const shortTop = topLabel;
            const showPlainPill =
              plainEnglish &&
              Boolean(n.role_label) &&
              (isBlocked ||
                isMutated ||
                isSelected ||
                ['EGFR', 'MET', 'IGF1R', 'KRAS', 'BRAF', 'AKT1', 'mTORC1', 'RPS6KB1', 'TP53', 'MYC'].includes(n.name));

            if (isPhenotype) {
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x}, ${n.y})`}
                  className="cursor-pointer"
                  onClick={() => onSelectNode(n)}
                >
                  <rect
                    x="-54"
                    y="-16"
                    width="108"
                    height="32"
                    rx="16"
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected || isInBypass ? 2.4 : 1.5}
                  />
                  <text textAnchor="middle" y={subLabel ? '-1' : '4'} fontSize="10.5" fontWeight="700" fill="#f8fafc">
                    {shortTop}
                  </text>
                  {subLabel && (
                    <text textAnchor="middle" y="10" fontSize="8.5" fill="#94a3b8" fontFamily="ui-monospace, monospace">
                      {subLabel}
                    </text>
                  )}
                </g>
              );
            }

            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                className="cursor-pointer"
                onClick={() => onSelectNode(n)}
              >
                {(isBlocked || isMutated || isInRebound) && (
                  <circle
                    r="23"
                    fill="none"
                    stroke={isBlocked ? '#f43f5e' : isMutated ? '#f97316' : '#e879f9'}
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    opacity="0.7"
                  />
                )}
                <circle
                  r={n.is_headline ? 16 : 12}
                  fill={fillColor}
                  stroke={strokeColor}
                  strokeWidth={isSelected || isInBypass || isInRebound || isBlocked ? 2.4 : 1.5}
                />
                {isBlocked && (
                  <line x1="-10" y1="-10" x2="10" y2="10" stroke="#fb7185" strokeWidth="2.4" />
                )}
                <text
                  textAnchor="middle"
                  y="3.5"
                  fontSize={n.name.length > 6 ? '7.5' : '9'}
                  fontWeight="800"
                  fill="#f8fafc"
                  fontFamily="ui-monospace, monospace"
                >
                  {n.name.length > 8 ? n.name.slice(0, 7) : n.name}
                </text>
                <title>{n.role_label ? `${n.role_label} (${n.name}) — ${n.compartment}` : `${n.name} — ${n.compartment}`}</title>
                {showPlainPill && (
                  <g transform="translate(0, -24)">
                    <rect
                      x={-(shortTop.length * 3.1 + 6)}
                      y="-9"
                      width={shortTop.length * 6.2 + 12}
                      height="15"
                      rx="4"
                      fill="#020617"
                      fillOpacity="0.92"
                      stroke={strokeColor}
                      strokeOpacity="0.6"
                      strokeWidth="0.9"
                    />
                    <text textAnchor="middle" y="2" fontSize="8.6" fontWeight="600" fill="#e2e8f0">
                      {shortTop}
                    </text>
                  </g>
                )}
                {isBlocked && (
                  <g transform="translate(0, 26)">
                    <rect x="-26" y="-8" width="52" height="14" rx="4" fill="#881337" />
                    <text textAnchor="middle" y="2" fontSize="8" fontWeight="800" fill="#fecdd3">
                      BLOCKED
                    </text>
                  </g>
                )}
                {isMutated && (
                  <g transform="translate(0, 26)">
                    <rect x="-32" y="-8" width="64" height="14" rx="4" fill="#9a3412" />
                    <text textAnchor="middle" y="2" fontSize="8" fontWeight="800" fill="#ffedd5">
                      LOCKED ON
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
};
