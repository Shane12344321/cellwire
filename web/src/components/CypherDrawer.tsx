import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Play, Terminal } from 'lucide-react';
import type { CypherLogEntry } from '../types';

interface CypherDrawerProps {
  logs: CypherLogEntry[];
  onRunCustom: (cypher: string) => Promise<{ rows: unknown[]; error?: string }>;
}

const DEFAULT_CUSTOM = `MATCH p = TRAIL (src:Entity {name: 'mTORC1'})
  ((u)-[r:REGULATES WHERE r.direct = true AND r.score >= 0.7]->(v:Entity)){2,5}
  (src)
WHERE size(coll.distinct(nodes(p)[0..-1])) = length(p)
WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign
WHERE net_sign = -1
RETURN [n IN nodes(p) | n.name] AS rebound_loop, length(p) AS hops
ORDER BY hops ASC LIMIT 5`;

export const CypherDrawer: React.FC<CypherDrawerProps> = ({ logs, onRunCustom }) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'live' | 'custom'>('live');
  const [queryText, setQueryText] = useState(DEFAULT_CUSTOM);
  const [customResult, setCustomResult] = useState<{ rows: unknown[]; error?: string } | null>(null);
  const [running, setRunning] = useState(false);

  const latest = logs[0];

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = await onRunCustom(queryText);
      setCustomResult(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="border-t border-slate-800 bg-[#050a12]">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full px-4 py-2 flex items-center justify-between text-xs text-slate-300 hover:bg-slate-900/70 transition cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 font-mono">
          <Terminal className="w-3.5 h-3.5 text-emerald-400" />
          <strong className="text-emerald-300">Live Cypher 25 Inspector</strong>
          {latest && (
            <span className="text-slate-400 hidden sm:inline">
              — Last: <span className="text-slate-200">{latest.label}</span> ({latest.elapsedMs} ms · {latest.rowCount} rows)
            </span>
          )}
        </span>
        {open ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-800/80">
          <div className="flex items-center gap-2 mb-2.5">
            <button
              onClick={() => setTab('live')}
              className={`text-xs px-3 py-1 rounded-md font-semibold cursor-pointer ${
                tab === 'live' ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-600/60' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Executed Queries ({logs.length})
            </button>
            <button
              onClick={() => setTab('custom')}
              className={`text-xs px-3 py-1 rounded-md font-semibold cursor-pointer ${
                tab === 'custom' ? 'bg-cyan-600/30 text-cyan-200 border border-cyan-600/60' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Run Custom Cypher 25
            </button>
          </div>

          {tab === 'live' ? (
            <div className="grid md:grid-cols-2 gap-3 max-h-60 overflow-y-auto">
              {logs.slice(0, 6).map((entry) => (
                <div key={entry.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-emerald-300">{entry.label}</span>
                    <span className="font-mono text-slate-400">{entry.elapsedMs} ms · {entry.rowCount} rows</span>
                  </div>
                  <pre className="text-slate-300 overflow-x-auto whitespace-pre-wrap text-[10.5px] leading-relaxed">
                    {entry.cypher}
                  </pre>
                  {Object.keys(entry.params || {}).length > 0 && (
                    <div className="mt-1 text-[10px] font-mono text-slate-500 truncate">
                      params: {JSON.stringify(entry.params)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <textarea
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  rows={7}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 p-2.5 font-mono text-xs text-emerald-200 focus:outline-none focus:border-cyan-500"
                />
                <button
                  disabled={running}
                  onClick={handleRun}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {running ? 'Running in WASM…' : 'Execute on Relate WASM'}
                </button>
              </div>
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 max-h-52 overflow-auto font-mono text-[11px]">
                {!customResult ? (
                  <span className="text-slate-500">Click Execute to query the live in-browser Relate v1.6.0 graph…</span>
                ) : customResult.error ? (
                  <span className="text-rose-400">{customResult.error}</span>
                ) : (
                  <pre className="text-cyan-200 whitespace-pre-wrap">{JSON.stringify(customResult.rows, null, 2)}</pre>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
