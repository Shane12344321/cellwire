# CellWire — 90–110 Second Hackathon Demo Video Script

> **Goal:** Show a live human cell running Relate Cypher 25 (`v1.6.0`) directly in the browser (WASM) AND on disk (`data/cell.rl`), with 4 unforgettable visual beats and zero slides.
> **Setup before recording:**
> 1. Run `cd web && npm run preview -- --port 4173` and open `http://127.0.0.1:4173/` at `1280×800` (or `1440×900`, 100% zoom).
> 2. Have a terminal window ready in `cellwire/` for a quick 5-second shot of `data/cell.rl` + benchmark output (optional — you can also show the Benchmark Modal right in the browser).

---

### 0:00 – 0:15 | The Hook (Story 1: EGFR Drug Bypass)
- **Visual:** App opens on **Story 1: EGFR Drug Bypass** in **Plain English** mode. Point mouse briefly at the top green badge: `Relate WASM v1.6.0 · 2,075 nodes · 6,859 edges · ~570ms · parity ✓`.
- **Voiceover:**
  > "Why does a targeted cancer pill work for six months and then suddenly stop? This is **CellWire** — a living human cell running entirely on **Relate by Neo4j v1.6.0** right inside your browser via WebAssembly, backed by 6,859 peer-reviewed interactions from SIGNOR 4.0."
  > "When we block the cell's main **Growth Antenna (EGFR)** with erlotinib, Relate runs a pre-filtered Cypher 25 `SHORTEST` query and immediately lights up the tumor's escape route — a live yellow bypass from the **Backup Antenna (MET)** straight down to **Divide & Grow**."

### 0:15 – 0:25 | Plain English ↔ Molecular + PubMed Receipt
- **Visual:** Click the **Molecular** toggle in the header so labels snap to `EGFR`, `MET`, `STAT3`, `MYC`, `Proliferation`. Click the glowing yellow `MET → STAT3` edge to show the phosphorylation mechanism and clickable `PMID:30143645` receipt in the right panel. Switch back to **Plain English** (or stay in Molecular).
- **Voiceover:**
  > "Flip to **Molecular** mode for gene symbols, and click any glowing wire to see the exact phosphorylation mechanism and PubMed citation."

### 0:25 – 0:45 | The Paradoxical Rebound (Story 2: mTOR Rebound Trap)
- **Visual:** Click **2. mTOR Rebound Trap**. Watch the magenta feedback loop (`mTORC1 → RPS6KB1 −| MTOR → AKT → mTORC1`) pulse on the canvas with residue labels (`Thr412`, `Ser473`).
- **Voiceover:**
  > "Now watch something a flat drug-target table can never see. In Story 2, we block the **Growth Hub (mTORC1)** with everolimus. Relate runs a Cypher 25 `TRAIL` signed-cycle query — multiplying `+1` and `−1` edge signs around every loop — and catches a **paradoxical rebound**: blocking mTORC1 accidentally cuts a safety brake, causing the **Survival Relay (AKT)** to *surge* instead of shrink."

### 0:45 – 1:10 | Live `BEGIN / ROLLBACK` Mutation Surgery (Story 4: KRAS G12D)
- **Visual:** Click **4. KRAS G12D Surgery**. Point to the red `LOCKED ON` badge on `KRAS`. Toggle a drug chip (e.g. `alpelisib` or keep `trametinib + everolimus`) and click **Run BEGIN → 4-Query Audit → ROLLBACK**. Point to the green parity bar: `Rollback Parity 2075:6859:0 == 2075:6859:0`.
- **Voiceover:**
  > "In Story 4, we use Relate's multi-statement **`BEGIN / ROLLBACK` transactions** to perform live mutation surgery. Inside one transaction, we sever KRAS's natural brakes, lock it ON, test a 2-drug combination cut below KRAS, verify the cell's **Emergency Brake (`TP53 → Apoptosis`)** is still intact, and roll the database back bit-for-bit."

### 1:10 – 1:30 | Native Cypher 25 Inspector + 32-Case Benchmark
- **Visual:**
  1. Click the bottom **Live Cypher 25 Inspector** drawer, show the real `TRAIL` query, and click **Execute on Relate WASM** (returns live JSON rows in ~6 ms). Close drawer.
  2. Click **Benchmark (100% vs 34% RAG)** in the header to open the 32-case modal showing **100.0% (32/32, avg 10.53 ms)** vs **21.9% 1-Hop** vs **34.4% Flat RAG**.
- **Voiceover:**
  > "Every click runs real Cypher 25 — you can inspect or write your own live queries right in the drawer, including native `FULLTEXT` and `VECTOR` search. Across our 32-case clinical oncology benchmark against the committed 7.1 MB `data/cell.rl` store, Relate scores **32 out of 32 in 10.5 milliseconds**, versus 34% for flat RAG and 22% for 1-hop lookups — with 212 out of 212 independent BFS parity checks passing."

### 1:30 – 1:40 | Close
- **Visual:** Close modal back to the glowing living cell.
- **Voiceover:**
  > "One committed `cell.rl` file for CLI and read-only MCP agents, one parity-verified WASM build for the browser — **CellWire**: a living human cell, as a graph."
