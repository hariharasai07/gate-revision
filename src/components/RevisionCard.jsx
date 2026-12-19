import { Link } from 'react-router-dom';
import { ImportanceBadge, StrengthBadge } from './StatusBadge.jsx';

export function formatRevisionStageLabel(task) {
  if (task.revision_type === 'core') {
    return `Revision ${task.core_stage}`;
  }
  if (task.revision_type === 'reinforcement') {
    return task.target_core_stage
      ? `Reinforcement (R${task.target_core_stage})`
      : 'Reinforcement Revision';
  }
  return 'Quick Revision';
}

export default function RevisionCard({ item }) {
  const { task, topic, subject } = item;
  const stageLabel = formatRevisionStageLabel(task);

  return (
    <article className="plan-card">
      <div className="plan-card-body">
        <div className="plan-card-title-row">
          <Link to={`/topics/${topic.id}`} className="plan-card-title">
            {topic.name}
          </Link>
        </div>
        <p className="plan-card-meta">
          <span>{subject?.name || 'Subject'}</span>
          <span aria-hidden="true">•</span>
          <span>{stageLabel}</span>
        </p>
        <div className="plan-card-badges">
          <ImportanceBadge importance={topic.importance} />
          {topic.current_strength !== 'unassessed' && (
            <StrengthBadge
              strength={topic.current_strength}
              needsRefresh={topic.needs_refresh}
            />
          )}
        </div>
      </div>

      <div className="plan-card-action">
        <Link to={`/revision/${task.id}`} className="btn btn-primary btn-card">
          REVISE
        </Link>
      </div>
    </article>
  );
}
