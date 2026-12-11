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

export interface BenchmarkResults {
  generated_at: string;
  total_cases: number;
  arms: {
    relate_cypher25: { correct: number; total: number; accuracy: number; avg_ms: number };
    one_hop_table: { correct: number; total: number; accuracy: number; avg_ms: number };
    flat_tfidf_rag: { correct: number; total: number; accuracy: number; avg_ms: number };
  };
  by_category: Record<
    string,
    { total: number; relate_cypher25: number; one_hop_table: number; flat_tfidf_rag: number }
  >;
  cases: Array<{
    id: string;
    category: string;
    question: string;
    expected: string;
    relate_pass: boolean;
    one_hop_pass: boolean;
    rag_pass: boolean;
    relate_evidence: string;
  }>;
}
