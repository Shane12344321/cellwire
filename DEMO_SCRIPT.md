# CellWire — 95–110 Second Hackathon Demo Video Script

> **Goal:** Show an evidence-backed human cell signaling explorer running Relate Cypher 25 (`v1.6.0`) live in the browser (WASM) AND on disk (`data/cell.rl`), including the Before/After drug toggle, parity-encoded QPP bypasses, `TRAIL` negative-feedback loops, `BEGIN/ROLLBACK` mutation surgery, and 250-check verification suite.
> **Setup before recording:**
> Run `cd /Users/shanesarosh/Desktop/relate/cellwire/web && npm run dev` (or `npm run preview -- --port 4173`) and open at `1280×800` or `1440×900`.

---

### 0:00 – 0:20 | The Hook + Before/After Drug Toggle (Story 1: EGFR Bypass)
- **Visual:** Start on **Story 1: EGFR Drug Bypass** and click **`Before: Healthy Cell`** first, then click **`After: Apply Erlotinib`** so judges literally watch `EGFR` get stamped `BLOCKED` and the glowing yellow bypass track (`MET → STAT3 → MYC → Proliferation`) snap on! Point briefly to the green WASM badge (`Relate WASM v1.6.0 · 2,075 nodes · 6,859 edges · parity ✓`).
- **Voiceover:**
  > "Why does a targeted cancer drug stop working even while it's still blocking its target? This is **CellWire** — an evidence-backed explorer of human cell signaling networks running **Relate by Neo4j v1.6.0** directly in your browser via WebAssembly over 6,859 curated SIGNOR 4.0 interactions."
  > "In the healthy cell, signals flow down from the **Growth Antenna (EGFR)**. The moment we apply **erlotinib**, Relate runs a parity-encoded Cypher 25 `SHORTEST` query and lights up parallel escape routes — starting with `MET → STAT3 → MYC → Proliferation`, plus the canonical `MET → GAB1 → PI3K → MTOR` route — click any card to focus it on the cell and inspect its PubMed citation."

### 0:20 – 0:40 | Molecular Mode + Paradoxical Rebound (Story 2: mTOR Rebound Trap)
- **Visual:** Toggle **Molecular** mode, then click **2. mTOR Rebound Trap**. Point to the pulsing magenta loop (`mTORC1 → RPS6KB1 −| MTOR → AKT → mTORC1`) with residue tags (`Thr412`, `Ser473`).
- **Voiceover:**
  > "In **Story 2**, we block `mTORC1`. A flat drug-target lookup only sees one hop. Relate runs a Cypher 25 `TRAIL` signed-cycle query — multiplying `+1` and `−1` edge signs around every elementary loop — and isolates direct negative-feedback traps where blocking growth breaks an inhibitory brake, corroborated by SIGNOR's curated sirolimus wet-lab record."

### 0:40 – 1:05 | Live `BEGIN / ROLLBACK` Mutation Surgery (Story 4)
- **Visual:** Click **4. Mutation Surgery (Tx)**. Click **`BRAF V600E`** or **`KRAS G12D`**, watch the live narrative update immediately to match the selected mutation, and point to the green **Topology Parity** hash (`pre == post`).
- **Voiceover:**
  > "In **Story 4**, we use Relate's explicit **`BEGIN / ROLLBACK` transactions** for live mutation surgery. Inside `db.begin()`, we delete GAP brakes, wire a constitutive mutation, sever drug-targeted edges, run a 3-query audit battery — including verifying the cell's `TP53 → Apoptosis` safety switch — and call `db.rollback()`, proving topological edge-set parity before and after."

### 1:05 – 1:35 | Live Cypher 25 Drawer + 250-Check Verification Suite
- **Visual:**
  1. Open the bottom **Live Cypher 25 Inspector**, click **Run Custom Cypher 25**, and hit **Execute on Relate WASM**. Close drawer.
  2. Click **Verification (250/250 ✓)** in the header to show: **212/212** Independent Signed BFS Oracle parity (`0` mismatches), **36/36** Positive + Negative controls (avg `22.95 ms`), **2/2** adversarial signed-path regressions, SHA-256 rollback parity, and honest SIGNOR 4.0 data coverage.
- **Voiceover:**
  > "Every query in the app, the WASM test suite, and the native `data/cell.rl` store comes from one shared Cypher 25 module — verified by **212 signed BFS oracle checks**, **36 positive and negative controls**, adversarial signed-path regressions, and topological SHA-256 rollback parity. Zero servers, zero API keys — **CellWire**."
