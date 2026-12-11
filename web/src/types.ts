export type Compartment =
  | 'Extracellular'
  | 'Membrane'
  | 'Cytoplasm'
  | 'Mitochondrion'
  | 'Nucleus'
  | 'Phenotype';

export interface CellNode {
  id: string;
  name: string;
  role_label: string;
  entity_type: 'protein' | 'complex' | 'proteinfamily' | 'smallmolecule' | 'phenotype' | 'drug' | string;
  drug_class?: string;
  compartment: Compartment;
  compartments: string[];
  x: number;
  y: number;
  in_deg: number;
  out_deg: number;
  is_headline: boolean;
  pathways: string[];
  summary: string;
  role_vec: number[];
}

export interface RegulatesEdge {
  src: string;
  tgt: string;
  sign: 1 | -1;
  effect: string;
  mechanism: string;
  timescale: 'fast_ptm' | 'slow_expression' | 'other';
  residues: string[];
  direct: boolean;
  summary_shortcut: boolean;
  ambiguous_sign: boolean;
  score: number;
  pmids: string[];
  assay_tax_id: string;
  sentence: string;
}

export interface TargetEdge {
  src: string;
  tgt: string;
  sign: 1 | -1;
  effect: string;
  mechanism: string;
  score: number;
  pmids: string[];
  sentence: string;
}

export interface CellSeed {
  manifest: {
    project: string;
    relate_version: string;
    source: string;
    built_at: string;
    counts: {
      nodes: number;
      drugs: number;
      regulates: number;
      targets: number;
      subunit_of: number;
      member_of: number;
      total_relationships: number;
    };
    parity_sha256: string;
    cell_rl_bytes: number;
  };
  nodes: CellNode[];
  regulates: RegulatesEdge[];
  targets: TargetEdge[];
  subunits: { src: string; tgt: string }[];
  members: { src: string; tgt: string }[];
}

export interface PathReceipt {
  from: string;
  to: string;
  sign: number;
  mechanism: string;
  residues: string[];
  pmids: string[];
  score: number;
  timescale: string;
  sentence: string;
}

export interface SignedPathResult {
  nodeIds: string[];
  nodeNames: string[];
  netSign: number;
  hops: number;
  receipts: PathReceipt[];
}

export interface ReboundCycleResult {
  nodeIds: string[];
  nodeNames: string[];
  netSign: number;
  hops: number;
  receipts: PathReceipt[];
}

export interface SurgeryReport {
  mutation: string;
  drugs: string[];
  removedBrakes: number;
  severedDrugEdges: number;
  proliferationPaths: SignedPathResult[];
  reboundLoops: ReboundCycleResult[];
  apoptosisPaths: SignedPathResult[];
  preChecksum: { nodes: number; rels: number; digest: string };
  postRollbackChecksum: { nodes: number; rels: number; digest: string };
  parityVerified: boolean;
  elapsedMs: number;
}

export interface CypherLogEntry {
  id: string;
  label: string;
  cypher: string;
  params: Record<string, unknown>;
  elapsedMs: number;
  rowCount: number;
  error?: string | null;
}

export interface HybridHit {
  id: string;
  name: string;
  role_label: string;
  compartment: string;
  entity_type: string;
  score: number;
  neighbors: string[];
}

export interface VerificationResults {
  generated_at: string;
  relate_version: string;
  store_bytes: number;
  data_quality: {
    nodes: number;
    drugs: number;
    regulates: number;
    regulates_with_pmids: number;
    regulates_with_residues: number;
    regulates_ambiguous_sign: number;
    targets: number;
    subunits: number;
    members: number;
    total_relationships: number;
  };
  oracle_checks: {
    signed_bfs_total: number;
    signed_bfs_passed: number;
    signed_bfs_reachable: number;
    signed_bfs_unreachable: number;
    adversarial_regressions_passed: number;
    adversarial_regressions_total: number;
    rollback_topology_sha256_pre: string;
    rollback_topology_sha256_mutated: string;
    rollback_topology_sha256_post: string;
    rollback_parity_verified: boolean;
  };
  integration_suite: {
    total: number;
    passed: number;
    positive_passed: number;
    positive_total: number;
    negative_passed: number;
    negative_total: number;
    avg_relate_ms: number;
  };
  by_category: Record<
    string,
    { total: number; passed: number; positive_total: number; negative_total: number }
  >;
  cases: Array<{
    id: string;
    category: string;
    expected_outcome: 'positive' | 'negative';
    question: string;
    passed: boolean;
    elapsed_ms: number;
    evidence: string;
  }>;
}

export type BenchmarkResults = VerificationResults;
