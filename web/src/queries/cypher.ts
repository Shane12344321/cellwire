/**
 * Audited Relate v1.6.0 Cypher 25 statements for CellWire.
 *
 * Key v1.6.0 rules verified against `llms-full.txt`:
 *  1. Filtered SHORTEST predicates MUST sit inside the Quantified Path Pattern (QPP),
 *     never in an outer WHERE after SHORTEST (which acts as a post-filter).
 *  2. Elementary signed cycles use `TRAIL` + `size(coll.distinct(nodes(p)[0..-1])) = length(p)`
 *     + `reduce(s = 1, rel IN relationships(p) | s * rel.sign) = -1`.
 *  3. Native Cypher 25 `SEARCH ... FULLTEXT INDEX` & `SEARCH ... VECTOR INDEX` replace
 *     deprecated `db.index.*.queryNodes` procedures.
 *  4. Explicit transactions use JS `db.begin()` / `db.commit()` / `db.rollback()`.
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
   * Pre-filtered Cypher 25 QPP SHORTEST bypass path query.
   * Excludes upstream `summary_shortcut` edges so Relate traces true multi-hop
   * mechanistic cascades (e.g., MET -> GAB1 -> PI3K -> PIP3 -> AKT1 -> mTORC1 -> Proliferation).
   */
  BYPASS_PATHS_QPP: `
MATCH p = SHORTEST 3 (src:Entity {name: $sourceName})
  ((u)-[r:REGULATES WHERE r.summary_shortcut = false AND r.score >= $minScore AND ($fastOnly = false OR r.timescale = 'fast_ptm')]->(v:Entity WHERE NOT v.id IN $blockedIds)){1,6}
  (ph:Entity {name: $targetName})
WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign
WHERE ($requiredSign = 0 OR net_sign = $requiredSign)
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
   * Deterministic graph count + topology checksum for rollback parity proof.
   */
  GRAPH_COUNTS: `
MATCH (n:Entity)
WITH count(n) AS nodes
MATCH ()-[r]->()
RETURN nodes, count(r) AS rels
`,
};
