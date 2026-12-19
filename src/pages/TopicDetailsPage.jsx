import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import { formatRevisionStageLabel } from '../components/RevisionCard.jsx';
import {
  ConfidenceBadge,
  ImportanceBadge,
  StrengthBadge,
} from '../components/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlannerData } from '../hooks/usePlannerData.js';
import {
  IMPORTANCE_LABELS,
  IMPORTANCE_LEVELS,
  STRENGTH_LABELS,
  CONFIDENCE_LABELS,
} from '../lib/constants.js';
import { formatCompactDate, formatLongDate } from '../lib/dates.js';
import { updateTopic } from '../services/topics.js';

const RATING_LABELS = {
  forgot: '😕 Forgot',
  partly: '🙂 Partly Remembered',
  remembered_well: '😄 Remembered Well',
};

export default function TopicDetailsPage() {
  const { id } = useParams();
  const { today } = useAuth();
  const { subjects, topics, revisionTasks, tests, testTopics, loading, refreshAll } =
    usePlannerData();

  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [importanceDraft, setImportanceDraft] = useState('normal');
  const [savingNotes, setSavingNotes] = useState(false);
  const [error, setError] = useState('');

  const topic = topics.find((t) => t.id === id);
  const subject = topic ? subjects.find((s) => s.id === topic.subject_id) : null;

  const topicRevisions = useMemo(
    () =>
      revisionTasks
        .filter((r) => r.topic_id === id)
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date)),
    [revisionTasks, id]
  );

  const pendingRevision = topicRevisions.find((r) => r.status === 'pending') || null;

  const { plannedTests, completedTestEntries } = useMemo(() => {
    const testById = new Map(tests.map((t) => [t.id, t]));
    const related = testTopics.filter((tt) => tt.topic_id === id);

    const planned = [];
    const completed = [];

    for (const tt of related) {
      const test = testById.get(tt.test_id);
      if (!test) continue;
      if (test.status === 'planned') {
        planned.push(test);
      } else if (test.status === 'completed') {
        completed.push({ test, testTopic: tt });
      }
    }

    planned.sort((a, b) => a.planned_date.localeCompare(b.planned_date));
    completed.sort((a, b) =>
      (a.test.completed_date || a.test.planned_date).localeCompare(
        b.test.completed_date || b.test.planned_date
      )
    );

    return { plannedTests: planned, completedTestEntries: completed };
  }, [tests, testTopics, id]);

  const nextTest = plannedTests[0] || null;

  const historyItems = useMemo(() => {
    if (!topic) return [];
    const events = [
      {
        id: 'learned',
        date: topic.learned_date,
        order: 0,
        title: 'Topic learned',
        detail: `Importance: ${IMPORTANCE_LABELS[topic.importance]}`,
      },
    ];

    for (const rev of topicRevisions) {
      if (rev.status === 'completed') {
        const dateNote =
          rev.completed_date && rev.completed_date !== rev.scheduled_date
            ? `Scheduled: ${formatCompactDate(rev.scheduled_date)} • Completed: ${formatCompactDate(rev.completed_date)}`
            : `Completed on schedule (${formatCompactDate(rev.completed_date || rev.scheduled_date)})`;

        events.push({
          id: `rev-${rev.id}`,
          date: rev.completed_date || rev.scheduled_date,
          order: 1,
          title: `${formatRevisionStageLabel(rev)} — ${RATING_LABELS[rev.memory_rating] || 'Completed'}`,
          detail: dateNote,
        });
      } else {
        events.push({
          id: `rev-pend-${rev.id}`,
          date: rev.scheduled_date,
          order: 1,
          title: `${formatRevisionStageLabel(rev)} (Pending)`,
          detail: `Originally Scheduled: ${formatCompactDate(rev.scheduled_date)} • Completed: Not yet`,
        });
      }
    }

    for (const { test, testTopic } of completedTestEntries) {
      const testDate = test.completed_date || test.planned_date;
      const hasTopicScore =
        testTopic.percentage !== null && testTopic.percentage !== undefined;
      const scoreText = hasTopicScore
        ? `${Number(testTopic.percentage).toFixed(0)}%`
        : `Overall ${Number(test.percentage).toFixed(0)}% (no topic breakdown)`;
      const masteryNote = testTopic.resulting_strength
        ? ` → ${STRENGTH_LABELS[testTopic.resulting_strength]} (${CONFIDENCE_LABELS[testTopic.resulting_confidence]})`
        : '';

      events.push({
        id: `test-${test.id}`,
        date: testDate,
        order: 2,
        title: `${test.name} — ${scoreText}`,
        detail: `Completed: ${formatCompactDate(testDate)}${masteryNote}`,
      });
    }

    return events.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.order - b.order;
    });
  }, [topic, topicRevisions, completedTestEntries]);

  const startEditing = () => {
    setNotesDraft(topic.notes || '');
    setImportanceDraft(topic.importance);
    setEditingNotes(true);
  };

  const handleSaveNotes = async (e) => {
    e.preventDefault();
    setSavingNotes(true);
    setError('');
    try {
      await updateTopic(topic.id, {
        notes: notesDraft,
        importance: importanceDraft,
      });
      setEditingNotes(false);
      await refreshAll();
    } catch (err) {
      setError(err.message || 'Could not update topic');
    } finally {
      setSavingNotes(false);
    }
  };

  if (loading) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="card muted-text">Loading topic...</div>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="card">
            <p>Topic not found.</p>
            <Link to="/subjects" className="btn btn-outline">
              Back to Subjects
            </Link>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <main className="page-content">
        <div className="breadcrumb-row">
          <Link to={subject ? `/subjects/${subject.id}` : '/subjects'} className="btn-link">
            ← {subject?.name || 'Subjects'}
          </Link>
          <span className="muted-pill">
            {topic.core_cycle_completed ? 'Core 1–4–7 Done' : 'In Core 1–4–7'}
          </span>
        </div>

        <header className="page-header">
          <h1>{topic.name}</h1>
          <p className="muted-text">
            Subject: <strong>{subject?.name || 'Subject'}</strong>
          </p>
          <p className="muted-text">Learned: {formatLongDate(topic.learned_date)}</p>
        </header>

        <section className="card meta-grid">
          <div className="meta-item">
            <span className="meta-label">GATE Importance</span>
            <ImportanceBadge importance={topic.importance} />
          </div>
          <div className="meta-item">
            <span className="meta-label">Current Strength</span>
            <StrengthBadge
              strength={topic.current_strength}
              needsRefresh={topic.needs_refresh}
            />
          </div>
          <div className="meta-item">
            <span className="meta-label">Mastery Confidence</span>
            <ConfidenceBadge confidence={topic.mastery_confidence} />
          </div>
          {topic.previous_long_term_verified && (
            <div className="meta-item">
              <span className="meta-label">Verification History</span>
              <span className="muted-text">Previous Long-Term Verification: Recorded</span>
            </div>
          )}
        </section>

        {/* UPCOMING */}
        <section className="section-block">
          <h2 className="section-heading">UPCOMING</h2>
          <div className="card stack-sm">
            <div className="row-between">
              <div>
                <p className="meta-label">Next Revision</p>
                <p>
                  {pendingRevision
                    ? `${formatRevisionStageLabel(pendingRevision)} — ${
                        pendingRevision.scheduled_date <= today
                          ? `Due (${formatCompactDate(pendingRevision.scheduled_date)})`
                          : formatCompactDate(pendingRevision.scheduled_date)
                      }`
                    : topic.core_cycle_completed
                      ? 'Scheduled after next self-test'
                      : 'None pending'}
                </p>
              </div>
              {pendingRevision && (
                <Link to={`/revision/${pendingRevision.id}`} className="btn btn-primary btn-sm">
                  REVISE
                </Link>
              )}
            </div>

            <hr className="divider" />

            <div className="row-between">
              <div>
                <p className="meta-label">Next Test</p>
                <p>
                  {nextTest
                    ? `${nextTest.name} — ${
                        nextTest.planned_date <= today
                          ? `Due (${formatCompactDate(nextTest.planned_date)})`
                          : formatCompactDate(nextTest.planned_date)
                      }`
                    : topic.core_cycle_completed
                      ? 'No upcoming test scheduled'
                      : 'Suggested after Revision 3'}
                </p>
              </div>
              {nextTest ? (
                <Link to={`/tests/${nextTest.id}`} className="btn btn-secondary btn-sm">
                  RECORD TEST
                </Link>
              ) : (
                <Link
                  to={`/tests/new?topicId=${topic.id}&subjectId=${topic.subject_id}`}
                  className="btn btn-outline btn-sm"
                >
                  + ADD TEST
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* REVISION NOTES */}
        <section className="section-block">
          <div className="section-header-row">
            <h2 className="section-heading">REVISION NOTES</h2>
            {!editingNotes && (
              <button type="button" className="btn-ghost-sm" onClick={startEditing}>
                EDIT NOTES
              </button>
            )}
          </div>

          {editingNotes ? (
            <form onSubmit={handleSaveNotes} className="card stack-form">
              <div className="form-group">
                <span className="field-label">GATE Importance</span>
                <div className="pill-radio-group">
                  {Object.values(IMPORTANCE_LEVELS).map((level) => (
                    <button
                      key={level}
                      type="button"
                      className={`pill-radio ${importanceDraft === level ? 'active' : ''}`}
                      onClick={() => setImportanceDraft(level)}
                    >
                      {IMPORTANCE_LABELS[level]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="edit-notes-area">Notes</label>
                <textarea
                  id="edit-notes-area"
                  rows={7}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                />
              </div>
              {error && <div className="alert alert-error">{error}</div>}
              <div className="row-gap-sm">
                <button type="submit" className="btn btn-primary" disabled={savingNotes}>
                  {savingNotes ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setEditingNotes(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="card">
              {topic.notes ? (
                <pre className="notes-display">{topic.notes}</pre>
              ) : (
                <p className="muted-text">
                  No revision notes saved yet. Tap EDIT NOTES to add key concepts and differences.
                </p>
              )}
            </div>
          )}
        </section>

        {/* HISTORY */}
        <section className="section-block">
          <h2 className="section-heading">HISTORY</h2>
          <div className="card timeline-list">
            {historyItems.map((item) => (
              <div key={item.id} className="timeline-item">
                <span className="timeline-date">{formatCompactDate(item.date)}</span>
                <div className="timeline-body">
                  <p className="timeline-title">{item.title}</p>
                  <p className="timeline-detail">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
