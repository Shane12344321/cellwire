import React, { useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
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
  drugApplied: boolean;
  isSurgery: boolean;
  bypassPaths: SignedPathResult[];
  reboundLoops: ReboundCycleResult[];
  apoptosisPaths: SignedPathResult[];
  focusedBypassIdx: number | null;
  focusedReboundIdx: number | null;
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
  drugApplied,
  isSurgery,
  bypassPaths,
  reboundLoops,
  apoptosisPaths,
  focusedBypassIdx,
  focusedReboundIdx,
  plainEnglish,
  selectedNodeId,
  selectedReceipt,
  onSelectNode,
  onSelectEdge,
}) => {
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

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

  // Select the exact focused bypass path (or primary top path) & focused rebound loop (or top loop)
  const highlightedBypassPaths = useMemo(() => {
    if (bypassPaths.length === 0) return [];
    if (focusedBypassIdx !== null && bypassPaths[focusedBypassIdx]) return [bypassPaths[focusedBypassIdx]];
    return bypassPaths.slice(0, 1);
  }, [bypassPaths, focusedBypassIdx]);

  const highlightedReboundLoops = useMemo(() => {
    if (reboundLoops.length === 0) return [];
    if (focusedReboundIdx !== null && reboundLoops[focusedReboundIdx]) return [reboundLoops[focusedReboundIdx]];
    return reboundLoops.slice(0, 1);
  }, [reboundLoops, focusedReboundIdx]);

  const visibleNodes = useMemo(() => {
    const ids = new Set<string>();
    for (const nm of focusNodeNames) {
      const n = nodeByName.get(nm);
      if (n) ids.add(n.id);
    }
    for (const p of [...highlightedBypassPaths, ...apoptosisPaths.slice(0, 1)]) {
      for (const id of p.nodeIds) ids.add(id);
    }
    for (const c of highlightedReboundLoops) {
      for (const id of c.nodeIds) ids.add(id);
    }
    if (selectedNodeId) ids.add(selectedNodeId);
    return Array.from(ids)
      .map((id) => nodeById.get(id))
      .filter((n): n is CellNode => Boolean(n));
  }, [focusNodeNames, highlightedBypassPaths, highlightedReboundLoops, apoptosisPaths, selectedNodeId, nodeById, nodeByName]);

  const visibleIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const { bypassEdgeKeys, reboundEdgeKeys, apopEdgeKeys, receiptByKey, activeNodeIds } = useMemo(() => {
    const bKeys = new Set<string>();
    const rKeys = new Set<string>();
    const aKeys = new Set<string>();
    const actNodes = new Set<string>();
    const recMap = new Map<string, PathReceipt>();

    const register = (paths: { nodeIds: string[]; receipts: PathReceipt[] }[], target: Set<string>, markActive: boolean) => {
      for (const p of paths) {
        if (markActive) for (const id of p.nodeIds) actNodes.add(id);
        for (let i = 0; i < p.nodeIds.length - 1; i++) {
          const k = `${p.nodeIds[i]}->${p.nodeIds[i + 1]}`;
          target.add(k);
          if (p.receipts[i]) recMap.set(k, p.receipts[i]);
        }
      }
    };

    register(highlightedBypassPaths, bKeys, true);
    register(highlightedReboundLoops, rKeys, true);
    register(apoptosisPaths.slice(0, 1), aKeys, false);
    return {
      bypassEdgeKeys: bKeys,
      reboundEdgeKeys: rKeys,
      apopEdgeKeys: aKeys,
      receiptByKey: recMap,
      activeNodeIds: actNodes,
    };
  }, [highlightedBypassPaths, highlightedReboundLoops, apoptosisPaths]);

  const hasActiveFocus = activeNodeIds.size > 0;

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

  // Render muted nodes first, active/blocked/selected nodes on top, and gently separate any overlapping coordinates
  const sortedNodes = useMemo(() => {
    const placed = visibleNodes.map((n) => ({ ...n }));
    // Deterministic separation for unpinned nodes landing within 38px of another visible node (e.g. ESR1 vs CCND1)
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i];
          const b = placed[j];
          if (a.compartment === 'Phenotype' || b.compartment === 'Phenotype') continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          if (d < 42) {
            const push = (42 - d) / 2 + 2;
            const ux = d > 0.1 ? dx / d : 1;
            const uy = d > 0.1 ? dy / d : -0.5;
            if (!b.is_headline) {
              b.x += ux * push * 1.4;
              b.y += uy * push * 1.4;
            } else if (!a.is_headline) {
              a.x -= ux * push * 1.4;
              a.y -= uy * push * 1.4;
            } else {
              b.x += ux * push;
              a.x -= ux * push;
            }
          }
        }
      }
    }
    return placed.sort((a, b) => {
      const aHot =
        activeNodeIds.has(a.id) || blockedSet.has(a.name) || mutationNode === a.name || selectedNodeId === a.id ? 1 : 0;
      const bHot =
        activeNodeIds.has(b.id) || blockedSet.has(b.name) || mutationNode === b.name || selectedNodeId === b.id ? 1 : 0;
      return aHot - bHot;
    });
  }, [visibleNodes, activeNodeIds, blockedSet, mutationNode, selectedNodeId]);

  const placedById = useMemo(() => {
    const m = new Map<string, CellNode>();
    for (const n of sortedNodes) m.set(n.id, n);
    return m;
  }, [sortedNodes]);

  function edgePath(a: CellNode, b: CellNode, curveOffset = 0) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const padA = a.compartment === 'Phenotype' ? 24 : 19;
    const padB = b.compartment === 'Phenotype' ? 26 : 21;
    const sx = a.x + (dx / dist) * padA;
    const sy = a.y + (dy / dist) * padA;
    const ex = b.x - (dx / dist) * padB;
    const ey = b.y - (dy / dist) * padB;

    const mx = (sx + ex) / 2 - (dy / dist) * (16 + curveOffset);
    const my = (sy + ey) / 2 + (dx / dist) * (16 + curveOffset);
    return { d: `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`, mx, my };
  }

  // Compute interactive SVG viewBox from zoom & pan
  const vbW = 1000 / zoom;
  const vbH = 640 / zoom;
  const vbX = (1000 - vbW) / 2 - pan.x;
  const vbY = (640 - vbH) / 2 - pan.y;

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('g.cursor-pointer')) return;
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const scale = vbW / (e.currentTarget.clientWidth || 1000);
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX) * scale,
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY) * scale,
    });
  };
  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div className="relative w-full h-full rounded-2xl border border-slate-800/90 bg-[#07101e] overflow-hidden shadow-2xl">
      {/* Legend Overlay */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 text-[11px] bg-slate-950/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800/90">
        <span className="inline-flex items-center gap-1.5 text-emerald-300">
          <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" /> Activates (+)
        </span>
        <span className="inline-flex items-center gap-1.5 text-rose-300">
          <span className="w-2.5 h-0.5 bg-rose-400 inline-block" /> Inhibits (−)
        </span>
        <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
          <span className="w-2.5 h-1 bg-amber-400 rounded inline-block" /> {!drugApplied && !isSurgery ? 'Baseline Track' : 'Focused Bypass'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-fuchsia-300 font-semibold">
          <span className="w-2.5 h-1 bg-fuchsia-400 rounded inline-block" /> Feedback Rebound
        </span>
      </div>

      {/* Top-Right Status Badge + Zoom/Pan Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <span
          className={`text-[10.5px] font-mono px-2.5 py-1 rounded-full border ${
            isSurgery
              ? 'bg-orange-950/85 border-orange-700/70 text-orange-200'
              : drugApplied
                ? 'bg-rose-950/85 border-rose-700/70 text-rose-200'
                : 'bg-emerald-950/85 border-emerald-700/70 text-emerald-200'
          }`}
        >
          {isSurgery ? 'TX SURGERY' : drugApplied ? 'DRUG APPLIED' : 'HEALTHY BASELINE'}
        </span>
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950/90 p-0.5 text-slate-300">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.25) * 100) / 100))}
            title="Zoom in"
            className="p-1 hover:bg-slate-800 rounded cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.85, Math.round((z - 0.25) * 100) / 100))}
            title="Zoom out"
            className="p-1 hover:bg-slate-800 rounded cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            title="Reset zoom & pan"
            className="p-1 hover:bg-slate-800 rounded cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="w-full h-full select-none cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Interactive cross-section of a human cell signaling network showing baseline routes, bypass tracks, and feedback loops"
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

        <rect x="0" y="0" width="1000" height="640" fill="url(#cellGlow)" />

        <text x="980" y="54" textAnchor="end" fontSize="10" fontWeight="700" letterSpacing="1.8" fill="#38bdf8" opacity="0.5">
          EXTRACELLULAR SIGNALS &amp; DRUGS
        </text>

        {/* Living Cell Outer Plasma Membrane */}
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

        {/* Mitochondrion */}
        <g opacity="0.88">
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

        {/* Cell Nucleus */}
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

        {/* Cell Fate Footer */}
        <line x1="120" y1="586" x2="880" y2="586" stroke="#1e293b" strokeWidth="1" />
        <text x="122" y="610" fontSize="9.5" fontWeight="700" letterSpacing="1.6" fill="#94a3b8" opacity="0.7">
          CELL FATE
        </text>

        {/* Dimmed Background Context Edges */}
        <g>
          {visibleEdges.map((e) => {
            const k = `${e.src}->${e.tgt}`;
            if (bypassEdgeKeys.has(k) || reboundEdgeKeys.has(k) || apopEdgeKeys.has(k)) return null;
            const a = placedById.get(e.src);
            const b = placedById.get(e.tgt);
            if (!a || !b) return null;
            const { d } = edgePath(a, b, e.sign < 0 ? -10 : 6);
            return (
              <path
                key={`${k}:${e.sign}`}
                d={d}
                fill="none"
                stroke={e.sign > 0 ? '#1e4e5f' : '#5b2338'}
                strokeOpacity={hasActiveFocus ? 0.16 : 0.34}
                strokeWidth={1.1}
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

        {/* Apoptosis Safety Path */}
        <g>
          {Array.from(apopEdgeKeys).map((k) => {
            const [src, tgt] = k.split('->');
            const a = placedById.get(src);
            const b = placedById.get(tgt);
            const rec = receiptByKey.get(k);
            if (!a || !b || !rec) return null;
            const { d } = edgePath(a, b, 4);
            return (
              <path
                key={`apop-${k}`}
                d={d}
                fill="none"
                stroke="#34d399"
                strokeOpacity={0.72}
                strokeWidth={2.4}
                strokeDasharray="5 4"
                markerEnd={rec.sign > 0 ? 'url(#arr-emerald)' : 'url(#tbar-rose)'}
                className="cursor-pointer"
                onClick={() => onSelectEdge(rec)}
              />
            );
          })}
        </g>

        {/* Focused Bypass / Baseline Track */}
        <g filter="url(#glowAmber)">
          {Array.from(bypassEdgeKeys).map((k) => {
            const [src, tgt] = k.split('->');
            const a = placedById.get(src);
            const b = placedById.get(tgt);
            const rec = receiptByKey.get(k);
            if (!a || !b || !rec) return null;
            const { d, mx, my } = edgePath(a, b, 10);
            const isSel = selectedReceipt?.from === rec.from && selectedReceipt?.to === rec.to;
            const edgeColor = !drugApplied && !isSurgery ? '#34d399' : '#fbbf24';
            return (
              <g key={`bypass-${k}`} className="cursor-pointer" onClick={() => onSelectEdge(rec)}>
                <path
                  d={d}
                  fill="none"
                  stroke={edgeColor}
                  strokeWidth={isSel ? 5 : 3.8}
                  strokeOpacity={0.96}
                  className="animate-flow"
                  markerEnd={rec.sign > 0 ? (!drugApplied && !isSurgery ? 'url(#arr-emerald)' : 'url(#arr-amber)') : 'url(#tbar-rose)'}
                />
                {rec.residues.length > 0 && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect x="-26" y="-8" width="52" height="15" rx="4" fill="#09111f" fillOpacity="0.92" stroke={edgeColor} strokeOpacity="0.5" strokeWidth="0.7" />
                    <text textAnchor="middle" y="2.5" fontSize="8.5" fill="#fde68a" fontWeight="700" fontFamily="ui-monospace, monospace">
                      {rec.residues[0]}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Focused Paradoxical Rebound Loop */}
        <g filter="url(#glowFuchsia)">
          {Array.from(reboundEdgeKeys).map((k) => {
            const [src, tgt] = k.split('->');
            const a = placedById.get(src);
            const b = placedById.get(tgt);
            const rec = receiptByKey.get(k);
            if (!a || !b || !rec) return null;
            const { d, mx, my } = edgePath(a, b, -14);
            const isSel = selectedReceipt?.from === rec.from && selectedReceipt?.to === rec.to;
            return (
              <g key={`rebound-${k}`} className="cursor-pointer" onClick={() => onSelectEdge(rec)}>
                <path
                  d={d}
                  fill="none"
                  stroke={rec.sign < 0 ? '#f43f5e' : '#e879f9'}
                  strokeWidth={isSel ? 5.2 : 4}
                  strokeOpacity={0.96}
                  className="animate-flow"
                  markerEnd={rec.sign < 0 ? 'url(#tbar-fuchsia)' : 'url(#arr-fuchsia)'}
                />
                {rec.residues.length > 0 && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect x="-26" y="-8" width="52" height="15" rx="4" fill="#180624" fillOpacity="0.94" stroke="#f0abfc" strokeOpacity="0.55" strokeWidth="0.7" />
                    <text textAnchor="middle" y="2.5" fontSize="8.5" fill="#f5d0fe" fontWeight="700" fontFamily="ui-monospace, monospace">
                      {rec.residues[0]}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Biological Entity Nodes (Active rendered on top; unrelated aggressively dimmed for clarity) */}
        <g>
          {sortedNodes.map((n) => {
            const isBlocked = blockedSet.has(n.name);
            const isMutated = mutationNode === n.name;
            const isSelected = selectedNodeId === n.id;
            const isInBypass = highlightedBypassPaths.some((p) => p.nodeIds.includes(n.id));
            const isInRebound = highlightedReboundLoops.some((c) => c.nodeIds.includes(n.id));
            const isInApop = apoptosisPaths.slice(0, 1).some((p) => p.nodeIds.includes(n.id));
            const isPhenotype = n.compartment === 'Phenotype';
            const isHot = isBlocked || isMutated || isSelected || isInBypass || isInRebound || isInApop || isPhenotype;
            const nodeOpacity = hasActiveFocus && !isHot ? 0.3 : 1;

            const fillColor = isBlocked
              ? '#4c0519'
              : isMutated
                ? '#7c2d12'
                : isPhenotype
                  ? n.name === 'Apoptosis'
                    ? '#064e3b'
                    : '#451a03'
                  : isInRebound
                    ? '#3b0764'
                    : isInBypass
                      ? !drugApplied && !isSurgery
                        ? '#064e3b'
                        : '#2e2107'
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
                      ? !drugApplied && !isSurgery
                        ? '#34d399'
                        : '#fbbf24'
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
                'Growth Messenger Pair': 'Messenger Pair',
                'Survival Signal Splitter': 'Signal Splitter',
                'Backup Docking Adapter': 'Docking Adapter',
                'Division Throttle': 'Division Trigger',
                'Cell Self-Destruct': 'Self-Destruct',
              };
              const mapped = map[label] ?? label;
              return mapped.length > 16 ? mapped.slice(0, 15) + '…' : mapped;
            };
            const topLabel = plainEnglish && n.role_label ? compactRole(n.role_label) : n.name;
            const subLabel = plainEnglish && n.role_label ? n.name : n.entity_type === 'complex' ? 'complex' : '';
            const showPlainPill =
              plainEnglish &&
              Boolean(n.role_label) &&
              (isBlocked || isMutated || isSelected || isInBypass || isInRebound) &&
              !isPhenotype;

            if (isPhenotype) {
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x}, ${n.y})`}
                  opacity={nodeOpacity}
                  className="cursor-pointer"
                  onClick={() => onSelectNode(n)}
                >
                  <title>{n.role_label ? `${n.role_label} (${n.name})` : n.name}</title>
                  <rect
                    x="-58"
                    y="-17"
                    width="116"
                    height="34"
                    rx="17"
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected || isInBypass ? 2.6 : 1.6}
                  />
                  <text textAnchor="middle" y={subLabel ? '-1' : '4'} fontSize="11" fontWeight="700" fill="#f8fafc">
                    {topLabel}
                  </text>
                  {subLabel && (
                    <text textAnchor="middle" y="10.5" fontSize="8.8" fill="#cbd5e1" fontFamily="ui-monospace, monospace">
                      {subLabel}
                    </text>
                  )}
                </g>
              );
            }

            const radius = isHot ? 18 : n.is_headline ? 14.5 : 11.5;

            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                opacity={nodeOpacity}
                className="cursor-pointer transition-opacity"
                onClick={() => onSelectNode(n)}
              >
                <title>{n.role_label ? `${n.role_label} (${n.name}) — ${n.compartment}` : `${n.name} — ${n.compartment}`}</title>
                {(isBlocked || isMutated || isInRebound || isInBypass) && (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke={isBlocked ? '#f43f5e' : isMutated ? '#f97316' : isInRebound ? '#e879f9' : !drugApplied && !isSurgery ? '#34d399' : '#fbbf24'}
                    strokeWidth="1.6"
                    strokeDasharray="3 3"
                    opacity="0.72"
                  />
                )}
                <circle
                  r={radius}
                  fill={fillColor}
                  stroke={strokeColor}
                  strokeWidth={isHot ? 2.6 : 1.4}
                />
                {isBlocked && (
                  <line x1="-11" y1="-11" x2="11" y2="11" stroke="#fb7185" strokeWidth="2.6" />
                )}
                <text
                  textAnchor="middle"
                  y="3.5"
                  fontSize={isHot ? (n.name.length > 6 ? '8.5' : '10') : n.name.length > 6 ? '7.5' : '8.8'}
                  fontWeight="800"
                  fill="#f8fafc"
                  fontFamily="ui-monospace, monospace"
                >
                  {n.name.length > 8 ? n.name.slice(0, 7) : n.name}
                </text>
                {showPlainPill && (
                  <g transform={`translate(0, -${radius + 10})`}>
                    <rect
                      x={-(topLabel.length * 3.2 + 6)}
                      y="-9.5"
                      width={topLabel.length * 6.4 + 12}
                      height="16"
                      rx="4"
                      fill="#020617"
                      fillOpacity="0.94"
                      stroke={strokeColor}
                      strokeOpacity="0.7"
                      strokeWidth="0.9"
                    />
                    <text textAnchor="middle" y="2" fontSize="9" fontWeight="600" fill="#f1f5f9">
                      {topLabel}
                    </text>
                  </g>
                )}
                {isBlocked && (
                  <g transform={`translate(0, ${radius + 11})`}>
                    <rect x="-27" y="-8" width="54" height="14" rx="4" fill="#881337" />
                    <text textAnchor="middle" y="2" fontSize="8.2" fontWeight="800" fill="#fecdd3">
                      BLOCKED
                    </text>
                  </g>
                )}
                {isMutated && (
                  <g transform={`translate(0, ${radius + 11})`}>
                    <rect x="-33" y="-8" width="66" height="14" rx="4" fill="#9a3412" />
                    <text textAnchor="middle" y="2" fontSize="8.2" fontWeight="800" fill="#ffedd5">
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
