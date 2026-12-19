import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlannerData } from '../hooks/usePlannerData.js';
import { TEST_TYPE_LABELS } from '../lib/constants.js';
import { formatCompactDate } from '../lib/dates.js';
import { createPlannedTest, deletePlannedTest } from '../services/tests.js';

export default function TestsPage() {
  const { user, today } = useAuth();
  const navigate = useNavigate();
  const { subjects, topics, tests, loading, error, refreshAll } = usePlannerData();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [testType, setTestType] = useState('topic');
  const [subjectId, setSubjectId] = useState('');
  const [plannedDate, setPlannedDate] = useState(today);
  const [selectedTopicIds, setSelectedTopicIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const activeSubjects = subjects.filter((s) => !s.archived);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const availableTopics = useMemo(() => {
    if (!subjectId) return topics;
    return topics.filter((t) => t.subject_id === subjectId);
  }, [topics, subjectId]);

  const plannedTests = tests.filter((t) => t.status === 'planned');
  const completedTests = [...tests]
    .filter((t) => t.status === 'completed')
    .sort((a, b) =>
      (b.completed_date || b.planned_date).localeCompare(a.completed_date || a.planned_date)
    );

  const toggleTopicSelection = (topicId) => {
    if (testType === 'topic') {
      setSelectedTopicIds([topicId]);
      return;
    }
    setSelectedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId]
    );
  };

  const handlePlanTest = async (e) => {
    e.preventDefault();
    setFormError('');
    if (testType === 'topic' && selectedTopicIds.length !== 1) {
      setFormError('Select exactly 1 topic for a Topic Test.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createPlannedTest({
        userId: user.id,
        name,
        testType,
        subjectId: subjectId || null,
        plannedDate,
        topicIds: selectedTopicIds,
      });
      setName('');
      setSelectedTopicIds([]);
      setShowCreateForm(false);
      await refreshAll();
      if (plannedDate <= today) {
        navigate(`/tests/${created.id}`);
      }
    } catch (err) {
      setFormError(err.message || 'Could not create test');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePlanned = async (testId) => {
    try {
      await deletePlannedTest(testId);
      await refreshAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="app-shell">
      <main className="page-content">
        <header className="page-header">
          <p className="app-kicker">SELF-TESTING</p>
          <h1>Tests</h1>
          <p className="muted-text">
            Take tests anywhere (PYQs, coaching, self-prepared) and record marks here.
          </p>
        </header>

        <div className="row-gap-sm" style={{ marginBottom: '1rem' }}>
          <Link to="/tests/new" className="btn btn-primary" style={{ flex: 1 }}>
            + Record Test Now
          </Link>
          <button
            type="button"
            className="btn btn-outline"
            style={{ flex: 1 }}
            onClick={() => setShowCreateForm((prev) => !prev)}
          >
            {showCreateForm ? 'Close Planner' : 'Plan Future Test'}
          </button>
        </div>

        {showCreateForm && (
          <form onSubmit={handlePlanTest} className="card stack-form" style={{ marginBottom: '1.25rem' }}>
            <h2 className="section-heading">PLAN A TEST</h2>
            <div className="form-group">
              <label htmlFor="plan-test-name">Test Name</label>
              <input
                id="plan-test-name"
                type="text"
                required
                placeholder="e.g. DBMS Weekly Test"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="plan-test-type">Test Type</label>
                <select
                  id="plan-test-type"
                  value={testType}
                  onChange={(e) => {
                    setTestType(e.target.value);
                    setSelectedTopicIds([]);
                  }}
                >
                  {Object.entries(TEST_TYPE_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="plan-test-date">Planned Date</label>
                <input
                  id="plan-test-date"
                  type="date"
                  required
                  value={plannedDate}
                  onChange={(e) => setPlannedDate(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="plan-test-subject">Subject (Optional for Mixed/Mock)</label>
              <select
                id="plan-test-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                <option value="">All / Multiple Subjects</option>
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {availableTopics.length > 0 && (
              <div className="form-group">
                <span className="field-label">
                  Topics Covered {testType === 'topic' ? '(Pick 1)' : '(Optional)'}
                </span>
                <div className="topic-picker-list">
                  {availableTopics.map((t) => {
                    const checked = selectedTopicIds.includes(t.id);
                    return (
                      <label key={t.id} className={`topic-check-item ${checked ? 'selected' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTopicSelection(t.id)}
                        />
                        <span>{t.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {formError && <div className="alert alert-error">{formError}</div>}

            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Planned Test'}
            </button>
          </form>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        <section className="section-block">
          <h2 className="section-heading">PLANNED &amp; SUGGESTED TESTS</h2>
          {loading ? (
            <div className="card muted-text">Loading tests...</div>
          ) : plannedTests.length === 0 ? (
            <div className="card muted-text">
              No planned tests yet. App-suggested tests appear automatically after Revision 3.
            </div>
          ) : (
            <div className="card-list">
              {plannedTests.map((t) => (
                <article key={t.id} className="plan-card plan-card-test">
                  <div className="plan-card-body">
                    <Link to={`/tests/${t.id}`} className="plan-card-title">
                      {t.name}
                    </Link>
                    <p className="plan-card-meta">
                      <span>{TEST_TYPE_LABELS[t.test_type]}</span>
                      {t.subject_id && subjectById.get(t.subject_id) && (
                        <>
                          <span>•</span>
                          <span>{subjectById.get(t.subject_id).name}</span>
                        </>
                      )}
                      <span>•</span>
                      <span>{formatCompactDate(t.planned_date)}</span>
                    </p>
                    <p className="plan-card-sub">
                      {t.source === 'app_suggested' ? 'App-Suggested' : 'User-Created'}
                    </p>
                  </div>
                  <div className="plan-card-action stack-xs">
                    <Link to={`/tests/${t.id}`} className="btn btn-secondary btn-sm">
                      RECORD
                    </Link>
                    <button
                      type="button"
                      className="btn-ghost-sm"
                      onClick={() => handleDeletePlanned(t.id)}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="section-block">
          <h2 className="section-heading">COMPLETED TESTS</h2>
          {completedTests.length === 0 ? (
            <div className="card muted-text">No completed tests recorded yet.</div>
          ) : (
            <div className="card-list">
              {completedTests.map((t) => (
                <Link key={t.id} to={`/tests/${t.id}`} className="topic-list-card">
                  <div className="topic-list-top">
                    <h3 className="topic-list-name">{t.name}</h3>
                    <strong className="score-pill">{Number(t.percentage).toFixed(0)}%</strong>
                  </div>
                  <p className="plan-card-meta">
                    <span>{TEST_TYPE_LABELS[t.test_type]}</span>
                    <span>•</span>
                    <span>
                      {t.obtained_marks}/{t.maximum_marks} marks
                    </span>
                    <span>•</span>
                    <span>{formatCompactDate(t.completed_date || t.planned_date)}</span>
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
