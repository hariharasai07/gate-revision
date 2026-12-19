import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import { formatRevisionStageLabel } from '../components/RevisionCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatCompactDate } from '../lib/dates.js';
import { fetchRevisionTaskById, submitRevisionCompletion } from '../services/revisions.js';
import { fetchSubjects } from '../services/subjects.js';
import { fetchTests, fetchTestTopics } from '../services/tests.js';
import { fetchTopicById } from '../services/topics.js';

// Active Recall flow steps:
// 1: 'recall'   -> notes hidden, prompt user to recall -> [ I TRIED TO RECALL ]
// 2: 'ready'    -> ready to reveal notes -> [ VIEW NOTES ]
// 3: 'notes'    -> notes visible + memory rating buttons
// 4: 'done'     -> completion summary showing next scheduled revision / test
export default function RevisionPage() {
  const { taskId } = useParams();
  const { user, profile, today } = useAuth();

  const [task, setTask] = useState(null);
  const [topic, setTopic] = useState(null);
  const [subjectName, setSubjectName] = useState('');
  const [existingPlannedTestDate, setExistingPlannedTestDate] = useState(null);
  const [step, setStep] = useState('recall');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [resultSummary, setResultSummary] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || !taskId) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const rev = await fetchRevisionTaskById(taskId);
        if (!rev) {
          if (active) setError('Revision task not found.');
          return;
        }
        const [top, subjs, allTests, allTT] = await Promise.all([
          fetchTopicById(rev.topic_id),
          fetchSubjects(user.id),
          fetchTests(user.id),
          fetchTestTopics(user.id),
        ]);

        const subj = subjs.find((s) => s.id === top?.subject_id);
        const testById = new Map(allTests.map((t) => [t.id, t]));
        const plannedDates = allTT
          .filter((tt) => tt.topic_id === rev.topic_id)
          .map((tt) => testById.get(tt.test_id))
          .filter((t) => t && t.status === 'planned')
          .map((t) => t.planned_date)
          .sort();

        if (active) {
          setTask(rev);
          setTopic(top);
          setSubjectName(subj?.name || 'Subject');
          setExistingPlannedTestDate(plannedDates[0] || null);
          if (rev.status === 'completed') {
            setStep('already_done');
          }
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load revision');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [user, taskId]);

  const handleRate = async (memoryRating) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await submitRevisionCompletion({
        task,
        topic,
        memoryRating,
        actualCompletionDate: today,
        examDate: profile?.exam_date || null,
        existingPlannedTestDate,
      });
      setResultSummary({ memoryRating, ...res });
      setStep('done');
    } catch (err) {
      setError(err.message || 'Could not complete revision');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="card muted-text">Loading revision...</div>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (error && !task) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="alert alert-error">{error}</div>
          <Link to="/home" className="btn btn-outline">
            Back to Home
          </Link>
        </main>
        <BottomNav />
      </div>
    );
  }

  const stageLabel = task ? formatRevisionStageLabel(task) : '';

  return (
    <div className="app-shell">
      <main className="page-content">
        <div className="breadcrumb-row">
          <Link to="/home" className="btn-link">
            ← Today&apos;s Plan
          </Link>
          <span className="muted-pill">{stageLabel}</span>
        </div>

        <header className="page-header">
          <p className="app-kicker">{subjectName}</p>
          <h1>{topic?.name}</h1>
          {task && (
            <p className="muted-text">
              Originally Scheduled: {formatCompactDate(task.scheduled_date)}
            </p>
          )}
        </header>

        {error && <div className="alert alert-error">{error}</div>}

        {step === 'already_done' && (
          <div className="card stack-sm">
            <p className="empty-title">This revision is already completed.</p>
            <p className="muted-text">
              Completed on {formatCompactDate(task.completed_date)}.
            </p>
            <Link to={`/topics/${topic.id}`} className="btn btn-primary btn-full">
              View Topic History
            </Link>
          </div>
        )}

        {step === 'recall' && (
          <section className="card recall-card">
            <p className="recall-prompt">
              Before viewing your notes, try to remember everything you know about{' '}
              <strong>{topic?.name}</strong>.
            </p>
            <p className="muted-text">
              Say key definitions, formulas, edge cases, or differences out loud or write
              them on paper before checking.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-full btn-large"
              onClick={() => setStep('ready')}
            >
              I TRIED TO RECALL
            </button>
          </section>
        )}

        {step === 'ready' && (
          <section className="card recall-card">
            <p className="recall-prompt">
              Good effort. Ready to compare your recall against your saved notes?
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-full btn-large"
              onClick={() => setStep('notes')}
            >
              VIEW NOTES
            </button>
          </section>
        )}

        {step === 'notes' && (
          <>
            <section className="card">
              <h2 className="section-heading">REVISION NOTES</h2>
              {topic?.notes ? (
                <pre className="notes-display">{topic.notes}</pre>
              ) : (
                <p className="muted-text">
                  No revision notes saved for this topic. You can add notes on the topic
                  page anytime.
                </p>
              )}
            </section>

            <section className="card stack-sm">
              <h2 className="section-heading">How well did you remember?</h2>
              <div className="rating-stack">
                <button
                  type="button"
                  className="btn rating-btn rating-forgot"
                  disabled={submitting}
                  onClick={() => handleRate('forgot')}
                >
                  😕 FORGOT
                </button>
                <button
                  type="button"
                  className="btn rating-btn rating-partly"
                  disabled={submitting}
                  onClick={() => handleRate('partly')}
                >
                  🙂 PARTLY REMEMBERED
                </button>
                <button
                  type="button"
                  className="btn rating-btn rating-well"
                  disabled={submitting}
                  onClick={() => handleRate('remembered_well')}
                >
                  😄 REMEMBERED WELL
                </button>
              </div>
            </section>
          </>
        )}

        {step === 'done' && resultSummary && (
          <section className="card stack-sm">
            <h2 className="empty-title">Revision Recorded</h2>
            {resultSummary.plan.outcome === 'needs_reinforcement' ? (
              <p>
                No problem — forgetting is normal. A{' '}
                <strong>Reinforcement Revision</strong> is scheduled for{' '}
                <strong>
                  {resultSummary.plan.nextRevision
                    ? formatCompactDate(resultSummary.plan.nextRevision.scheduled_date)
                    : 'tomorrow'}
                </strong>
                . The next core stage will unlock once reinforcement passes.
              </p>
            ) : resultSummary.plan.nextTest ? (
              <p>
                <strong>Core 1–4–7 Cycle Complete!</strong> Your first delayed self-test is
                scheduled for{' '}
                <strong>
                  {formatCompactDate(resultSummary.plan.nextTest.planned_date)}
                </strong>
                .
              </p>
            ) : resultSummary.plan.nextRevision ? (
              <p>
                Next revision scheduled for{' '}
                <strong>
                  {formatCompactDate(resultSummary.plan.nextRevision.scheduled_date)}
                </strong>
                .
              </p>
            ) : (
              <p>Completed! Exam date limits prevent post-exam scheduling.</p>
            )}

            {resultSummary.plan.shortenTestTo && (
              <p className="muted-text">
                Upcoming topic test moved closer to{' '}
                <strong>{formatCompactDate(resultSummary.plan.shortenTestTo)}</strong>.
              </p>
            )}

            <div className="form-actions-stack" style={{ marginTop: '0.5rem' }}>
              <Link to="/home" className="btn btn-primary btn-full">
                Back to Today&apos;s Plan
              </Link>
              <Link to={`/topics/${topic.id}`} className="btn btn-outline btn-full">
                View Topic Details
              </Link>
            </div>
          </section>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
