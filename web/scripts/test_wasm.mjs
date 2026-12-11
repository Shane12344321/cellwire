#!/usr/bin/env node
/**
 * Headless Node.js smoke & parity test for `@relate/relate-wasm@1.6.0`.
 * Hydrates `public/data/cell_seed.json` into Relate WASM, verifies node/edge parity,
 * runs all 5 Cypher 25 query families (QPP SHORTEST, TRAIL signed cycles, FULLTEXT SEARCH,
 * VECTOR SEARCH, and multi-statement begin()/rollback() checksum parity).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');
const wasmPath = path.join(webDir, 'public', 'relate', 'relate_bg.wasm');
const seedPath = path.join(webDir, 'public', 'data', 'cell_seed.json');

const relateMod = await import(path.join(webDir, 'public', 'relate', 'relate.js'));
const wasmBytes = fs.readFileSync(wasmPath);
await relateMod.default({ module_or_path: wasmBytes });

const db = new relateMod.RelateDb();
const seed = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));

function exec(stmt, params = null) {
  const raw = db.execute(stmt, params ? JSON.stringify(params) : null);
  const env = JSON.parse(raw);
  if (env.error) throw new Error(`Cypher error: ${JSON.stringify(env.error)}\nQuery: ${stmt}`);
  return env;
}

const t0 = performance.now();
exec(`CREATE INDEX entity_id IF NOT EXISTS FOR (e:Entity) ON (e.id)`);
exec(`CREATE INDEX entity_name IF NOT EXISTS FOR (e:Entity) ON (e.name)`);
exec(`CREATE FULLTEXT INDEX entity_fts IF NOT EXISTS FOR (e:Entity) ON EACH [e.name, e.role_label, e.summary]`);
exec(`CREATE VECTOR INDEX entity_vec IF NOT EXISTS FOR (e:Entity) ON (e.role_vec) OPTIONS {indexConfig: {\`vector.dimensions\`: 8, \`vector.similarity_function\`: 'cosine'}}`);

const labelMap = { protein: 'Protein', complex: 'Complex', proteinfamily: 'Family', smallmolecule: 'SmallMolecule', phenotype: 'Phenotype', drug: 'Drug' };
const grouped = {};
for (const n of seed.nodes) {
  const lbl = labelMap[n.entity_type] || 'Protein';
  (grouped[lbl] ??= []).push(n);
}
for (const [lbl, list] of Object.entries(grouped)) {
  for (let i = 0; i < list.length; i += 250) {
    exec(
      `UNWIND $rows AS r CREATE (:Entity:${lbl} {id: r.id, name: r.name, role_label: r.role_label, entity_type: r.entity_type, compartment: r.compartment, summary: r.summary, role_vec: r.role_vec})`,
      { rows: list.slice(i, i + 250) }
    );
  }
}
for (let i = 0; i < seed.regulates.length; i += 400) {
  exec(
    `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:REGULATES {sign: r.sign, mechanism: r.mechanism, timescale: r.timescale, residues: r.residues, direct: r.direct, summary_shortcut: r.summary_shortcut, score: r.score, pmids: r.pmids, sentence: r.sentence}]->(b)`,
    { rows: seed.regulates.slice(i, i + 400) }
  );
}
for (let i = 0; i < seed.targets.length; i += 400) {
  exec(
    `UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:TARGETS {sign: r.sign, score: r.score, pmids: r.pmids}]->(b)`,
    { rows: seed.targets.slice(i, i + 400) }
  );
}
if (seed.subunits.length) exec(`UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:SUBUNIT_OF]->(b)`, { rows: seed.subunits });
if (seed.members.length) exec(`UNWIND $rows AS r MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) CREATE (a)-[:MEMBER_OF]->(b)`, { rows: seed.members });

const hydrateMs = Math.round(performance.now() - t0);
const counts = exec(`MATCH (n:Entity) WITH count(n) AS nodes MATCH ()-[r]->() RETURN nodes, count(r) AS rels`).rows[0];
console.log(`[WASM PASS] Hydrated ${counts.nodes} nodes & ${counts.rels} rels in ${hydrateMs} ms`);
if (counts.nodes !== seed.manifest.counts.nodes || counts.rels !== seed.manifest.counts.total_relationships) {
  throw new Error('WASM parity mismatch!');
}

// 1. Pre-filtered QPP SHORTEST bypass
const egfrId = seed.nodes.find((n) => n.name === 'EGFR').id;
const bp = exec(
  `MATCH p = SHORTEST 3 (src:Entity {name: 'MET'})((u)-[r:REGULATES WHERE r.summary_shortcut = false AND r.score >= 0.5]->(v:Entity WHERE NOT v.id IN $blocked)){1,6}(ph:Entity {name: 'Proliferation'}) WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign WHERE net_sign = 1 RETURN [n IN nodes(p) | n.name] AS cascade`,
  { blocked: [egfrId] }
).rows;
if (!bp.length) throw new Error('Expected EGFR-blocked MET bypass in WASM');
console.log(`[WASM PASS] QPP Bypass: ${bp[0].cascade.join(' -> ')}`);

// 2. TRAIL elementary signed negative feedback loop
const cyc = exec(
  `MATCH p = TRAIL (src:Entity {name: 'mTORC1'})((u)-[r:REGULATES WHERE r.direct = true AND r.score >= 0.7]->(v:Entity)){2,5}(src) WHERE size(coll.distinct(nodes(p)[0..-1])) = length(p) WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign WHERE net_sign = -1 RETURN [n IN nodes(p) | n.name] AS loop LIMIT 3`
).rows;
if (!cyc.length) throw new Error('Expected mTORC1 rebound loop in WASM');
console.log(`[WASM PASS] TRAIL Rebound: ${cyc[0].loop.join(' -> ')}`);

// 3. Native Cypher 25 FULLTEXT & VECTOR SEARCH
const fts = exec(`MATCH (e:Entity) SEARCH e IN (FULLTEXT INDEX entity_fts FOR 'Growth Antenna EGFR' LIMIT 5) SCORE AS score RETURN e.name AS name, score`).rows;
if (!fts.length) throw new Error('Expected FULLTEXT hits in WASM');
const qvec = exec(`MATCH (e:Entity {name: 'EGFR'}) RETURN e.role_vec AS v`).rows[0].v;
const vec = exec(`MATCH (e:Entity) SEARCH e IN (VECTOR INDEX entity_vec FOR $v LIMIT 5) SCORE AS score RETURN e.name AS name, score`, { v: qvec }).rows;
if (!vec.length) throw new Error('Expected VECTOR hits in WASM');
console.log(`[WASM PASS] Native SEARCH: FTS=${fts.slice(0, 3).map((x) => x.name)} | VEC=${vec.slice(0, 3).map((x) => x.name)}`);

// 4. Multi-statement begin() / rollback() surgery parity
db.begin();
exec(`MATCH (b:Entity)-[r:REGULATES {sign: -1}]->(k:Entity {name: 'KRAS'}) WHERE b.name IN ['NF1', 'DAB2IP'] DELETE r`);
exec(`MATCH (k:Entity {name: 'KRAS'}) CREATE (:Mutation {id: 'MUT:KRAS_G12D', variant: 'KRAS G12D'})-[:REGULATES {sign: 1, summary_shortcut: false, score: 1.0}]->(k)`);
db.rollback();
const after = exec(`MATCH (n:Entity) WITH count(n) AS nodes MATCH ()-[r]->() RETURN nodes, count(r) AS rels`).rows[0];
if (after.nodes !== counts.nodes || after.rels !== counts.rels) {
  throw new Error('WASM rollback parity failed!');
}
console.log(`[WASM PASS] Multi-statement BEGIN/ROLLBACK parity verified (${after.nodes} nodes, ${after.rels} rels)`);
db.free();
