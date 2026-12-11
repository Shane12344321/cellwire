export interface ClinicalStory {
  id: string;
  shortTitle: string;
  plainTitle: string;
  molecularTitle: string;
  subtitle: string;
  drugBadge: string;
  kind: 'bypass' | 'rebound' | 'combo' | 'surgery';
  /** Healthy-cell baseline source(s) shown in Before mode before drug blockade */
  baselineSources: string[];
  /** Post-drug source(s) queried in After mode */
  sources: string[];
  target: string;
  blockedNames: string[];
  reboundAnchors: string[];
  drugNames: string[];
  mutation?: 'KRAS_G12D' | 'BRAF_V600E' | 'PTEN_LOSS';
  surgeryDrugs?: string[];
  focusNodes: string[];
}

export const CLINICAL_STORIES: ClinicalStory[] = [
  {
    id: 'egfr-met-bypass',
    shortTitle: '1. EGFR Drug Bypass',
    plainTitle: 'Why a Targeted Drug Stops Working',
    molecularTitle: 'EGFR Blockade: Parallel Receptor Escape Routes',
    subtitle: 'Block EGFR — inspect live activating bypasses from parallel receptors (MET, ERBB3, IGF1R).',
    drugBadge: 'Erlotinib / Gefitinib',
    kind: 'bypass',
    baselineSources: ['EGFR'],
    sources: ['MET', 'ERBB3', 'IGF1R'],
    target: 'Proliferation',
    blockedNames: ['EGFR'],
    reboundAnchors: [],
    drugNames: ['erlotinib', 'gefitinib'],
    focusNodes: [
      'EGF', 'HGF', 'EGFR', 'ERBB2', 'ERBB3', 'MET', 'IGF1R', 'GRB2', 'SOS1', 'GAB1',
      'KRAS', 'BRAF', 'RAF1', 'MAP2K1', 'MAPK1', 'PI3K', 'PIK3CA', 'PIP3', 'PTEN',
      'PDPK1', 'AKT1', 'AKT', 'TSC2', 'RHEB', 'MTOR', 'mTORC1', 'STAT3', 'MYC', 'CCND1',
      'TP53', 'BAX', 'BCL2', 'CASP3', 'Proliferation', 'Apoptosis',
    ],
  },
  {
    id: 'mtor-rebound',
    shortTitle: '2. mTOR Rebound Trap',
    plainTitle: 'Why Blocking Growth Can Backfire',
    molecularTitle: 'mTORC1 Blockade & Negative-Feedback Rebound Loops',
    subtitle: 'Block mTORC1 — Relate TRAIL detects direct signed negative-feedback loops (net = −1).',
    drugBadge: 'Everolimus / Sirolimus',
    kind: 'rebound',
    baselineSources: ['IGF1R', 'mTORC1'],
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
  },
  {
    id: 'braf-crc-trap',
    shortTitle: '3. BRAF Feedback Trap',
    plainTitle: 'Why BRAF Blockade Re-ignites Growth',
    molecularTitle: 'BRAF Blockade: ERK Negative-Feedback Loops & Parallel Escape',
    subtitle: 'Block BRAF — inspect ERK feedback loops and remaining EGFR / RAF1 activating tracks.',
    drugBadge: 'Vemurafenib ± Cetuximab',
    kind: 'combo',
    baselineSources: ['EGFR', 'BRAF'],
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
  },
  {
    id: 'kras-surgery',
    shortTitle: '4. Mutation Surgery (Tx)',
    plainTitle: 'Mutate the Cell Inside a Live Transaction',
    molecularTitle: 'Transactional BEGIN / 3-Query Audit / ROLLBACK Surgery',
    subtitle: 'Mutate KRAS, BRAF, or PTEN inside db.begin(), test drug cuts, and verify topological rollback.',
    drugBadge: 'BEGIN / ROLLBACK Tx',
    kind: 'surgery',
    baselineSources: ['KRAS'],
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
  },
];
