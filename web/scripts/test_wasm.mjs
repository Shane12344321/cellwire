#!/usr/bin/env node
/**
 * Headless verification of @relate/relate-wasm@1.6.0 using the EXACT shared
 * Cypher 25 queries from `web/src/queries/cypher.mjs`:
 *  1. Hydrates `web/public/data/cell_seed.json` & verifies exact node/edge parity.
 *  2. Runs Adversarial Signed-Path Regression (3 shorter negative paths + 1 longer positive path).
 *  3. Runs parity-encoded QPP `SHORTEST` bypass (0-neg MET bypass + 2-neg TP53 -| BCL2 -| Apoptosis).
 *  4. Runs `TRAIL` negative-feedback rebound cycle (`mTORC1 -> RPS6KB1 -| ...`).
 *  5. Runs native Cypher 25 `SEARCH` (FULLTEXT + VECTOR).
 *  6. Runs multi-statement `begin()/rollback()` with topological edge-set parity proof.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CYPHER } from '../src/queries/cypher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');
const relateMod = await import(path.join(webDir, 'public/relate/relate.js'));
const wasmBytes = fs.readFileSync(path.join(webDir, 'public/relate/relate_bg.wasm'));
await relateMod.default(wasmBytes);

function exec(db, stmt, params = null) {
  const env = JSON.parse(db.execute(stmt, params ? JSON.stringify(params) : null));
  if (env.error) throw new Error(typeof env.error === 'string' ? env.error : JSON.stringify(env.error));
  return env;
}

// 1. Adversarial Signed-Path Regression inside WASM
{
  const advDb = new relateMod.RelateDb();
  exec(advDb, `
    CREATE (s:Entity {id:'S', name:'S'}), (t:Entity {id:'T', name:'T'}),
      (n1:Entity {id:'N1', name:'N1'}), (n2:Entity {id:'N2', name:'N2'}), (n3:Entity {id:'N3', name:'N3'}),
      (p1:Entity {id:'P1', name:'P1'}), (p2:Entity {id:'P2', name:'P2'}),
      (s)-[:REGULATES {sign:-1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'inhibits', residues:[], pmids:['1'], sentence:''}]->(n1)
         -[:REGULATES {sign:1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'activates', residues:[], pmids:['1'], sentence:''}]->(t),
      (s)-[:REGULATES {sign:-1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'inhibits', residues:[], pmids:['1'], sentence:''}]->(n2)
         -[:REGULATES {sign:1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'activates', residues:[], pmids:['1'], sentence:''}]->(t),
      (s)-[:REGULATES {sign:-1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'inhibits', residues:[], pmids:['1'], sentence:''}]->(n3)
         -[:REGULATES {sign:1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'activates', residues:[], pmids:['1'], sentence:''}]->(t),
      (s)-[:REGULATES {sign:1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'activates', residues:[], pmids:['1'], sentence:''}]->(p1)
         -[:REGULATES {sign:1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'activates', residues:[], pmids:['1'], sentence:''}]->(p2)
         -[:REGULATES {sign:1, summary_shortcut:false, score:0.9, timescale:'fast_ptm', mechanism:'activates', residues:[], pmids:['1'], sentence:''}]->(t)
  `);
  const res = exec(advDb, CYPHER.BYPASS_PATHS_QPP, {
    sourceName: 'S',
    targetName: 'T',
    blockedIds: [],
    minScore: 0.5,
    fastOnly: false,
  });
  if (!res.rows.some((r) => r.nodeNames.join('->') === 'S->P1->P2->T')) {
    throw new Error('WASM adversarial signed-path regression failed!');
  }
  advDb.free();
  console.log('[WASM PASS] Adversarial 3-negative-shorter-paths regression verified');
}

// 2. Hydrate full cell graph
const seed = JSON.parse(fs.readFileSync(path.join(webDir, 'public/data/cell_seed.json'), 'utf-8'));
const t0 = performance.now();
const db = new relateMod.RelateDb();

for (const idxStmt of CYPHER.CREATE_INDEXES) {
  exec(db, idxStmt);
}

const labelMap = { protein: 'Protein', complex: 'Complex', proteinfamily: 'Family', smallmolecule: 'SmallMolecule', phenotype: 'Phenotype', drug: 'Drug' };
const grouped = {};
for (const n of seed.nodes) (grouped[labelMap[n.entity_type] || 'Protein'] ||= []).push(n);
for (const [lbl, list] of Object.entries(grouped)) {
  for (let i = 0; i < list.length; i += 250) {
    exec(db, `UNWIND $rows AS r CREATE (:Entity:${lbl} {id: r.id, name: r.name, role_label: r.role_label, entity_type: r.entity_type, drug_class: r.drug_class, compartment: r.compartment, compartments: r.compartments, x: r.x, y: r.y, in_deg: r.in_deg, out_deg: r.out_deg, is_headline: r.is_headline, pathways: r.pathways, summary: r.summary, role_vec: r.role_vec})`, { rows: list.slice(i, i + 250) });
  }
}
for (let i = 0; i < seed.regulates.length; i += 400) {
  exec(db, `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:REGULATES {sign: r.sign, effect: r.effect, mechanism: r.mechanism, timescale: r.timescale, residues: r.residues, direct: r.direct, summary_shortcut: r.summary_shortcut, ambiguous_sign: r.ambiguous_sign, score: r.score, pmids: r.pmids, assay_tax_id: r.assay_tax_id, sentence: r.sentence}]->(b)`, { rows: seed.regulates.slice(i, i + 400) });
}
for (let i = 0; i < seed.targets.length; i += 400) {
  exec(db, `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:TARGETS {sign: r.sign, effect: r.effect, mechanism: r.mechanism, score: r.score, pmids: r.pmids, sentence: r.sentence}]->(b)`, { rows: seed.targets.slice(i, i + 400) });
}
exec(db, `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:SUBUNIT_OF]->(b)`, { rows: seed.subunits });
exec(db, `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:MEMBER_OF]->(b)`, { rows: seed.members });

const dt = Math.round(performance.now() - t0);
const cnt = exec(db, CYPHER.GRAPH_COUNTS).rows[0];
if (cnt.nodes !== seed.manifest.counts.nodes || cnt.rels !== seed.manifest.counts.total_relationships) {
  throw new Error(`WASM count mismatch: ${JSON.stringify(cnt)}`);
}
console.log(`[WASM PASS] Hydrated ${cnt.nodes} nodes & ${cnt.rels} rels in ${dt} ms`);

// 3. Parity-encoded QPP bypass (0-neg MET + 2-neg TP53 -| BCL2 -| Apoptosis)
const egfrId = seed.nodes.find((n) => n.name === 'EGFR').id;
const bp = exec(db, CYPHER.BYPASS_PATHS_QPP, { sourceName: 'MET', targetName: 'Proliferation', blockedIds: [egfrId], minScore: 0.5, fastOnly: false });
if (!bp.rows.length) throw new Error('WASM MET bypass returned 0 rows');
const ap = exec(db, CYPHER.BYPASS_PATHS_QPP, { sourceName: 'TP53', targetName: 'Apoptosis', blockedIds: [], minScore: 0.65, fastOnly: false });
if (!ap.rows.some((r) => r.nodeNames.join('->') === 'TP53->BCL2->Apoptosis')) {
  throw new Error('WASM double-negative TP53 -| BCL2 -| Apoptosis not found');
}
console.log(`[WASM PASS] Parity QPP: ${bp.rows[0].nodeNames.join(' -> ')} | Double-neg: TP53 -| BCL2 -| Apoptosis`);

// 4. TRAIL negative-feedback rebound
const rb = exec(db, CYPHER.NEGATIVE_FEEDBACK_REBOUND, { anchorName: 'mTORC1', minScore: 0.7 });
if (!rb.rows.length) throw new Error('WASM TRAIL rebound returned 0 rows');
console.log(`[WASM PASS] TRAIL Rebound: ${rb.rows[0].nodeNames.join(' -> ')}`);

// 5. Native FULLTEXT & VECTOR SEARCH
const fts = exec(db, CYPHER.HYBRID_FULLTEXT_WALK, { q: 'EGFR' });
const vec = exec(db, CYPHER.STRUCTURAL_TWINS_VECTOR, { entityName: 'EGFR' });
if (!fts.rows.length || !vec.rows.length) throw new Error('WASM SEARCH returned 0 rows');
console.log(`[WASM PASS] Native SEARCH: FTS=${fts.rows.slice(0, 3).map((r) => r.name)} | VEC=${vec.rows.slice(0, 3).map((r) => r.name)}`);

// 6. Topological SHA-256 BEGIN/ROLLBACK parity
function wasmTopoHash() {
  const rows = exec(db, CYPHER.GRAPH_TOPOLOGY_EDGES).rows;
  const h = crypto.createHash('sha256');
  for (const r of rows) h.update(`${r.src}|${r.relType}|${r.sign}|${r.tgt}\n`);
  return h.digest('hex').slice(0, 16);
}
const pre = wasmTopoHash();
db.begin();
exec(db, `MATCH (b:Entity)-[r:REGULATES {sign: -1}]->(k:Entity {name: 'KRAS'}) WHERE b.name IN ['NF1', 'DAB2IP'] DELETE r`);
const mid = wasmTopoHash();
db.rollback();
const post = wasmTopoHash();
if (pre === mid || pre !== post) {
  throw new Error(`WASM rollback topology hash mismatch: pre=${pre} mid=${mid} post=${post}`);
}
console.log(`[WASM PASS] Multi-statement BEGIN/ROLLBACK topological SHA-256 parity: ${pre} ->(mutated:${mid})-> ${post}`);
db.free();
