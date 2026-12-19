import { Link } from 'react-router-dom';
import { formatLongDate } from '../lib/dates.js';

export default function DateHeader({
  title = 'GATE REVISION',
  today,
  examName = 'GATE',
  daysToExam = null,
  rightAction = null,
}) {
  return (
    <header className="date-header">
      <div className="date-header-top">
        <div>
          <p className="app-kicker">{title}</p>
          <h1 className="date-title">{formatLongDate(today)}</h1>
        </div>
        {rightAction || (
          <Link to="/tests" className="btn-ghost-sm">
            Tests
          </Link>
        )}
      </div>
      {daysToExam !== null && daysToExam !== undefined && (
        <p className="exam-subline">
          {daysToExam > 0
            ? `${examName}: ${daysToExam} ${daysToExam === 1 ? 'day' : 'days'} remaining`
            : daysToExam === 0
              ? `${examName} Exam Day`
              : `${examName} date has passed`}
        </p>
      )}
    </header>
  );
}
