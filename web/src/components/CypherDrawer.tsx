import { useState } from 'react';
import { Play } from 'lucide-react';
import { Dialog } from './Dialog';
import type { CypherLogEntry } from '../types';

const DEFAULT_CUSTOM = `MATCH p = TRAIL (src:Entity {name: 'mTORC1'})
  ((u)-[r:REGULATES WHERE r.direct = true AND r.score >= 0.7]->(v:Entity)){2,5}
  (src)
WHERE size(coll.distinct(nodes(p)[0..-1])) = length(p)
WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign
WHERE net_sign = -1
RETURN [n IN nodes(p) | n.name] AS rebound_loop, length(p) AS hops
ORDER BY hops ASC LIMIT 5`;

export function CypherDrawer({
  logs,
  open,
  close,
  onRunCustom,
}: {
  logs: CypherLogEntry[];
  open: boolean;
  close: () => void;
  onRunCustom: (query: string) => Promise<{ rows: unknown[]; error?: string }>;
}) {
  const [custom, setCustom] = useState(false);
  const [query, setQuery] = useState(DEFAULT_CUSTOM);
  const [result, setResult] = useState<string>('');
  const [running, setRunning] = useState(false);
  async function execute() {
    setRunning(true);
    const response = await onRunCustom(query);
    setResult(response.error ?? JSON.stringify(response.rows, null, 2));
    setRunning(false);
  }
  if (!open) return null;
  return (
    <Dialog title="Cypher 25 inspector" onClose={close} wide>
      <div className="segments">
        <button aria-pressed={!custom} onClick={() => setCustom(false)}>
          Executed queries ({logs.length})
        </button>
        <button aria-pressed={custom} onClick={() => setCustom(true)}>
          Custom Cypher
        </button>
      </div>
      {custom ? (
        <div className="editor">
          <p>
            Queries run on the current in-memory graph. Writes affect this session. Reload to restore the
            original graph.
          </p>
          <textarea
            rows={9}
            spellCheck="false"
            aria-label="Cypher query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="primary" disabled={!query.trim() || running} onClick={execute}>
            <Play />
            {running ? 'Running…' : 'Execute on Relate WASM'}
          </button>
          {result && <pre>{result}</pre>}
        </div>
      ) : (
        <div className="log">
          {logs.map((l, i) => (
            <details key={l.id} open={i === 0}>
              <summary>
                {l.label} · {l.elapsedMs} ms · {l.rowCount} rows
              </summary>
              <pre>{l.cypher}</pre>
              {Object.keys(l.params).length > 0 && <pre>{JSON.stringify(l.params, null, 2)}</pre>}
            </details>
          ))}
        </div>
      )}
    </Dialog>
  );
}
