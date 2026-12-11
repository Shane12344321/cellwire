/**
 * Single Source of Truth for all Relate v1.6.0 Cypher 25 queries in CellWire.
 *
 * Imported identically by:
 *  - Browser WASM Web Worker (`web/src/worker/relate.worker.ts`)
 *  - Headless WASM test suite (`web/scripts/test_wasm.mjs`)
 *  - Native store builder, 212-case Signed BFS Oracle, & 36-case Verification Suite (`pipeline/build_and_verify_native.mjs`)
 *
 * Key Relate v1.6.0 correctness guarantees:
 *  1. Parity-Encoded QPP `SHORTEST` (Zero Post-Selection Sign Filtering):
 *     Rather than running unsigned `SHORTEST k` and filtering `WHERE net_sign = +1` afterward
 *     (which causes false negatives whenever `>= k` shorter inhibitory paths exist),
 *     we encode sign parity directly INSIDE the QPP via a single UNION of:
 *       - Branch A (0 inhibitory edges, 1..6 hops): `r.sign = 1` inside QPP
 *       - Branch B (2 inhibitory edges, double-negative switches like TP53 -| BCL2 -| Apoptosis):
 *         `{0,2}` activating -> `(-1)` -> `{0,1}` activating -> `(-1)` -> `{0,1}` activating
 *     Blocked nodes (`$blockedIds`) are excluded inside every hop AND on `src`.
 *  2. Elementary Signed Negative-Feedback Cycles (`TRAIL` + `coll.distinct()`):
 *     Finds simple directed cycles with odd inhibitory count (`net_sign = -1`).
 *  3. Native Cypher 25 `SEARCH ... FULLTEXT INDEX` & `SEARCH ... VECTOR INDEX`.
 */

export const CYPHER = {
  CREATE_INDEXES: [
    `CREATE INDEX entity_id IF NOT EXISTS FOR (e:Entity) ON (e.id)`,
    `CREATE INDEX entity_name IF NOT EXISTS FOR (e:Entity) ON (e.name)`,
    `CREATE FULLTEXT INDEX entity_fts IF NOT EXISTS FOR (e:Entity) ON EACH [e.name, e.role_label, e.summary]`,
    `CREATE VECTOR INDEX entity_vec IF NOT EXISTS FOR (e:Entity) ON (e.role_vec) OPTIONS {indexConfig: {\`vector.dimensions\`: 8, \`vector.similarity_function\`: 'cosine'}}`,
  ],

  /**
   * Expand a list of blocked entity names to include any containing Complex or Family
   * via explicit SUBUNIT_OF / MEMBER_OF edges (e.g., MTOR -> mTORC1).
   */
  RESOLVE_BLOCKED_IDS: `
MATCH (e:Entity)
WHERE e.name IN $names
OPTIONAL MATCH (e)-[:SUBUNIT_OF|MEMBER_OF]->(parent:Entity)
WHERE NOT ($excludeMtorc2 = true AND parent.name = 'mTORC2')
RETURN collect(DISTINCT e.id) AS direct_ids,
       collect(DISTINCT parent.id) AS parent_ids,
       collect(DISTINCT parent.name) AS parent_names
`,

  /**
   * Parity-encoded Cypher 25 QPP SHORTEST activating-path query (0 or 2 inhibitory edges).
   * Eliminates the post-selection sign-filtering false-negative bug completely.
   */
  BYPASS_PATHS_QPP: `
MATCH p = SHORTEST 5 (src:Entity {name: $sourceName})
  ((u)-[r:REGULATES WHERE r.sign = 1 AND r.summary_shortcut = false AND r.score >= $minScore AND ($fastOnly = false OR r.timescale = 'fast_ptm')]->(v:Entity WHERE NOT v.id IN $blockedIds)){1,6}
  (ph:Entity {name: $targetName})
WHERE NOT src.id IN $blockedIds
RETURN [n IN nodes(p) | n.id] AS nodeIds,
       [n IN nodes(p) | n.name] AS nodeNames,
       1 AS netSign,
       length(p) AS hops,
       [i IN range(0, length(p) - 1) | {
         from: nodes(p)[i].name,
         to: nodes(p)[i + 1].name,
         sign: relationships(p)[i].sign,
         mechanism: relationships(p)[i].mechanism,
         residues: relationships(p)[i].residues,
         pmids: relationships(p)[i].pmids,
         score: relationships(p)[i].score,
         timescale: relationships(p)[i].timescale,
         sentence: relationships(p)[i].sentence
       }] AS receipts
UNION
MATCH p = SHORTEST 3 (src:Entity {name: $sourceName})
  ((u1)-[r1:REGULATES WHERE r1.sign = 1 AND r1.summary_shortcut = false AND r1.score >= $minScore AND ($fastOnly = false OR r1.timescale = 'fast_ptm')]->(v1:Entity WHERE NOT v1.id IN $blockedIds)){0,2}
  (a)-[e1:REGULATES WHERE e1.sign = -1 AND e1.summary_shortcut = false AND e1.score >= $minScore AND ($fastOnly = false OR e1.timescale = 'fast_ptm')]->(b:Entity WHERE NOT b.id IN $blockedIds)
  ((u2)-[r2:REGULATES WHERE r2.sign = 1 AND r2.summary_shortcut = false AND r2.score >= $minScore AND ($fastOnly = false OR r2.timescale = 'fast_ptm')]->(v2:Entity WHERE NOT v2.id IN $blockedIds)){0,1}
  (c)-[e2:REGULATES WHERE e2.sign = -1 AND e2.summary_shortcut = false AND e2.score >= $minScore AND ($fastOnly = false OR e2.timescale = 'fast_ptm')]->(d:Entity WHERE NOT d.id IN $blockedIds)
  ((u3)-[r3:REGULATES WHERE r3.sign = 1 AND r3.summary_shortcut = false AND r3.score >= $minScore AND ($fastOnly = false OR r3.timescale = 'fast_ptm')]->(v3:Entity WHERE NOT v3.id IN $blockedIds)){0,1}
  (ph:Entity {name: $targetName})
WHERE NOT src.id IN $blockedIds
RETURN [n IN nodes(p) | n.id] AS nodeIds,
       [n IN nodes(p) | n.name] AS nodeNames,
       1 AS netSign,
       length(p) AS hops,
       [i IN range(0, length(p) - 1) | {
         from: nodes(p)[i].name,
         to: nodes(p)[i + 1].name,
         sign: relationships(p)[i].sign,
         mechanism: relationships(p)[i].mechanism,
         residues: relationships(p)[i].residues,
         pmids: relationships(p)[i].pmids,
         score: relationships(p)[i].score,
         timescale: relationships(p)[i].timescale,
         sentence: relationships(p)[i].sentence
       }] AS receipts
`,

  /**
   * Elementary signed negative-feedback rebound loops (net_sign = -1)
   * anchored on the inhibited target/complex using TRAIL + coll.distinct().
   */
  NEGATIVE_FEEDBACK_REBOUND: `
MATCH p = TRAIL (src:Entity {name: $anchorName})
  ((u)-[r:REGULATES WHERE r.direct = true AND r.score >= $minScore]->(v:Entity)){2,6}
  (src)
WHERE size(coll.distinct(nodes(p)[0..-1])) = length(p)
WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign
WHERE net_sign = -1
RETURN [n IN nodes(p) | n.id] AS nodeIds,
       [n IN nodes(p) | n.name] AS nodeNames,
       net_sign AS netSign,
       length(p) AS hops,
       [i IN range(0, length(p) - 1) | {
         from: nodes(p)[i].name,
         to: nodes(p)[i + 1].name,
         sign: relationships(p)[i].sign,
         mechanism: relationships(p)[i].mechanism,
         residues: relationships(p)[i].residues,
         pmids: relationships(p)[i].pmids,
         score: relationships(p)[i].score,
         timescale: relationships(p)[i].timescale,
         sentence: relationships(p)[i].sentence
       }] AS receipts
ORDER BY hops ASC
LIMIT 6
`,

  /**
   * SIGNOR primary wet-lab drug ground-truth check (e.g., sirolimus -> up-regulates AKT1/IRS1).
   */
  DRUG_CURATED_EFFECTS: `
MATCH (d:Drug)-[r:TARGETS]->(t:Entity)
WHERE toLower(d.name) IN $drugNames
RETURN d.name AS drug, t.name AS target, r.sign AS sign, r.effect AS effect,
       r.score AS score, r.pmids AS pmids, r.sentence AS sentence
ORDER BY r.score DESC
LIMIT 12
`,

  /**
   * Idiomatic Relate v1.6.0 Hybrid Fulltext SEARCH + 1-hop signed neighborhood walk.
   */
  HYBRID_FULLTEXT_WALK: `
MATCH (e:Entity)
SEARCH e IN (FULLTEXT INDEX entity_fts FOR $q LIMIT 8) SCORE AS score
OPTIONAL MATCH (e)-[r:REGULATES]-(nb:Entity)
WHERE r.score >= 0.5
RETURN e.id AS id, e.name AS name, e.role_label AS role_label,
       e.compartment AS compartment, e.entity_type AS entity_type,
       score AS score, collect(DISTINCT nb.name)[0..6] AS neighbors
ORDER BY score DESC
`,

  /**
   * Idiomatic Relate v1.6.0 Vector SEARCH for structural signaling-role twins.
   */
  STRUCTURAL_TWINS_VECTOR: `
MATCH (seed:Entity {name: $entityName})
WITH seed.role_vec AS qvec, seed.id AS seedId
MATCH (twin:Entity)
SEARCH twin IN (VECTOR INDEX entity_vec FOR qvec LIMIT 7) SCORE AS score
WHERE twin.id <> seedId AND twin.entity_type <> 'drug'
RETURN twin.id AS id, twin.name AS name, twin.role_label AS role_label,
       twin.compartment AS compartment, twin.entity_type AS entity_type,
       score AS score
ORDER BY score DESC
LIMIT 6
`,

  /**
   * Deterministic graph counts + topological edge digest for rollback parity proof.
   */
  GRAPH_COUNTS: `
MATCH (n:Entity)
WITH count(n) AS nodes
MATCH ()-[r]->()
RETURN nodes, count(r) AS rels
`,

  GRAPH_TOPOLOGY_EDGES: `
MATCH (a)-[r]->(b)
RETURN a.id AS src, type(r) AS relType, coalesce(r.sign, 0) AS sign, b.id AS tgt
ORDER BY src, relType, sign, tgt
`,
};
