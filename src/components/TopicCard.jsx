import { Link } from 'react-router-dom';
import { formatCompactDate } from '../lib/dates.js';
import { ConfidenceBadge, ImportanceBadge, StrengthBadge } from './StatusBadge.jsx';

export default function TopicCard({ topic, nextRevision, nextTest, today }) {
  let nextActionText = 'No pending action';

  if (nextRevision) {
    if (nextRevision.scheduled_date <= today) {
      nextActionText = 'Revision: Today';
    } else {
      nextActionText = `Next Revision: ${formatCompactDate(nextRevision.scheduled_date)}`;
    }
  } else if (nextTest) {
    if (nextTest.planned_date <= today) {
      nextActionText = 'Test: Today';
    } else {
      nextActionText = `Next Test: ${formatCompactDate(nextTest.planned_date)}`;
    }
  }

  return (
    <Link to={`/topics/${topic.id}`} className="topic-list-card">
      <div className="topic-list-top">
        <h3 className="topic-list-name">{topic.name}</h3>
        <span className="topic-next-action">{nextActionText}</span>
      </div>
      <div className="topic-list-badges">
        <StrengthBadge
          strength={topic.current_strength}
          needsRefresh={topic.needs_refresh}
        />
        <ConfidenceBadge confidence={topic.mastery_confidence} />
        <ImportanceBadge importance={topic.importance} />
      </div>
    </Link>
  );
}
