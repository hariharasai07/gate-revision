import {
  CONFIDENCE_LABELS,
  IMPORTANCE_LABELS,
  STRENGTH_LABELS,
} from '../lib/constants.js';

export function StrengthBadge({ strength, needsRefresh = false }) {
  const baseLabel = STRENGTH_LABELS[strength] || 'Core / Unassessed';
  const label = needsRefresh ? `${baseLabel} / Needs Refresh` : baseLabel;
  return <span className={`badge badge-strength-${strength || 'unassessed'}`}>{label}</span>;
}

export function ConfidenceBadge({ confidence }) {
  const label = CONFIDENCE_LABELS[confidence] || 'Unverified';
  return <span className={`badge badge-conf-${confidence || 'unverified'}`}>{label}</span>;
}

export function ImportanceBadge({ importance }) {
  const label = IMPORTANCE_LABELS[importance] || 'Normal';
  return <span className={`badge badge-imp-${importance || 'normal'}`}>{label}</span>;
}

export default function StatusBadge({ type = 'strength', value, needsRefresh = false }) {
  if (type === 'confidence') return <ConfidenceBadge confidence={value} />;
  if (type === 'importance') return <ImportanceBadge importance={value} />;
  return <StrengthBadge strength={value} needsRefresh={needsRefresh} />;
}
