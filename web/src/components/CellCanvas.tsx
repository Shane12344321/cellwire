import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Scan, Minus, Plus, Maximize, Minimize, Orbit, Share2, ChevronDown, Languages } from 'lucide-react';
import type { CellNode, PathReceipt, RegulatesEdge, SignedPathResult } from '../types';
import type { Track } from '../App';

interface CanvasProps {
  guideFocus?: 'start' | 'route' | 'evidence';
  nodes: CellNode[];
  edges: RegulatesEdge[];
  focus: string[];
  route?: SignedPathResult;
  blocked: string[];
  mutation?: string;
  loss: boolean;
  step: number | null;
  track: Track;
  drugApplied: boolean;
  onSelect: (node: CellNode) => void;
  onEdge: (receipt: PathReceipt) => void;
  plain: boolean;
  setPlain: (v: boolean) => void;
}
type Pos = [number, number];
type Place = { node: CellNode; xy: Pos; order: number };
const anchors: Record<string, Pos> = {
  EGFR: [266, 155],
  MET: [645, 76],
  IGF1R: [810, 155],
  ERBB3: [480, 68],
  ERBB2: [341, 112],
  mTORC1: [704, 208],
  BRAF: [296, 196],
  KRAS: [290, 214],
  PTEN: [722, 284],
  TP53: [326, 371],
  Proliferation: [498, 687],
  Apoptosis: [675, 612],
};

// Coordinates are schematic. The route order, signs and interaction records come from Relate.
function positions({ nodes, route, blocked, mutation, focus, track }: CanvasProps, network: boolean) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const byName = new Map(nodes.map((n) => [n.name, n]));
  const layout = new Map<string, Place>();
  const set = (node: CellNode | undefined, xy: Pos, order = -1) => {
    if (node && !layout.has(node.id)) layout.set(node.id, { node, xy, order });
  };
  const ids = route?.nodeIds ?? [];
  if (network) {
    const names = new Set(focus);
    if (mutation) names.add(mutation);
    const all = new Map(
      [...names]
        .map((n) => byName.get(n))
        .filter((n): n is CellNode => !!n)
        .map((n) => [n.id, n]),
    );
    ids.forEach((id) => {
      const n = byId.get(id);
      if (n) all.set(id, n);
    });
    // Reserve a clear central lane for the live result. Alternate context nodes on both sides.
    const sorted = [...all.values()].filter((n) => !ids.includes(n.id)).sort((a, b) => a.y - b.y);
    const rows = Math.ceil(sorted.length / 4);
    for (let i = 0; i < rows; i++) {
      const row = sorted.slice(4 * i, 4 * i + 4).sort((a, b) => a.x - b.x);
      row.forEach((n, j) => set(n, [[93, 262, 738, 907][j], 83 + (i * 607) / Math.max(1, rows - 1)]));
    }
    const active = [...new Set(ids)];
    active.forEach((id, i) => set(byId.get(id), [500, 100 + (i * 580) / Math.max(1, active.length - 1)], i));
  } else {
    ids.forEach((id, i) => {
      const n = byId.get(id);
      if (!n) return;
      const last = ids.length - 1;
      let xy: Pos;
      if (track === 'feedback') {
        const theta = (2 * Math.PI * i) / last - 0.97;
        xy = [508 + 247 * Math.cos(theta), 390 + 225 * Math.sin(theta)];
      } else if (i === 0) xy = anchors[n.name] ?? [330, 165];
      else if (i === last) xy = anchors[n.name] ?? [501, 677];
      else {
        const start = layout.get(ids[0])!.xy;
        const a = i / last;
        const x0 = start[0] < 500 ? 1 : -1;
        xy = [495 + x0 * (i % 2 ? 82 : -90), start[1] + (652 - start[1]) * a];
      }
      set(n, xy, i);
    });
    [...blocked, mutation].forEach((name) => {
      if (!name) return;
      // Keep a separate target away from the first route label, including on narrow screens.
      const start = layout.get(ids[0])?.xy;
      const xy: Pos =
        track === 'feedback'
          ? [508, 390]
          : name === 'EGFR'
            ? [253, 133]
            : start && start[0] < 500
              ? [713, 158]
              : [263, 130];
      set(byName.get(name), xy);
    });
  }
  return layout;
}

function wire([x, y]: Pos, [a, b]: Pos, curve: number, radius: number) {
  const dx = a - x,
    dy = b - y,
    dist = Math.hypot(dx, dy) || 1;
  const cx = (x + a) / 2 - (dy * curve) / dist,
    cy = (y + b) / 2 + (dx * curve) / dist;
  const len = Math.hypot(cx - x, cy - y) || 1,
    end = Math.hypot(cx - a, cy - b) || 1;
  return `M${x + ((cx - x) * radius) / len} ${y + ((cy - y) * radius) / len} Q${cx} ${cy} ${a + ((cx - a) * (radius + 7)) / end} ${b + ((cy - b) * (radius + 7)) / end}`;
}
function keyActivate(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

export function CellCanvas(props: CanvasProps) {
  const {
    guideFocus,
    nodes,
    edges,
    route,
    blocked,
    mutation,
    focus,
    step,
    track,
    drugApplied,
    plain,
    setPlain,
    onSelect,
    onEdge,
  } = props;
  // Each canvas needs its own SVG definitions when the explorer is hidden during a tour.
  const prefix = guideFocus ? 'tour-' : '';
  const [hover, setHover] = useState<string | null>(null);
  const [network, setNetwork] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pos>([0, 0]);
  const [width, setWidth] = useState(900);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; pan: Pos; pointer: number } | null>(null);
  const moved = useRef(false);
  const reset = () => {
    setZoom(1);
    setPan([0, 0]);
  };
  const scale = (delta: number) => {
    const z = Math.max(1, Math.min(3.5, zoom + delta));
    if (z === 1) reset();
    else setZoom(z);
  };
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(stage.current!);
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setExpanded(false);
    }
    window.addEventListener('keydown', escape);
    return () => {
      observer.disconnect();
      window.removeEventListener('keydown', escape);
    };
  }, []);
  useEffect(() => {
    reset();
  }, [route, network, expanded]);
  useEffect(() => {
    if (step === 0) {
      reset();
      if (!guideFocus && window.innerWidth <= 900) stage.current?.scrollIntoView({ block: 'start' });
    }
  }, [step, guideFocus]);
  const small = width < 600;
  const places = useMemo(
    () => positions(props, network),
    [network, nodes, focus, route, blocked, mutation, track],
  );
  const background = useMemo(
    () =>
      network
        ? edges.filter(
            (e) =>
              places.has(e.src) &&
              places.has(e.tgt) &&
              e.src !== e.tgt &&
              !e.summary_shortcut &&
              e.score >= 0.5,
          )
        : [],
    [network, places, edges],
  );
  const marker =
    track === 'feedback'
      ? 'Feedback loop'
      : track === 'apoptosis'
        ? 'Apoptosis'
        : drugApplied
          ? 'Bypass signal'
          : 'Baseline signal';
  const size = small ? 32 : 23;
  const length = route?.hops ?? 0;
  return (
    <section
      ref={stage}
      className={'stage' + (expanded ? ' expanded' : '') + (network ? ' network' : '')}
      aria-label="Interactive signal map"
    >
      <div className="map-tools">
        <div className="segments">
          <button aria-pressed={!network} onClick={() => setNetwork(false)}>
            <Orbit />
            Cell view
          </button>
          <button aria-pressed={network} onClick={() => setNetwork(true)}>
            <Share2 />
            Network
          </button>
        </div>
        <div>
          <label className="language">
            <Languages />
            <span>{plain ? 'Plain English' : 'Molecular'}</span>
            <ChevronDown />
            <select
              aria-label="Label mode"
              value={plain ? 'plain' : 'symbols'}
              onChange={(e) => setPlain(e.target.value === 'plain')}
            >
              <option value="plain">Plain English</option>
              <option value="symbols">Molecular</option>
            </select>
          </label>
          <button
            className="icon frame"
            title={expanded ? 'Exit focus mode' : 'Enter focus mode'}
            aria-label={expanded ? 'Exit focus mode' : 'Enter focus mode'}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </div>
      <div
        className="viewport"
        style={{ touchAction: zoom > 1 ? 'none' : 'pan-y' }}
        onPointerDown={(e) => {
          moved.current = false;
          if (zoom > 1) drag.current = { x: e.clientX, y: e.clientY, pan, pointer: e.pointerId };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.pointer !== e.pointerId) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (Math.hypot(dx, dy) < 4 && !moved.current) return;
          moved.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));
          setPan([
            clamp(d.pan[0] + dx, (width * (zoom - 1)) / 2),
            clamp(d.pan[1] + dy, (e.currentTarget.clientHeight * (zoom - 1)) / 2),
          ]);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onClickCapture={(e) => {
          if (moved.current && e.detail) {
            e.stopPropagation();
            moved.current = false;
          }
        }}
      >
        <svg
          viewBox="0 0 1000 780"
          aria-label={network ? 'Scenario network' : 'Illustrated human cell'}
          className="scene"
          style={{
            transform: `translate(${pan[0]}px,${pan[1]}px) scale(${zoom})`,
            cursor: zoom > 1 ? 'grab' : 'default',
          }}
        >
          <defs>
            <marker id={prefix + 'arrow'} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
              <path d="M0 0L5 3L0 6L1 3Z" fill="var(--path)" />
            </marker>
            <marker id={prefix + 'bar'} markerWidth="6" markerHeight="8" refX="3" refY="4" orient="auto">
              <path d="M3 0V8" stroke="#ff757e" strokeWidth="1.7" />
            </marker>
            <marker id={prefix + 'bg-arr'} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
              <path d="M0 0L5 3L0 6Z" fill="#7eabc3" />
            </marker>
            <radialGradient id={prefix + 'orb'} cx=".37" cy=".3" r=".7">
              <stop stopColor="white" />
              <stop offset=".41" stopColor="var(--path)" />
              <stop offset="1" stopColor="#100c1c" />
            </radialGradient>
          </defs>
          {!network && (
            <image
              className="cell-art"
              preserveAspectRatio="xMidYMid meet"
              width="1000"
              height="780"
              href="./atlas/cell.webp"
            />
          )}
          {background.map((e, i) => {
            const a = places.get(e.src)!,
              b = places.get(e.tgt)!;
            const receipt = { ...e, from: a.node.name, to: b.node.name };
            return (
              <path
                key={i}
                className={
                  hover && (e.src === hover || e.tgt === hover) ? 'context-edge touching' : 'context-edge'
                }
                d={wire(a.xy, b.xy, 26, 29)}
                stroke={e.sign < 0 ? '#f57b90' : '#80b9d6'}
                markerEnd={e.sign < 0 ? `url(#${prefix}bar)` : `url(#${prefix}bg-arr)`}
                onClick={() => onEdge(receipt)}
              >
                <title>
                  {receipt.from} {e.sign > 0 ? '→' : '⊣'} {receipt.to}
                </title>
              </path>
            );
          })}
          {guideFocus !== 'start' &&
            route?.receipts.map((receipt, i) => {
              const from = places.get(route.nodeIds[i]),
                to = places.get(route.nodeIds[i + 1]);
              if (!from || !to) return null;
              const curve = network
                ? track === 'feedback' && i === length - 1
                  ? 305
                  : 0
                : track === 'feedback'
                  ? -65
                  : (i % 2 ? -1 : 1) * Math.min(72, 255 / length);
              const d = wire(from.xy, to.xy, curve, network ? 31 : size);
              const color = receipt.sign > 0 ? 'var(--path)' : '#ff757e';
              const action = () => onEdge(receipt);
              return (
                <g
                  key={i}
                  fill="none"
                  className="wire"
                  opacity={guideFocus === 'evidence' && i > 0 ? 0.22 : step === null || step >= i ? 1 : 0.26}
                  tabIndex={0}
                  role="button"
                  onClick={action}
                  onKeyDown={(e) => keyActivate(e, action)}
                  aria-label={`Evidence for ${receipt.from} to ${receipt.to}`}
                >
                  <title>
                    {receipt.from} {receipt.sign > 0 ? 'activates' : 'inhibits'} {receipt.to} ·{' '}
                    {receipt.mechanism} {receipt.residues.join(', ')}
                  </title>
                  <path d={d} stroke="#030a12" strokeWidth="8" opacity=".58" />
                  <path
                    d={d}
                    className="beam"
                    stroke={color}
                    strokeWidth={small ? 6 : 4}
                    markerEnd={receipt.sign > 0 ? `url(#${prefix}arrow)` : `url(#${prefix}bar)`}
                  />
                  {(step === null || step === i) && (
                    <path
                      className={step === null ? 'current' : 'current running'}
                      d={d}
                      pathLength="100"
                      stroke="#fffddd"
                      strokeWidth={small ? 6 : 4}
                    />
                  )}
                  <path d={d} stroke="transparent" strokeWidth={small ? 48 : 30} />
                </g>
              );
            })}
          {[...places.values()]
            .sort((a, b) => a.order - b.order)
            .map(({ node: n, xy: [x, y], order }) => {
              if (guideFocus === 'start' && order !== 0) return null;
              const stop = blocked.includes(n.name),
                mut = n.name === mutation;
              const active = order >= 0;
              const hot =
                guideFocus === 'start' ||
                (guideFocus === 'evidence' && (order === 0 || order === 1)) ||
                step === order ||
                (step === length && track === 'feedback' && order === 0);
              const hue = stop ? '#ff7583' : mut ? '#ffa272' : active ? 'var(--path)' : '#a9c4d6';
              const state = stop ? 'Blocked' : mut ? (props.loss ? 'Loss' : 'Locked on') : '';
              const font = network ? 16 : small ? 32 : width < 780 ? 24 : 21;
              const labelWidth = Math.min(330, Math.max(58, (n.name.length * 0.6 + 1.36) * font));
              const room = labelWidth + size + 18;
              const left = x > 1000 - room || (x < 500 && x > room && (x < 470 || state));
              const action = () => onSelect(n);
              const r = network ? 0 : size;
              const labelOffset = (left ? -1 : 1) * (r + 14 + labelWidth / 2);
              return (
                <g
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  aria-label={n.name + ' ' + state}
                  className={'map-node' + (hot ? ' hot' : '')}
                  transform={`translate(${x} ${y})`}
                  onPointerEnter={() => network && setHover(n.id)}
                  onPointerLeave={() => network && setHover(null)}
                  onFocus={() => network && setHover(n.id)}
                  onBlur={() => setHover(null)}
                  style={{ color: hue, opacity: guideFocus === 'evidence' && order > 1 ? 0.44 : 1 }}
                  onClick={action}
                  onKeyDown={(e) => keyActivate(e, action)}
                >
                  <title>
                    {plain ? n.role_label : n.name} · {n.compartment}
                  </title>
                  {network ? (
                    <g>
                      <rect
                        x="-72"
                        width="144"
                        y="-24"
                        height="48"
                        rx="16"
                        fill="#0b1724"
                        stroke="currentColor"
                        strokeWidth={active || stop ? 2 : 1}
                      />
                      <text y="6" fontSize={Math.min(17, 199 / n.name.length)}>
                        {n.name}
                      </text>
                      {state && (
                        <text y="42" fontSize="16">
                          {state}
                        </text>
                      )}
                    </g>
                  ) : (
                    <>
                      {guideFocus === 'start' && (
                        <circle
                          className="beacon"
                          r={r + 17}
                          stroke="currentColor"
                          strokeWidth="3"
                          fill="none"
                        />
                      )}
                      <circle
                        r={r + 9}
                        stroke="currentColor"
                        strokeWidth="1.6"
                        opacity=".55"
                        fill="#081425"
                      />
                      <circle className="halo" r={r} stroke="currentColor" strokeWidth="3" fill="#101622" />
                      {stop ? (
                        <path
                          d="M-8 -8L8 8M8 -8L-8 8"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeWidth="5"
                        />
                      ) : (
                        <circle r={r * 0.6} fill={`url(#${prefix}orb)`} />
                      )}
                      <g transform={`translate(${labelOffset} 0)`}>
                        <rect
                          width={labelWidth}
                          x={-labelWidth / 2}
                          y={-font * 0.91}
                          height={font * 1.82}
                          rx="10"
                          stroke="currentColor"
                          strokeOpacity=".55"
                          fill="#080f18"
                          fillOpacity=".94"
                        />
                        <text
                          fontSize={Math.min(font, (labelWidth - 10) / (0.59 * n.name.length))}
                          y={font * 0.34}
                        >
                          {n.name}
                        </text>
                        {state && (
                          <g transform={`translate(0 ${font * 1.72})`}>
                            <rect
                              x={-font * 2.17}
                              width={font * 4.34}
                              height={font * 1.34}
                              y={-font * 0.7}
                              rx="7"
                              fill="currentColor"
                            />
                            <text fontSize={font * 0.8} y={font * 0.24} style={{ fill: '#17111b' }}>
                              {state}
                            </text>
                          </g>
                        )}
                      </g>
                    </>
                  )}
                </g>
              );
            })}
        </svg>
      </div>
      <div className="map-foot">
        <div className="legend">
          <span>
            <i />
            {marker}
          </span>
          {!!blocked.length && (
            <span>
              <i className="block-mark" />
              Blocked
            </span>
          )}
          {network && <span>⊣ Inhibits</span>}
        </div>
        <div className="zoom">
          <button title="Zoom out" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => scale(-0.25)}>
            <Minus />
          </button>
          <button title="Reset view" aria-label="Reset view" onClick={reset}>
            {Math.round(zoom * 100)}%
          </button>
          <button title="Zoom in" aria-label="Zoom in" disabled={zoom >= 3.5} onClick={() => scale(0.25)}>
            <Plus />
          </button>
          <button title="Fit to view" aria-label="Fit to view" onClick={reset}>
            <Scan />
          </button>
        </div>
      </div>
    </section>
  );
}
