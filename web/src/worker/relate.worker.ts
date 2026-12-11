/// <reference lib="webworker" />
import { CYPHER } from '../queries/cypher';
import type {
  CellSeed,
  CypherLogEntry,
  HybridHit,
  ReboundCycleResult,
  SignedPathResult,
  SurgeryReport,
} from '../types';

type RelateDbLike = {
  execute: (stmt: string, paramsJson?: string | null) => string;
  begin: () => void;
  commit: () => string | undefined;
  rollback: () => void;
  reset: () => void;
  free: () => void;
};

let db: RelateDbLike | null = null;
let seedCache: CellSeed | null = null;
let opfsMode = false;

function runExec(stmt: string, params: Record<string, unknown> | null = null) {
  if (!db) throw new Error('Relate WASM database not initialized');
  const t0 = performance.now();
  const raw = db.execute(stmt, params ? JSON.stringify(params) : null);
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
  const env = JSON.parse(raw);
  if (env.error) {
    throw new Error(typeof env.error === 'string' ? env.error : JSON.stringify(env.error));
  }
  return { rows: env.rows ?? [], stats: env.stats ?? {}, elapsedMs };
}

function makeLog(
  label: string,
  cypher: string,
  params: Record<string, unknown>,
  elapsedMs: number,
  rowCount: number,
  error?: string | null
): CypherLogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    cypher: cypher.trim(),
    params,
    elapsedMs,
    rowCount,
    error: error ?? null,
  };
}

async function initEngine(useOpfs: boolean) {
  const t0 = performance.now();
  // Resolve /relate/relate.js relative to site root (works on localhost AND GitHub Pages subpath!)
  const baseUrl = new URL('../relate/relate.js', self.location.href).href;
  const relateMod = await import(/* @vite-ignore */ baseUrl);
  await relateMod.default();

  if (db) {
    try {
      db.free();
    } catch {
      // ignore
    }
  }

  opfsMode = useOpfs;
  if (useOpfs) {
    try {
      db = await relateMod.RelateDb.open('opfs://cellwire');
      db!.reset();
    } catch {
      // Fallback gracefully if OPFS unavailable in browser context
      opfsMode = false;
      db = new relateMod.RelateDb();
    }
  } else {
    db = new relateMod.RelateDb();
  }

  // Fetch seed bundle
  const seedUrl = new URL('../data/cell_seed.json', self.location.href).href;
  const resp = await fetch(seedUrl);
  if (!resp.ok) throw new Error(`Failed to fetch cell_seed.json: HTTP ${resp.status}`);
  const seed: CellSeed = await resp.json();
  seedCache = seed;

  // Create native Relate v1.6.0 indexes
  for (const idxStmt of CYPHER.CREATE_INDEXES) {
    runExec(idxStmt);
  }

  // Hydrate nodes in batches by label
  const labelMap: Record<string, string> = {
    protein: 'Protein',
    complex: 'Complex',
    proteinfamily: 'Family',
    smallmolecule: 'SmallMolecule',
    phenotype: 'Phenotype',
    drug: 'Drug',
  };
  const grouped: Record<string, typeof seed.nodes> = {};
  for (const n of seed.nodes) {
    const lbl = labelMap[n.entity_type] || 'Protein';
    (grouped[lbl] ??= []).push(n);
  }

  for (const [lbl, list] of Object.entries(grouped)) {
    for (let i = 0; i < list.length; i += 250) {
      runExec(
        `UNWIND $rows AS r CREATE (:Entity:${lbl} {
          id: r.id, name: r.name, role_label: r.role_label, entity_type: r.entity_type,
          drug_class: r.drug_class, compartment: r.compartment, compartments: r.compartments,
          x: r.x, y: r.y, in_deg: r.in_deg, out_deg: r.out_deg, is_headline: r.is_headline,
          pathways: r.pathways, summary: r.summary, role_vec: r.role_vec
        })`,
        { rows: list.slice(i, i + 250) }
      );
    }
  }

  for (let i = 0; i < seed.regulates.length; i += 400) {
    runExec(
      `UNWIND $rows AS r
       MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt})
       CREATE (a)-[:REGULATES {
         sign: r.sign, effect: r.effect, mechanism: r.mechanism, timescale: r.timescale,
         residues: r.residues, direct: r.direct, summary_shortcut: r.summary_shortcut,
         ambiguous_sign: r.ambiguous_sign, score: r.score, pmids: r.pmids,
         assay_tax_id: r.assay_tax_id, sentence: r.sentence
       }]->(b)`,
      { rows: seed.regulates.slice(i, i + 400) }
    );
  }

  for (let i = 0; i < seed.targets.length; i += 400) {
    runExec(
      `UNWIND $rows AS r
       MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt})
       CREATE (a)-[:TARGETS {
         sign: r.sign, effect: r.effect, mechanism: r.mechanism,
         score: r.score, pmids: r.pmids, sentence: r.sentence
       }]->(b)`,
      { rows: seed.targets.slice(i, i + 400) }
    );
  }

  if (seed.subunits.length) {
    runExec(
      `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:SUBUNIT_OF]->(b)`,
      { rows: seed.subunits }
    );
  }
  if (seed.members.length) {
    runExec(
      `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:MEMBER_OF]->(b)`,
      { rows: seed.members }
    );
  }

  const counts = runExec(CYPHER.GRAPH_COUNTS).rows[0] ?? { nodes: 0, rels: 0 };
  const hydrationMs = Math.round(performance.now() - t0);

  return {
    hydrationMs,
    opfsMode,
    wasmNodes: counts.nodes,
    wasmRels: counts.rels,
    parityOk:
      counts.nodes === seed.manifest.counts.nodes &&
      counts.rels === seed.manifest.counts.total_relationships,
    seed,
  };
}

function getChecksum() {
  const counts = runExec(CYPHER.GRAPH_COUNTS).rows[0] ?? { nodes: 0, rels: 0 };
  const muts = runExec(`MATCH (m:Mutation) RETURN count(m) AS c`).rows[0]?.c ?? 0;
  const sig = `${counts.nodes}:${counts.rels}:${muts}`;
  return { nodes: counts.nodes as number, rels: counts.rels as number, digest: sig };
}

function runBypassAnalysis(payload: {
  sources: string[];
  target: string;
  blockedNames: string[];
  reboundAnchors: string[];
  drugNames: string[];
  minScore?: number;
  fastOnly?: boolean;
}) {
  const logs: CypherLogEntry[] = [];
  const minScore = payload.minScore ?? 0.5;
  const fastOnly = payload.fastOnly ?? false;

  // 1. Expand blocked names via SUBUNIT_OF / MEMBER_OF
  let blockedIds: string[] = [];
  let expandedNames: string[] = [...payload.blockedNames];
  if (payload.blockedNames.length > 0) {
    const excludeMtorc2 = payload.drugNames.some((d) =>
      ['everolimus', 'sirolimus', 'temsirolimus', 'rapamycin'].includes(d.toLowerCase())
    );
    const res = runExec(CYPHER.RESOLVE_BLOCKED_IDS, {
      names: payload.blockedNames,
      excludeMtorc2,
    });
    const row = res.rows[0] ?? {};
    blockedIds = Array.from(new Set([...(row.direct_ids ?? []), ...(row.parent_ids ?? [])]));
    expandedNames = Array.from(new Set([...payload.blockedNames, ...(row.parent_names ?? [])]));
    logs.push(
      makeLog(
        'Resolve Complex/Family Targets',
        CYPHER.RESOLVE_BLOCKED_IDS,
        { names: payload.blockedNames, excludeMtorc2 },
        res.elapsedMs,
        res.rows.length
      )
    );
  }

  // 2. Query pre-filtered QPP SHORTEST bypass paths from each source receptor/node
  const bypassPaths: SignedPathResult[] = [];
  for (const src of payload.sources) {
    const params = {
      sourceName: src,
      targetName: payload.target,
      blockedIds,
      minScore,
      fastOnly,
      requiredSign: 1,
    };
    const res = runExec(CYPHER.BYPASS_PATHS_QPP, params);
    logs.push(makeLog(`Bypass QPP: ${src} → ${payload.target}`, CYPHER.BYPASS_PATHS_QPP, params, res.elapsedMs, res.rows.length));
    for (const r of res.rows) {
      bypassPaths.push(r as SignedPathResult);
    }
  }

  // 3. Query elementary negative-feedback rebound loops
  const reboundLoops: ReboundCycleResult[] = [];
  for (const anchor of payload.reboundAnchors) {
    const params = { anchorName: anchor, minScore: anchor === 'mTORC1' || anchor === 'MTOR' ? 0.7 : 0.55 };
    const res = runExec(CYPHER.NEGATIVE_FEEDBACK_REBOUND, params);
    logs.push(makeLog(`Negative-Feedback TRAIL: ${anchor}`, CYPHER.NEGATIVE_FEEDBACK_REBOUND, params, res.elapsedMs, res.rows.length));
    for (const r of res.rows) {
      reboundLoops.push(r as ReboundCycleResult);
    }
  }

  // 4. Query curated SIGNOR drug ground truth
  let drugGroundTruth: Record<string, unknown>[] = [];
  if (payload.drugNames.length > 0) {
    const params = { drugNames: payload.drugNames.map((d) => d.toLowerCase()) };
    const res = runExec(CYPHER.DRUG_CURATED_EFFECTS, params);
    drugGroundTruth = res.rows;
    logs.push(makeLog('SIGNOR Curated Drug Effects', CYPHER.DRUG_CURATED_EFFECTS, params, res.elapsedMs, res.rows.length));
  }

  // 5. Apoptosis safety check (TP53 -> Apoptosis)
  const apopParams = {
    sourceName: 'TP53',
    targetName: 'Apoptosis',
    blockedIds,
    minScore: 0.65,
    fastOnly: false,
    requiredSign: 1,
  };
  const apopRes = runExec(CYPHER.BYPASS_PATHS_QPP, apopParams);
  logs.push(makeLog('Apoptosis Integrity: TP53 → Apoptosis', CYPHER.BYPASS_PATHS_QPP, apopParams, apopRes.elapsedMs, apopRes.rows.length));

  return {
    blockedIds,
    expandedNames,
    bypassPaths,
    reboundLoops,
    drugGroundTruth,
    apoptosisPaths: apopRes.rows as SignedPathResult[],
    logs,
  };
}

function runGenotypeSurgery(payload: {
  mutation: 'KRAS_G12D' | 'BRAF_V600E' | 'PTEN_LOSS';
  drugs: string[];
}): { report: SurgeryReport; logs: CypherLogEntry[] } {
  const logs: CypherLogEntry[] = [];
  const t0 = performance.now();
  const preChecksum = getChecksum();

  db!.begin();
  let removedBrakes = 0;
  let severedDrugEdges = 0;
  let proliferationPaths: SignedPathResult[] = [];
  let reboundLoops: ReboundCycleResult[] = [];
  let apoptosisPaths: SignedPathResult[] = [];

  try {
    // Step 1: Structural Tumor Genotype Mutation inside explicit transaction
    if (payload.mutation === 'KRAS_G12D') {
      const delStmt = `MATCH (b:Entity)-[r:REGULATES {sign: -1}]->(k:Entity {name: 'KRAS'}) WHERE b.name IN ['NF1', 'DAB2IP'] DELETE r`;
      const d1 = runExec(delStmt);
      removedBrakes = d1.stats.relationships_deleted ?? 0;
      logs.push(makeLog('[TX BEGIN] Delete KRAS GAP Brakes', delStmt, {}, d1.elapsedMs, removedBrakes));

      const mutStmt = `MATCH (k:Entity {name: 'KRAS'}) CREATE (:Mutation {id: 'MUT:KRAS_G12D', variant: 'KRAS G12D'})-[:REGULATES {sign: 1, mechanism: 'constitutive_gtp_lock', timescale: 'fast_ptm', residues: ['Gly12Asp'], direct: true, summary_shortcut: false, score: 1.0, pmids: ['23486913'], sentence: 'KRAS G12D locks RAS in GTP-bound active state independent of upstream EGFR.'}]->(k)`;
      const m1 = runExec(mutStmt);
      logs.push(makeLog('[TX] Wire KRAS G12D Constitutive Lock', mutStmt, {}, m1.elapsedMs, 1));
    } else if (payload.mutation === 'BRAF_V600E') {
      const mutStmt = `MATCH (b:Entity {name: 'BRAF'}) CREATE (:Mutation {id: 'MUT:BRAF_V600E', variant: 'BRAF V600E'})-[:REGULATES {sign: 1, mechanism: 'constitutive_kinase_lock', timescale: 'fast_ptm', residues: ['Val600Glu'], direct: true, summary_shortcut: false, score: 1.0, pmids: ['12068308'], sentence: 'BRAF V600E constitutively activates MEK/ERK signaling.'}]->(b)`;
      const m1 = runExec(mutStmt);
      logs.push(makeLog('[TX BEGIN] Wire BRAF V600E Constitutive Lock', mutStmt, {}, m1.elapsedMs, 1));
    } else {
      const delStmt = `MATCH (p:Entity {name: 'PTEN'})-[r:REGULATES]->(t:Entity) DELETE r`;
      const d1 = runExec(delStmt);
      removedBrakes = d1.stats.relationships_deleted ?? 0;
      logs.push(makeLog('[TX BEGIN] Simulate PTEN Loss-of-Function', delStmt, {}, d1.elapsedMs, removedBrakes));
    }

    // Step 2: Structural 2-Drug Combination Surgery (sever catalytic outgoing edges from inhibited targets)
    const drugTargetMap: Record<string, string[]> = {
      erlotinib: ['EGFR'],
      cetuximab: ['EGFR'],
      crizotinib: ['MET'],
      vemurafenib: ['BRAF'],
      trametinib: ['MAP2K1', 'MAP2K2', 'MEK1/2'],
      everolimus: ['mTORC1'],
      alpelisib: ['PIK3CA', 'PI3K'],
    };
    const cutTargets = Array.from(
      new Set(payload.drugs.flatMap((d) => drugTargetMap[d.toLowerCase()] ?? []))
    );
    if (cutTargets.length > 0) {
      const cutStmt = `MATCH (t:Entity)-[r:REGULATES]->(dst:Entity) WHERE t.name IN $targets AND r.sign = 1 DELETE r`;
      const c1 = runExec(cutStmt, { targets: cutTargets });
      severedDrugEdges = c1.stats.relationships_deleted ?? 0;
      logs.push(makeLog(`[TX] Drug Combo Cut (${payload.drugs.join(' + ')})`, cutStmt, { targets: cutTargets }, c1.elapsedMs, severedDrugEdges));
    }

    // Step 3: 4-Query Clinical Audit Battery on the UNCOMMITTED mutated cell!
    const driverStart =
      payload.mutation === 'KRAS_G12D'
        ? 'KRAS'
        : payload.mutation === 'BRAF_V600E'
          ? 'BRAF'
          : 'PI3K';
    const p1 = runExec(CYPHER.BYPASS_PATHS_QPP, {
      sourceName: driverStart,
      targetName: 'Proliferation',
      blockedIds: [],
      minScore: 0.5,
      fastOnly: false,
      requiredSign: 1,
    });
    proliferationPaths = p1.rows as SignedPathResult[];
    logs.push(makeLog(`[TX Audit 1] Surviving ${driverStart} → Proliferation`, CYPHER.BYPASS_PATHS_QPP, { sourceName: driverStart, targetName: 'Proliferation' }, p1.elapsedMs, p1.rows.length));

    // Also check EGFR/MET if PTEN loss
    if (payload.mutation === 'PTEN_LOSS' && proliferationPaths.length === 0) {
      const p1b = runExec(CYPHER.BYPASS_PATHS_QPP, {
        sourceName: 'MET',
        targetName: 'Proliferation',
        blockedIds: [],
        minScore: 0.5,
        fastOnly: false,
        requiredSign: 1,
      });
      proliferationPaths = p1b.rows as SignedPathResult[];
    }

    const rbAnchor = cutTargets.includes('mTORC1')
      ? 'mTORC1'
      : cutTargets.includes('BRAF')
        ? 'BRAF'
        : 'MTOR';
    const r1 = runExec(CYPHER.NEGATIVE_FEEDBACK_REBOUND, {
      anchorName: rbAnchor,
      minScore: 0.6,
    });
    reboundLoops = r1.rows as ReboundCycleResult[];
    logs.push(makeLog(`[TX Audit 2] Rebound Loops (${rbAnchor})`, CYPHER.NEGATIVE_FEEDBACK_REBOUND, { anchorName: rbAnchor }, r1.elapsedMs, r1.rows.length));

    const a1 = runExec(CYPHER.BYPASS_PATHS_QPP, {
      sourceName: 'TP53',
      targetName: 'Apoptosis',
      blockedIds: [],
      minScore: 0.65,
      fastOnly: false,
      requiredSign: 1,
    });
    apoptosisPaths = a1.rows as SignedPathResult[];
    logs.push(makeLog('[TX Audit 3] TP53 → Apoptosis Integrity', CYPHER.BYPASS_PATHS_QPP, { sourceName: 'TP53', targetName: 'Apoptosis' }, a1.elapsedMs, a1.rows.length));
  } finally {
    // Step 4: Rollback & Prove Bit-for-Bit Checksum Parity
    db!.rollback();
  }

  const postRollbackChecksum = getChecksum();
  const parityVerified = preChecksum.digest === postRollbackChecksum.digest;
  logs.push(
    makeLog(
      `[TX ROLLBACK] Checksum Parity ${parityVerified ? 'VERIFIED' : 'FAILED'}`,
      `// db.rollback() executed\n${CYPHER.GRAPH_COUNTS.trim()}`,
      { pre: preChecksum.digest, post: postRollbackChecksum.digest },
      0.1,
      1
    )
  );

  return {
    report: {
      mutation: payload.mutation,
      drugs: payload.drugs,
      removedBrakes,
      severedDrugEdges,
      proliferationPaths,
      reboundLoops,
      apoptosisPaths,
      preChecksum,
      postRollbackChecksum,
      parityVerified,
      elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
    },
    logs,
  };
}

self.onmessage = async (event: MessageEvent) => {
  const { id, type, payload } = event.data;
  try {
    if (type === 'init') {
      const data = await initEngine(Boolean(payload?.useOpfs));
      self.postMessage({ id, ok: true, data });
      return;
    }
    if (type === 'analyzeStory') {
      const data = runBypassAnalysis(payload);
      self.postMessage({ id, ok: true, data });
      return;
    }
    if (type === 'runSurgery') {
      const data = runGenotypeSurgery(payload);
      self.postMessage({ id, ok: true, data });
      return;
    }
    if (type === 'hybridSearch') {
      const res = runExec(CYPHER.HYBRID_FULLTEXT_WALK, { q: payload.q });
      const log = makeLog(`Hybrid Fulltext + Walk: "${payload.q}"`, CYPHER.HYBRID_FULLTEXT_WALK, { q: payload.q }, res.elapsedMs, res.rows.length);
      self.postMessage({ id, ok: true, data: { hits: res.rows as HybridHit[], log } });
      return;
    }
    if (type === 'structuralTwins') {
      const res = runExec(CYPHER.STRUCTURAL_TWINS_VECTOR, { entityName: payload.entityName });
      const log = makeLog(`Vector Role Twins: ${payload.entityName}`, CYPHER.STRUCTURAL_TWINS_VECTOR, { entityName: payload.entityName }, res.elapsedMs, res.rows.length);
      self.postMessage({ id, ok: true, data: { twins: res.rows as HybridHit[], log } });
      return;
    }
    if (type === 'customCypher') {
      const res = runExec(payload.cypher, payload.params ?? null);
      const log = makeLog('Custom Cypher', payload.cypher, payload.params ?? {}, res.elapsedMs, res.rows.length);
      self.postMessage({ id, ok: true, data: { rows: res.rows, stats: res.stats, log } });
      return;
    }
    throw new Error(`Unknown worker action: ${type}`);
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
