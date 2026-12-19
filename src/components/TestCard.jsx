import { Link } from 'react-router-dom';
import { TEST_TYPE_LABELS } from '../lib/constants.js';
import { formatCompactDate } from '../lib/dates.js';

export default function TestCard({ item }) {
  const { test, linkedTopics = [], subject } = item;
  const typeLabel = TEST_TYPE_LABELS[test.test_type] || 'Self-Test';

  return (
    <article className="plan-card plan-card-test">
      <div className="plan-card-body">
        <Link to={`/tests/${test.id}`} className="plan-card-title">
          {test.name}
        </Link>
        <p className="plan-card-meta">
          <span>{subject?.name || typeLabel}</span>
          <span aria-hidden="true">•</span>
          <span>{typeLabel}</span>
          {test.source === 'app_suggested' && (
            <>
              <span aria-hidden="true">•</span>
              <span>Suggested</span>
            </>
          )}
        </p>
        <p className="plan-card-sub">
          {linkedTopics.length > 0
            ? `Topics: ${linkedTopics.map((t) => t.name).join(', ')}`
            : `Planned: ${formatCompactDate(test.planned_date)}`}
        </p>
      </div>

      <div className="plan-card-action">
        <Link to={`/tests/${test.id}`} className="btn btn-secondary btn-card">
          TAKE / RECORD
        </Link>
      </div>
    </article>
  );
}
