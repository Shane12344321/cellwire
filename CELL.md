# CELL.md — Agent Guide to `data/cell.rl` (CellWire · SIGNOR 4.0)

Attach this 1-page guide when connecting Claude, Cursor, Codex, or any MCP client to `data/cell.rl`:

```bash
relate serve --database /absolute/path/to/cellwire/data/cell.rl --mcp stdio --read-only
```

## 1. Graph Schema

- **Unified node label:** `:Entity` (also carries one specific label: `:Protein`, `:Complex`, `:Family`, `:SmallMolecule`, `:Drug`, or `:Phenotype`).
- **Key node properties:** `id` (UniProt / SIGNOR / ChEBI ID), `name` (HGNC symbol or SIGNOR title-case name, e.g. `'EGFR'`, `'mTORC1'`, `'Proliferation'`, `'Apoptosis'`), `role_label` (plain-English role), `compartment` (`Extracellular | Membrane | Cytoplasm | Mitochondrion | Nucleus | Phenotype`), `compartments` (all UniProt locations), `summary`, `role_vec` (8-dim structural signaling role vector).
- **Relationships:**
  - `(:Entity)-[:REGULATES {sign, effect, mechanism, timescale, residues, direct, summary_shortcut, ambiguous_sign, score, pmids, assay_tax_id, sentence}]->(:Entity)`
    - `sign`: `+1` (up-regulates) or `-1` (down-regulates).
    - `timescale`: `'fast_ptm'` (phosphorylation/ubiquitination/binding) vs `'slow_expression'` (transcription/degradation).
    - `summary_shortcut`: `true` on indirect (`direct=false`) 1-hop shortcuts from upstream RTKs/kinases straight to a `:Phenotype`. **Always filter `r.summary_shortcut = false` for mechanistic cascades.**
  - `(:Entity)-[:SUBUNIT_OF]->(:Complex)` — e.g. `MTOR -> mTORC1`, `MTOR -> mTORC2`, `PIK3CA -> PI3K`.
  - `(:Entity)-[:MEMBER_OF]->(:Family)` — e.g. `AKT1/2/3 -> AKT`, `MAPK1/3 -> ERK1/2`.
  - `(:Drug)-[:TARGETS {sign, effect, mechanism, score, pmids, sentence}]->(:Entity)`.
- **Indexes:** Range on `(:Entity {id})`, `(:Entity {name})`; Fulltext `entity_fts` on `[name, role_label, summary]`; Vector `entity_vec` (8-dim cosine) on `role_vec`.

## 2. Critical Pitfalls (Read Before Querying!)

1. **Always place filters INSIDE the Quantified Path Pattern (`SHORTEST`):**
   - **Wrong:** `MATCH p = ANY SHORTEST (a)-[:REGULATES*1..5]->(b) WHERE none(n IN nodes(p) WHERE n.id IN $blocked)` *(post-filters after selecting shortest path → returns 0 rows if shortest path hits `$blocked`!)*.
   - **Right:** `MATCH p = SHORTEST 3 (a)((u)-[r:REGULATES WHERE r.summary_shortcut = false AND r.score >= 0.5]->(v:Entity WHERE NOT v.id IN $blocked)){1,6}(b)`.
2. **Resolve complexes & families when blocking a target:** Blocking `MTOR` via rapalogs (`everolimus`/`sirolimus`) acutely inhibits `mTORC1` while sparing `mTORC2`. Walk `[:SUBUNIT_OF|MEMBER_OF]` to collect parent complexes.
3. **Phenotype names are Title Case:** `'Proliferation'`, `'Apoptosis'`, `'Autophagy'`, `'Cell cycle progression'`.
4. **Elementary signed feedback loops:** Relate uses `TRAIL` (not `SIMPLE`). Deduplicate internal nodes with `size(coll.distinct(nodes(p)[0..-1])) = length(p)` and compute net loop sign via `reduce(s = 1, r IN relationships(p) | s * r.sign) = -1`.
5. **Read-only MCP cannot run `CREATE`/`DELETE`:** Simulate single/dual target blocking via `$blocked` QPP parameters; structural genotype surgery (`begin()/rollback()`) runs in the Browser WASM app or local Python script.

## 3. Canonical Cypher 25 Recipes

### A. Find Drug-Resistance Bypass Tracks (e.g., EGFR Blocked → MET Bypass)
```cypher
MATCH (blk:Entity {name: 'EGFR'})
WITH collect(blk.id) AS blocked
MATCH p = SHORTEST 3 (src:Entity {name: 'MET'})
  ((u)-[r:REGULATES WHERE r.summary_shortcut = false AND r.score >= 0.5]->(v:Entity WHERE NOT v.id IN blocked)){1,6}
  (ph:Phenotype {name: 'Proliferation'})
WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign
WHERE net_sign = 1
RETURN [n IN nodes(p) | n.name] AS cascade,
       [rel IN relationships(p) | {mech: rel.mechanism, res: rel.residues, pmid: rel.pmids[0]}] AS receipts;
```

### B. Detect Paradoxical Negative-Feedback Rebound Loops (`net_sign = -1`)
```cypher
MATCH p = TRAIL (src:Entity {name: 'mTORC1'})
  ((u)-[r:REGULATES WHERE r.direct = true AND r.score >= 0.7]->(v:Entity)){2,5}
  (src)
WHERE size(coll.distinct(nodes(p)[0..-1])) = length(p)
WITH p, reduce(s = 1, rel IN relationships(p) | s * rel.sign) AS net_sign
WHERE net_sign = -1
RETURN [n IN nodes(p) | n.name] AS rebound_loop,
       [rel IN relationships(p) | rel.residues] AS residues, length(p) AS hops
ORDER BY hops ASC LIMIT 5;
```

### C. Hybrid Fulltext Search + Signed Neighborhood Walk
```cypher
MATCH (e:Entity)
SEARCH e IN (FULLTEXT INDEX entity_fts FOR 'AKT rebound everolimus' LIMIT 5) SCORE AS score
OPTIONAL MATCH (e)-[r:REGULATES]->(nb:Entity) WHERE r.score >= 0.6
RETURN e.name, e.role_label, e.compartment, score, collect(DISTINCT nb.name)[0..5] AS downstream
ORDER BY score DESC;
```

### D. Find Structural Role Twins via Vector Index
```cypher
MATCH (seed:Entity {name: 'EGFR'})
WITH seed.role_vec AS qvec, seed.id AS sid
MATCH (twin:Entity)
SEARCH twin IN (VECTOR INDEX entity_vec FOR qvec LIMIT 6) SCORE AS score
WHERE twin.id <> sid AND twin.entity_type <> 'drug'
RETURN twin.name, twin.role_label, twin.compartment, score ORDER BY score DESC;
```
