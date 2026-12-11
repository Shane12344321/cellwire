# CellWire

**Inside a Living Human Cell, as a Graph** — an interactive human intracellular signaling simulator and clinical oncology resistance auditor built on **Relate by Neo4j (`v1.6.0`)**.

> **Zero servers. Zero paid API keys. Real peer-reviewed human biology.**  
> Every signal cascade, cancer drug bypass, paradoxical feedback rebound loop, and live `BEGIN / ROLLBACK` mutation surgery runs directly inside **Relate Cypher 25** — both locally on the committed persistent store (`data/cell.rl`, 7.1 MB) and in your browser via **`@relate/relate-wasm@1.6.0`** (hydrates 2,075 nodes & 6,859 edges in ~418 ms with verified parity).

---

## Use case

Modern targeted cancer drugs (like erlotinib, everolimus, or vemurafenib) block a single overactive protein inside a tumor cell — yet tumors routinely escape within months. Why?

Because a human cell is not a flat drug-target table; it is a **signed, directed, multi-compartment signaling network** where:
1. **Drug-Resistance Bypasses:** Blocking one receptor (`EGFR`) leaves parallel receptors (`MET`, `IGF1R`, `ERBB3`) free to route activating (`+1`) signals around the blockade to `Proliferation`.
2. **Paradoxical Feedback Rebound Loops:** Blocking a hub (`mTORC1`) can accidentally *cut a negative feedback brake* (`mTORC1 → RPS6KB1 −| MTOR → AKT → mTORC1`), causing survival signaling (`AKT`) to **surge** instead of shrink.
3. **Mutation Surgery (`KRAS G12D`, `BRAF V600E`, `PTEN loss`):** A single somatic mutation deletes regulatory brakes and forces multi-drug combination audits — while ensuring the cell's self-destruct safety circuit (`TP53 → Apoptosis`) remains intact.

**CellWire** lets anyone — from a curious student in **Plain English mode** (*"Growth Antenna"*, *"Backup Antenna"*, *"Emergency Brake"*) to a systems biologist or AI agent in **Molecular / MCP mode** — watch these circuits live inside a Kurzgesagt-inspired cross-section of a human cell, with every edge backed by a real **SIGNOR 4.0** phosphorylation residue and clickable **PubMed PMID** receipt.

---

## How it uses Relate

- **Mode:** Persistent single-file database (`data/cell.rl`, 7.1 MB) + parity-verified Browser WASM (`@relate/relate-wasm@1.6.0` in a dedicated Web Worker using `:memory:`) + read-only MCP (`relate serve --database ./data/cell.rl --mcp stdio --read-only` + [`CELL.md`](./CELL.md)).
- **Why this mode:**
  - **Local CLI / Node / Python / AI Agents** query `data/cell.rl` directly with sub-11 ms latency and zero daemon overhead.
  - **Browser visitors** get an instant, zero-install interactive cell simulator running the exact same Cypher 25 queries locally in WebAssembly (`@relate/relate-wasm@1.6.0` opens `:memory:` / `opfs://` rather than `.rl` files directly, so `pipeline/build_cell.py` emits one canonical `cell_seed.json` with a SHA-256 parity manifest that hydrates both `data/cell.rl` and WASM bit-for-bit).
- **Why Relate Cypher 25 is essential (not a wrapper or SQL table):**
  1. **Pre-filtered Quantified Path Patterns (`SHORTEST`)** — Cypher 25 places drug-blockade and sign filters *inside* the quantified pattern (`((u)-[r:REGULATES WHERE r.summary_shortcut = false]->(v WHERE NOT v.id IN $blocked)){1,6}`), avoiding the silent post-selection filtering trap and finding genuine multi-hop bypasses.
  2. **Elementary Signed Cycle Detection (`TRAIL`)** — `MATCH p = TRAIL (src)-[r:REGULATES*2..5]->(src)` combined with `reduce(s = 1, rel IN relationships(p) | s * rel.sign) = -1` detects paradoxical negative feedback loops in milliseconds without infinite loops.
  3. **Multi-Statement Explicit Transactions (`BEGIN` / `ROLLBACK`)** — Live mutation surgery (`KRAS G12D`, `BRAF V600E`, `PTEN loss`) deletes GAP brakes, injects synthetic constitutive edges, applies 1-drug vs. 2-drug cuts, executes 4 audit queries against the mutated graph, and rolls back bit-for-bit (`2075:6859:0 == 2075:6859:0`).
  4. **Native Cypher 25 `FULLTEXT` & `VECTOR` `SEARCH`** — Built-in `SEARCH e IN (FULLTEXT INDEX entity_fts ...)` for plain-English/molecular lookup and `SEARCH e IN (VECTOR INDEX entity_vec ...)` over 8-dimensional biological role vectors to discover structural signaling twins.

### Graph Schema (`data/cell.rl`)

```cypher
(:Entity {
  id, name, entity_type, compartment, compartments,
  role_label, summary, is_headline, x, y, role_vec
})

(:Drug {
  id, name, clinical_class, targets_summary
})

(:Entity)-[:REGULATES {
  sign,                 // +1 (activates) or -1 (inhibits)
  mechanism,            // phosphorylation, dephosphorylation, transcriptional regulation, ...
  residues,             // e.g. Thr412, Ser473, Tyr1068
  pmids,                // PubMed IDs from SIGNOR 4.0
  score,                // SIGNOR curated confidence score
  direct,               // true / false
  timescale,            // fast_ptm | transcriptional | phenotypic
  summary_shortcut,     // true for Phenotype/Stimulus summary edges (excluded from internal hops)
  ambiguous_sign,       // true when conflicting literature signs exist
  sentence              // peer-reviewed SIGNOR curation sentence
}]->(:Entity)

(:Drug)-[:TARGETS { sign, mechanism, pmids, score }]->(:Entity)
(:Entity)-[:SUBUNIT_OF]->(:Entity)   // protein -> complex (2-level expanded)
(:Entity)-[:MEMBER_OF]->(:Entity)    // protein -> family
```

**Graph Scale (verified identical in `data/cell.rl` and Browser WASM):**
- **2,075** nodes (`1,503` biological entities — proteins, complexes, protein families, small molecules, phenotypes, stimuli — + `572` drugs/chemicals)
- **6,859** relationships (`5,244 REGULATES`, `1,086 TARGETS`, `256 SUBUNIT_OF`, `273 MEMBER_OF`)

---

## Verified Benchmarks & Correctness Proof

All numbers below are reproducible from the committed store with zero API keys via `node pipeline/build_and_verify_native.mjs` (or `python3 eval/benchmark.py`):

### 1. 32-Case Clinical Oncology Resistance Benchmark (`eval/results.json`)

| Arm | Accuracy | Passed | Avg Latency | Why it succeeds / fails |
| :--- | :---: | :---: | :---: | :--- |
| **Relate Cypher 25 Signed Graph** | **100.0%** | **32 / 32** | **10.53 ms** | Pre-filtered QPP `SHORTEST`, `TRAIL` signed cycles, `BEGIN/ROLLBACK` surgery, complex/family expansion |
| **Flat TF-IDF / Vector RAG** | 34.4% | 11 / 32 | — | Lexical/embedding similarity confuses co-mention with signed causal reachability |
| **1-Hop Drug-Target Lookup** | 21.9% | 7 / 32 | — | Blind to 2–6 hop bypass routes and paradoxical negative feedback loops |

**Breakdown by Clinical Category:**

| Clinical Category | Relate Cypher 25 | 1-Hop Table | Flat TF-IDF RAG |
| :--- | :---: | :---: | :---: |
| Drug-Resistance Bypass | **10 / 10** | 0 / 10 | 1 / 10 |
| Paradoxical Feedback Rebound | **8 / 8** | 1 / 8 | 5 / 8 |
| Genotype & Mutation Surgery | **8 / 8** | 3 / 8 | 2 / 8 |
| Apoptosis & Complex Resolution | **6 / 6** | 3 / 6 | 3 / 6 |

### 2. Independent Verification Checks

- **212 / 212 Independent BFS Parity Checks (`0` mismatches):** Cross-checked Cypher 25 QPP `SHORTEST` reachability against an independent JavaScript BFS oracle across 212 source × drug-blockade × fate combinations.
- **Multi-Statement `BEGIN / ROLLBACK` Parity:** Verified exact pre-transaction vs. post-rollback graph checksum (`422fa93224a0 == 422fa93224a0`, `2075:6859:0 == 2075:6859:0`) after deleting GAP brakes, injecting mutant `KRAS G12D` edges, and executing 4 live audit queries.
- **Headless Browser WASM Suite (`web/scripts/test_wasm.mjs`):** All 5 end-to-end checks pass in `@relate/relate-wasm@1.6.0` (hydration `418 ms`, QPP bypass, `TRAIL` rebound, native `FULLTEXT`/`VECTOR` `SEARCH`, and `begin()/rollback()` parity).

---

## Setup and run

### 1. Run the interactive Browser WASM app locally

```bash
cd web
npm install
npm run dev
# Opens http://localhost:5173/ (runs @relate/relate-wasm@1.6.0 in a Web Worker — no backend required)
```

### 2. Rebuild `data/cell.rl`, run 212 BFS parity checks, and run the 32-case benchmark

```bash
# Optional: regenerate web/public/data/cell_seed.json from raw SIGNOR 4.0 TSVs
python3 pipeline/build_cell.py --seed-only

# Build native persistent data/cell.rl + run 212 BFS parity + ROLLBACK parity + 32-case benchmark
node pipeline/build_and_verify_native.mjs

# Run headless Relate WASM v1.6.0 verification suite
node web/scripts/test_wasm.mjs
```

### 3. Connect an AI Agent via Relate Read-Only MCP

```bash
relate serve --database ./data/cell.rl --mcp stdio --read-only
```

Point your agent (Claude Desktop, Cursor, Antigravity, etc.) at [`CELL.md`](./CELL.md) for the complete schema, Cypher 25 QPP/TRAIL templates, and 3-step clinical safety protocol.

---

## Where the data lives

- **`data/cell.rl`** (7.1 MB, committed) — Persistent Relate `v1.6.0` database ready for CLI, Node, Python, and MCP.
- **`web/public/data/cell_seed.json`** — Deterministic parity-verified seed hydrated into `@relate/relate-wasm@1.6.0` in the browser.
- **`eval/results.json`** & **`web/public/data/benchmark_results.json`** — Full 32-case benchmark output comparing Relate Cypher 25 against 1-hop and flat RAG baselines.

---

## Honest Limits

- **Qualitative Signed Topology, Not Quantitative ODE Kinetics:** CellWire computes signed causal reachability and elementary feedback loops on curated SIGNOR 4.0 interactions; it does not simulate continuous protein concentrations, Michaelis–Menten enzyme kinetics, or drug pharmacokinetics.
- **Research & Educational Tool Only:** CellWire is an educational and bioinformatics exploration tool, **not** clinical decision support or medical advice.
- **Curated Subgraph Scope:** The committed store focuses on the high-confidence human cancer-signaling core (`2,075` entities, `6,859` edges) stripped of viral/SARS-CoV-2 entries so both `data/cell.rl` (7.1 MB) and browser WASM hydration (`~418 ms`) stay fast and verifiable.

---

## Data Attribution & License

- **Biological Signaling Data:** [SIGNOR 4.0](https://signor.uniroma2.it/) (Signaling Network Open Resource, Perfetto et al. / Lo Surdo et al., University of Rome Tor Vergata), licensed under **CC BY 4.0**. Subcellular compartment enrichment uses [OmniPath](https://omnipathdb.org/) `UniProt_location` annotations.
- **Code License:** [MIT License](./LICENSE).

---

## AI & Prior-Work Disclosure

- **Original Work:** CellWire was designed and built from scratch during the Relate by Neo4j Hackathon (no pre-existing codebase or prior project).
- **AI Assistance:** Built with AI coding assistance (Antigravity / Gemini) for ETL pipeline scripting, Cypher 25 query engineering, React/SVG UI implementation, and automated parity/benchmark verification. All biological facts are sourced directly from peer-reviewed SIGNOR 4.0 curation records and verified programmatically against independent BFS and `BEGIN/ROLLBACK` checksum oracles.
