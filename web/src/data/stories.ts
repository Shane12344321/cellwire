export interface ClinicalStory {
  id: string;
  shortTitle: string;
  plainTitle: string;
  molecularTitle: string;
  subtitle: string;
  drugBadge: string;
  kind: 'bypass' | 'rebound' | 'combo' | 'surgery';
  sources: string[];
  target: string;
  blockedNames: string[];
  reboundAnchors: string[];
  drugNames: string[];
  mutation?: 'KRAS_G12D' | 'BRAF_V600E' | 'PTEN_LOSS';
  surgeryDrugs?: string[];
  focusNodes: string[];
  plainTakeaway: string;
  molecularTakeaway: string;
}

export const CLINICAL_STORIES: ClinicalStory[] = [
  {
    id: 'egfr-met-bypass',
    shortTitle: '1. EGFR Drug Bypass',
    plainTitle: 'Why a Cancer Pill Stops Working',
    molecularTitle: 'EGFR TKI Resistance via MET → GAB1 → PI3K/AKT/mTORC1',
    subtitle: 'Block the main Growth Antenna (EGFR) — watch the tumor reroute through the Backup Antenna (MET).',
    drugBadge: 'Erlotinib / Gefitinib',
    kind: 'bypass',
    sources: ['MET', 'ERBB3', 'IGF1R'],
    target: 'Proliferation',
    blockedNames: ['EGFR'],
    reboundAnchors: [],
    drugNames: ['erlotinib', 'gefitinib'],
    focusNodes: [
      'EGF', 'HGF', 'EGFR', 'ERBB2', 'ERBB3', 'MET', 'IGF1R', 'GRB2', 'SOS1', 'GAB1',
      'KRAS', 'BRAF', 'RAF1', 'MAP2K1', 'MAPK1', 'PI3K', 'PIK3CA', 'PIP3', 'PTEN',
      'PDPK1', 'AKT1', 'AKT', 'TSC2', 'RHEB', 'MTOR', 'mTORC1', 'MYC', 'CCND1',
      'TP53', 'BAX', 'BCL2', 'CASP3', 'Proliferation', 'Apoptosis',
    ],
    plainTakeaway:
      'Blocking the primary Growth Antenna (EGFR) shuts down the left-side MAPK highway—but Relate immediately traces a live detour through the Backup Antenna (MET → Docking Adapter → Survival Splitter → Master Growth Hub → Divide & Grow).',
    molecularTakeaway:
      'Pre-filtered Cypher 25 QPP SHORTEST (filtering summary_shortcut=false inside the pattern) uncovers MET → GAB1 [Tyr285/589/627/659] → PI3K → PIP3 → AKT1 → mTORC1 → Proliferation with PubMed receipts.',
  },
  {
    id: 'mtor-rebound',
    shortTitle: '2. mTOR Rebound Trap',
    plainTitle: 'Why Blocking Growth Can Backfire',
    molecularTitle: 'mTORC1 Inhibition Releases S6K1 -| IRS1 Negative Feedback → AKT Surge',
    subtitle: 'Block the Master Growth Hub (mTORC1) — watch a hidden safety brake snap open and hyper-activate survival.',
    drugBadge: 'Everolimus / Sirolimus',
    kind: 'rebound',
    sources: ['IGF1R', 'IRS1'],
    target: 'Proliferation',
    blockedNames: ['mTORC1'],
    reboundAnchors: ['mTORC1', 'MTOR'],
    drugNames: ['sirolimus', 'everolimus'],
    focusNodes: [
      'INS', 'IGF1', 'IGF1R', 'IRS1', 'PI3K', 'PIK3CA', 'PIP3', 'PTEN', 'PDPK1',
      'AKT1', 'AKT', 'TSC1', 'TSC2', 'TSC', 'RHEB', 'MTOR', 'mTORC1', 'mTORC2',
      'RPS6KB1', 'EIF4EBP1', 'ULK1', 'TP53', 'BAX', 'BCL2', 'Proliferation', 'Autophagy', 'Apoptosis',
    ],
    plainTakeaway:
      'Normally, the Growth Hub (mTORC1) keeps a safety brake pressed on the Insulin Docking Link (IRS1). Blocking mTORC1 releases that brake while leaving the Secondary Hub (mTORC2) intact—causing the Survival Relay (AKT) to surge!',
    molecularTakeaway:
      'Relate TRAIL signed-cycle detection proves the 5-hop direct negative feedback loop mTORC1 →[Thr412] RPS6KB1 -|[Ser270/307/527/636/639/1101] IRS1 → PI3K → AKT → mTORC1 (net=-1), corroborated by SIGNOR\'s curated sirolimus → up-regulates AKT1 ground truth.',
  },
  {
    id: 'braf-crc-trap',
    shortTitle: '3. BRAF Colon Trap',
    plainTitle: 'Why BRAF Pills Fail in Colon Cancer',
    molecularTitle: 'Vemurafenib Releases ERK -| EGFR/RAF1 Feedback (Requires + Cetuximab)',
    subtitle: 'Blocking BRAF releases ERK\'s inhibitory brake on EGFR & CRAF—re-igniting growth unless you add Cetuximab.',
    drugBadge: 'Vemurafenib ± Cetuximab',
    kind: 'combo',
    sources: ['EGFR', 'RAF1', 'MET'],
    target: 'Proliferation',
    blockedNames: ['BRAF'],
    reboundAnchors: ['BRAF', 'RAF1'],
    drugNames: ['vemurafenib', 'cetuximab'],
    focusNodes: [
      'EGF', 'EGFR', 'MET', 'GRB2', 'SOS1', 'GAB1', 'KRAS', 'BRAF', 'RAF1',
      'MAP2K1', 'MAP2K2', 'MAPK1', 'MAPK3', 'ERK1/2', 'PI3K', 'AKT1', 'mTORC1',
      'MYC', 'CCND1', 'TP53', 'BAX', 'BCL2', 'Proliferation', 'Apoptosis',
    ],
    plainTakeaway:
      'Growth Messenger (ERK) normally holds a damper on the Growth Antenna (EGFR) and Backup Relay (CRAF). Blocking only BRAF lifts that damper, firing signals right back through EGFR → CRAF. Adding Cetuximab (blocking EGFR) closes the trap.',
    molecularTakeaway:
      'TRAIL catches the 3-hop negative feedback loops BRAF → MAP2K1 → MAPK1/3 -|[Thr753] BRAF & -|[Ser289] RAF1 / -|[Thr693] EGFR, explaining clinical vemurafenib + cetuximab synergy in BRAF-mutant CRC.',
  },
  {
    id: 'kras-surgery',
    shortTitle: '4. KRAS G12D Surgery',
    plainTitle: 'Mutate the Cell & Test a 2-Drug Cut',
    molecularTitle: 'Transactional BEGIN/ROLLBACK Surgery: KRAS G12D + Downstream Combination',
    subtitle: 'Inside a real Relate transaction, lock KRAS ON, sever GAP brakes, test drug combos, and roll back cleanly.',
    drugBadge: 'BEGIN / ROLLBACK Tx',
    kind: 'surgery',
    sources: ['KRAS', 'EGFR'],
    target: 'Proliferation',
    blockedNames: [],
    reboundAnchors: ['mTORC1'],
    drugNames: ['trametinib', 'everolimus'],
    mutation: 'KRAS_G12D',
    surgeryDrugs: ['trametinib', 'everolimus'],
    focusNodes: [
      'EGF', 'EGFR', 'MET', 'NF1', 'DAB2IP', 'SOS1', 'KRAS', 'BRAF', 'RAF1',
      'MAP2K1', 'MAP2K2', 'MAPK1', 'MAPK3', 'PI3K', 'PIK3CA', 'PIP3', 'AKT1',
      'MTOR', 'mTORC1', 'RPS6KB1', 'IRS1', 'MYC', 'TP53', 'MDM2', 'BAX', 'BCL2',
      'CASP3', 'Proliferation', 'Apoptosis',
    ],
    plainTakeaway:
      'When the Accelerator Pedal (KRAS) is mutated and stuck floored, blocking the Growth Antenna (EGFR) upstairs does nothing! Inside a live Relate transaction, we sever KRAS\'s brakes, test 1-drug vs. 2-drug cuts below KRAS, verify Self-Destruct stays intact, and roll back bit-for-bit.',
    molecularTakeaway:
      'Executes multi-statement db.begin() surgery (DELETE NF1/DAB2IP brakes, CREATE KRAS G12D constitutive lock, sever MEK/mTORC1 catalytic edges), runs a 3-part clinical audit battery on the uncommitted graph, then calls db.rollback() with verified checksum parity.',
  },
];
