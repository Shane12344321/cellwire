import type { CellNode } from '../types';

export function MoleculeIcon({ node }: { node?: CellNode }) {
  const name = node?.name ?? '';
  const thumb =
    node?.entity_type === 'phenotype'
      ? 3
      : node?.compartment === 'Membrane'
        ? 0
        : name === 'MYC'
          ? 2
          : name === 'STAT3'
            ? 1
            : [1, 2, 5, 6, 4][Array.from(name).reduce((v, c) => v + c.charCodeAt(0), 0) % 5];
  return <img src={`./atlas/${thumb}.webp`} alt="" />;
}
