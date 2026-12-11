# CellWire

**Inside a Living Human Cell, as a Graph** — an interactive, evidence-backed explorer of human cell signaling networks powered entirely by **Relate by Neo4j (`v1.6.0`)**.

> **Zero servers. Zero paid API keys. Real curated human biology.**  
> Every signed signaling cascade, drug-blockade escape route, negative-feedback loop, and multi-statement `BEGIN / ROLLBACK` mutation experiment executes live in **Relate Cypher 25** — both locally on the committed persistent store (`data/cell.rl`, 7.1 MB) and in your browser via **`@relate/relate-wasm@1.6.0`** (hydrating `2,075` nodes & `6,859` edges in ~468 ms with verified parity).

---

## Use case

Why does a targeted cancer drug (such as erlotinib, everolimus, or vemurafenib) sometimes lose effectiveness even while it continues blocking its primary target?

A human cell is a **signed, directed, multi-compartment signaling network** where:
1. **Parallel Escape Routes:** Blocking one receptor (`EGFR`) leaves parallel receptors (`MET`, `ERBB3`, `IGF1R`) able to route activating (`+1`) signals around the blockade to `Proliferation`.
2. **Negative-Feedback Rebound Loops:** Blocking a hub (`mTORC1`) can break a direct inhibitory feedback loop (`mTORC1 → RPS6KB1 −| MTOR → AKT → mTORC1`, net sign `−1`), releasing a regulatory brake instead of quieting downstream survival signaling.
3. **Somatic Mutation Surgery (`KRAS G12D`, `BRAF V600E`, `PTEN loss`):** Deleting regulatory GAP brakes inside an explicit database transaction lets you inspect surviving proliferation tracks and apoptosis (`TP53 → Apoptosis`) integrity under 1-drug vs. 2-drug cuts, then roll back with verified topological parity.

**CellWire** lets non-biologists explore these networks in **Plain English mode** (*"Growth Antenna"*, *"Backup Antenna"*, *"Emergency Brake"*) with a **Before (Healthy Cell) ↔ After (Drug Applied)** comparison toggle, and lets researchers and AI agents switch to **Molecular mode**, inspect **SIGNOR 4.0** citations & residue annotations, run live Cypher 25 queries in the browser, or connect via Relate's read-only MCP server.

---

## How it uses Relate

- **Mode:** Persistent single-file database (`data/cell.rl`, 7.1 MB) + parity-verified Browser WASM (`@relate/relate-wasm@1.6.0` in a dedicated Web Worker using `:memory:`) + read-only MCP (`relate serve --database ./data/cell.rl --mcp stdio --read-only` + [`CELL.md`](./CELL.md)).
- **Single Source of Truth:** All Cypher 25 queries live in one shared module ([`web/src/queries/cypher.mjs`](./web/src/queries/cypher.mjs)) imported identically by the browser Web Worker, the headless WASM suite, the 212-case signed BFS oracle, and the 36-case integration suite.
- **Why Relate Cypher 25 is essential:**
  1. **Parity-Encoded Quantified Path Patterns (`SHORTEST`):** Rather than running unsigned `SHORTEST` and post-filtering `WHERE net_sign = +1` (which causes false negatives whenever shorter inhibitory paths exist), CellWire encodes sign parity **directly inside the QPP** via a `UNION` of 0-inhibitory (`1..6` hops) and 2-inhibitory (`{0,2} → (−1) → {0,1} → (−1) → {0,1}`) branches, excluding blocked targets inside every hop.
  2. **Elementary Signed Cycle Detection (`TRAIL`):** `MATCH p = TRAIL (src) ((u)-[r:REGULATES WHERE r.direct = true AND r.score >= $minScore]->(v)){2,6} (src)` with `size(coll.distinct(nodes(p)[0..-1])) = length(p)` and `reduce(s = 1, rel IN relationships(p) | s * rel.sign) = -1` isolates direct negative-feedback loops.
  3. **Multi-Statement Explicit Transactions (`BEGIN` / `ROLLBACK`):** Live mutation surgery deletes GAP brakes, wires a synthetic mutation edge, applies drug cuts, runs a 3-query audit battery on the uncommitted graph, and rolls back with verified topological edge-set parity.
  4. **Native Cypher 25 `FULLTEXT` & `VECTOR` `SEARCH`:** Built-in `SEARCH e IN (FULLTEXT INDEX entity_fts ...)` for plain-English/molecular lookup and `SEARCH twin IN (VECTOR INDEX entity_vec ...)` over 8-dimensional structural role vectors.

### Graph Schema & Empirical Dataset Coverage (`data/cell.rl`)

```cypher
(:Entity {
  id, name, entity_type, compartment, compartments,
  role_label, summary, is_headline, x, y, role_vec
})
(:Drug { id, name, drug_class })

(:Entity)-[:REGULATES {
  sign,                 // +1 (activates) or -1 (inhibits)
  mechanism,            // phosphorylation, transcriptional regulation, binding, ...
  residues,             // curated modification sites (where annotated in SIGNOR)
  pmids,                // PubMed IDs (where annotated in SIGNOR)
  score, direct, timescale, summary_shortcut, ambiguous_sign, sentence
}]->(:Entity)

(:Drug)-[:TARGETS { sign, effect, mechanism, pmids, score }]->(:Entity)
(:Entity)-[:SUBUNIT_OF]->(:Entity)   // protein -> complex
(:Entity)-[:MEMBER_OF]->(:Entity)    // protein -> family
```

**Measured Store Composition (verified identical in `data/cell.rl` and Browser WASM):**
- **2,075** nodes (`1,503` biological entities + `572` drugs/chemicals)
- **6,859** relationships (`5,244 REGULATES`, `1,086 TARGETS`, `256 SUBUNIT_OF`, `273 MEMBER_OF`)
- **SIGNOR 4.0 Evidence Coverage (measured across the 5,244 regulatory edges):**
  - `5,222 / 5,244` (**99.6%**) carry at least one PubMed ID
  - `1,231 / 5,244` (**23.5%**) carry curated residue annotations (e.g., `Thr412`, `Ser473`)
  - `158 / 5,244` (**3.0%**) are explicitly flagged `ambiguous_sign = true` where literature reports conflicting signs

---

## Independent Verification & Correctness Proof

All **250** checks below execute against the exact shared queries in [`web/src/queries/cypher.mjs`](./web/src/queries/cypher.mjs) with zero API keys (and run automatically in CI via [`.github/workflows/pages.yml`](./.github/workflows/pages.yml)):

| Verification Suite | Result | What It Proves |
| :--- | :---: | :--- |
| **Independent Signed BFS Oracle** | **212 / 212** (`0` mismatches) | Cross-checks `CYPHER.BYPASS_PATHS_QPP` against an independent JavaScript signed-automaton BFS oracle (`198` reachable, `14` unreachable) |
| **Positive + Negative Integration Suite** | **36 / 36** (`28` pos, `8` neg; avg `22.95 ms`) | Isolated Relate Cypher timing across signed bypasses, `TRAIL` cycles, transactional surgery, complex/family resolution, and true negative controls |
| **Adversarial Signed-Path Regressions** | **2 / 2** (Native + WASM) | Verifies zero false negatives when 3 shorter inhibitory paths exist before a longer activating path, plus double-negative (`-1 × -1 = +1`) switches |
| **Transactional `BEGIN / ROLLBACK` Parity** | **SHA-256 Verified** | Proves topological edge-set SHA-256 mutates inside `begin()` (`c44bd7970a6bd196` → `fa5caf802b5456f7`) and restores identically after `rollback()` (`c44bd7970a6bd196`) |
| **Headless Browser WASM Suite** | **6 / 6 Passed** | Verifies `@relate/relate-wasm@1.6.0` hydration (`468 ms`), adversarial regression, parity QPP, `TRAIL` rebound, native `FULLTEXT`/`VECTOR` `SEARCH`, and SHA-256 rollback parity |

---

## Setup and run

### 1. Install dependencies & run the Browser WASM app locally (`vite dev` or `vite preview`)

```bash
cd web
npm install
npm run dev
# Opens http://localhost:5173/ (runs @relate/relate-wasm@1.6.0 in a Web Worker — works in dev, preview, and GitHub Pages)
```

### 2. Rebuild `data/cell.rl` and run all 250 native + WASM verification checks

```bash
cd web
npm run verify:native   # Builds data/cell.rl + 212 signed BFS oracle + 2 adversarial + 36 pos/neg checks + SHA-256 rollback
npm run test:wasm       # Runs headless @relate/relate-wasm@1.6.0 suite
npm run build           # Production TypeScript + Vite build
```

*(Optional: to re-download raw SIGNOR 4.0 + OmniPath TSVs and regenerate `web/public/data/cell_seed.json`, run `python3 pipeline/build_cell.py --seed-only`.)*

### 3. Connect an AI Agent via Relate Read-Only MCP

```bash
relate serve --database ./data/cell.rl --mcp stdio --read-only
```

Point your agent at [`CELL.md`](./CELL.md) for the graph schema and verified Cypher 25 query templates.

---

## Where the data lives

- **`data/cell.rl`** (7.1 MB, committed) — Persistent Relate `v1.6.0` database ready for CLI, Node, Python, and MCP.
- **`web/public/data/cell_seed.json`** — Deterministic hydration bundle loaded by `@relate/relate-wasm@1.6.0` in the browser.
- **`eval/results.json`** & **`web/public/data/benchmark_results.json`** — Reproducible output from `npm run verify:native`.

---

## Scope & Honest Limits

- **Qualitative Signed Topology, Not Quantitative Kinetics:** CellWire computes signed causal reachability (0- or 2-inhibitor paths up to 6 hops) and direct elementary feedback cycles (`2..6` hops) over curated SIGNOR 4.0 interactions. It does not simulate continuous protein concentrations, enzyme kinetics, or tissue-specific gene expression.
- **Educational & Research Explorer Only:** CellWire is an interactive bioinformatics and graph-database explorer — **not** clinical decision support or medical advice.
- **Curated Subgraph Scope:** The committed store contains the high-confidence human cancer-signaling core (`2,075` entities, `6,859` edges) stripped of viral/SARS-CoV-2 entries so both `data/cell.rl` (7.1 MB) and browser WASM hydration (`~468 ms`) stay fast and verifiable.

---

## Data Attribution & License

- **Biological Signaling Data:** [SIGNOR 4.0](https://signor.uniroma2.it/) (Signaling Network Open Resource, Perfetto et al. / Lo Surdo et al., University of Rome Tor Vergata), licensed under **CC BY 4.0**. Subcellular localization enrichment uses [OmniPath](https://omnipathdb.org/) `UniProt_location` annotations.
- **Code License:** [MIT License](./LICENSE).

---

## AI & Prior-Work Disclosure

- **Original Work:** CellWire was designed and built from scratch during the Relate by Neo4j Hackathon (no pre-existing codebase or prior project).
- **AI Assistance:** Built with AI coding assistance (Antigravity / Gemini) for ETL scripting, Cypher 25 query engineering, React/SVG UI implementation, and automated verification. All biological edges come from peer-reviewed SIGNOR 4.0 records and are verified programmatically against independent signed BFS and topological SHA-256 rollback oracles.
