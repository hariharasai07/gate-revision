import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import { ConfidenceBadge, StrengthBadge } from '../components/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlannerData } from '../hooks/usePlannerData.js';
import { TEST_TYPE_LABELS } from '../lib/constants.js';
import { formatCompactDate } from '../lib/dates.js';
import { computeTestPercentage } from '../lib/mastery.js';
import { submitTestResult } from '../services/tests.js';

export default function TestDetailsPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isNew = id === 'new';

  const { profile, today } = useAuth();
  const { subjects, topics, tests, testTopics, loading, refreshAll } = usePlannerData();

  const existingTest = !isNew ? tests.find((t) => t.id === id) : null;

  const [name, setName] = useState('');
  const [testType, setTestType] = useState(
    searchParams.get('topicId') ? 'topic' : 'subject'
  );
  const [subjectId, setSubjectId] = useState(searchParams.get('subjectId') || '');
  const [completedDate, setCompletedDate] = useState(today);
  const [maximumMarks, setMaximumMarks] = useState('20');
  const [obtainedMarks, setObtainedMarks] = useState('');
  const [totalQuestions, setTotalQuestions] = useState('');
  const [correct, setCorrect] = useState('');
  const [wrong, setWrong] = useState('');
  const [skipped, setSkipped] = useState('');

  // Topic selections & optional topic-level marks for subject/mixed/mock tests
  const [topicRows, setTopicRows] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedSummary, setSavedSummary] = useState(null);

  const activeSubjects = subjects.filter((s) => !s.archived);
  const topicsById = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);

  useEffect(() => {
    if (isNew) {
      const preTopicId = searchParams.get('topicId');
      if (preTopicId) {
        const t = topicsById.get(preTopicId);
        if (t && !name) {
          setName(`${t.name} Self-Test`);
          setSubjectId(t.subject_id);
        }
        setTopicRows([
          { topic_id: preTopicId, maximum_marks: '', obtained_marks: '' },
        ]);
      }
      return;
    }

    if (existingTest) {
      setName(existingTest.name);
      setTestType(existingTest.test_type);
      setSubjectId(existingTest.subject_id || '');
      setCompletedDate(existingTest.completed_date || today);
      if (existingTest.maximum_marks) setMaximumMarks(String(existingTest.maximum_marks));
      if (existingTest.obtained_marks !== null && existingTest.obtained_marks !== undefined) {
        setObtainedMarks(String(existingTest.obtained_marks));
      }

      const linked = testTopics.filter((tt) => tt.test_id === existingTest.id);
      setTopicRows(
        linked.map((tt) => ({
          topic_id: tt.topic_id,
          maximum_marks: tt.maximum_marks ?? '',
          obtained_marks: tt.obtained_marks ?? '',
        }))
      );
    }
  }, [isNew, existingTest, testTopics, topicsById, today, searchParams]);

  const livePercentage = useMemo(() => {
    if (!maximumMarks || obtainedMarks === '') return null;
    try {
      return computeTestPercentage(obtainedMarks, maximumMarks);
    } catch {
      return null;
    }
  }, [obtainedMarks, maximumMarks]);

  const availableTopics = useMemo(() => {
    if (!subjectId) return topics;
    return topics.filter((t) => t.subject_id === subjectId);
  }, [topics, subjectId]);

  const toggleTopicInRows = (topicId) => {
    if (testType === 'topic') {
      setTopicRows([{ topic_id: topicId, maximum_marks: '', obtained_marks: '' }]);
      const t = topicsById.get(topicId);
      if (t && isNew && !name) {
        setName(`${t.name} Self-Test`);
      }
      return;
    }

    setTopicRows((prev) => {
      const exists = prev.some((r) => r.topic_id === topicId);
      if (exists) return prev.filter((r) => r.topic_id !== topicId);
      return [...prev, { topic_id: topicId, maximum_marks: '', obtained_marks: '' }];
    });
  };

  const updateTopicRowField = (topicId, field, value) => {
    setTopicRows((prev) =>
      prev.map((row) => (row.topic_id === topicId ? { ...row, [field]: value } : row))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (livePercentage === null) {
      setError('Enter valid Maximum Marks and Marks Obtained.');
      return;
    }
    if (testType === 'topic' && topicRows.length !== 1) {
      setError('Select the topic for this Topic Test.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitTestResult({
        testId: existingTest ? existingTest.id : null,
        name,
        testType,
        subjectId: subjectId || null,
        source: existingTest?.source || 'user_created',
        plannedDate: existingTest?.planned_date || completedDate,
        completedDate,
        maximumMarks,
        obtainedMarks,
        totalQuestions,
        correct,
        wrong,
        skipped,
        topicEntries: topicRows,
        topicsById,
        allTests: tests,
        allTestTopics: testTopics,
        examDate: profile?.exam_date || null,
      });
      setSavedSummary(result);
      await refreshAll();
    } catch (err) {
      setError(err.message || 'Could not save test result');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !isNew) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="card muted-text">Loading test...</div>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!isNew && !existingTest && !savedSummary) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="card">
            <p>Test not found.</p>
            <Link to="/tests" className="btn btn-outline">
              Back to Tests
            </Link>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (existingTest?.status === 'completed' && !savedSummary) {
    const linked = testTopics.filter((tt) => tt.test_id === existingTest.id);
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="breadcrumb-row">
            <Link to="/tests" className="btn-link">
              ← Tests
            </Link>
            <span className="muted-pill">Completed</span>
          </div>
          <header className="page-header">
            <p className="app-kicker">{TEST_TYPE_LABELS[existingTest.test_type]}</p>
            <h1>{existingTest.name}</h1>
            <p className="muted-text">
              Completed: {formatCompactDate(existingTest.completed_date || existingTest.planned_date)}
            </p>
          </header>

          <section className="card stack-sm">
            <div className="row-between">
              <span>Marks</span>
              <strong>
                {existingTest.obtained_marks} / {existingTest.maximum_marks} (
                {Number(existingTest.percentage).toFixed(1)}%)
              </strong>
            </div>
            {existingTest.total_questions !== null && (
              <p className="muted-text">
                Questions: {existingTest.total_questions} • Correct: {existingTest.correct ?? '—'} •
                Wrong: {existingTest.wrong ?? '—'} • Skipped: {existingTest.skipped ?? '—'}
              </p>
            )}
          </section>

          {linked.length > 0 && (
            <section className="section-block">
              <h2 className="section-heading">TOPIC EVIDENCE</h2>
              <div className="card-list">
                {linked.map((tt) => {
                  const topic = topicsById.get(tt.topic_id);
                  return (
                    <Link key={tt.id} to={`/topics/${tt.topic_id}`} className="topic-list-card">
                      <div className="topic-list-top">
                        <strong>{topic?.name || 'Topic'}</strong>
                        <span>
                          {tt.percentage !== null && tt.percentage !== undefined
                            ? `${Number(tt.percentage).toFixed(0)}%`
                            : 'No topic breakdown'}
                        </span>
                      </div>
                      {tt.resulting_strength && (
                        <div className="topic-list-badges">
                          <StrengthBadge strength={tt.resulting_strength} />
                          <ConfidenceBadge confidence={tt.resulting_confidence} />
                        </div>
                      )}
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <main className="page-content">
        <div className="breadcrumb-row">
          <Link to="/tests" className="btn-link">
            ← Tests
          </Link>
        </div>

        <header className="page-header">
          <p className="app-kicker">SELF-TEST RESULT</p>
          <h1>{isNew ? 'Record Test Result' : existingTest?.name}</h1>
        </header>

        {!savedSummary && existingTest?.status === 'planned' && (
          <div className="alert alert-info">
            Try the test before opening your revision notes for an honest retention check.
          </div>
        )}

        {savedSummary ? (
          <section className="card stack-sm">
            <h2 className="empty-title">Test Result Saved</h2>
            <p>
              Score: <strong>{savedSummary.test.obtained_marks}/{savedSummary.test.maximum_marks}</strong>{' '}
              (<strong>{Number(savedSummary.test.percentage).toFixed(1)}%</strong>)
            </p>

            {savedSummary.topicSchedules.length === 0 ? (
              <p className="muted-text">
                Overall score saved. No individual topic mastery was changed because no
                topic-level breakdown was entered.
              </p>
            ) : (
              <div className="stack-sm">
                <h3 className="section-heading">ADAPTIVE SCHEDULE UPDATES</h3>
                {savedSummary.topicSchedules.map((sched) => {
                  const t = topicsById.get(sched.topic_id);
                  return (
                    <div key={sched.topic_id} className="card-sub">
                      <p>
                        <strong>{t?.name}</strong>
                      </p>
                      <div className="topic-list-badges" style={{ margin: '0.35rem 0' }}>
                        <StrengthBadge
                          strength={sched.current_strength}
                          needsRefresh={sched.needs_refresh}
                        />
                        <ConfidenceBadge confidence={sched.mastery_confidence} />
                      </div>
                      <p className="muted-text">
                        Next Revision:{' '}
                        {sched.next_revision_date
                          ? formatCompactDate(sched.next_revision_date)
                          : 'Core revision remains active'}{' '}
                        • Next Test:{' '}
                        {sched.next_test_date ? formatCompactDate(sched.next_test_date) : '—'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="form-actions-stack" style={{ marginTop: '0.5rem' }}>
              <Link to="/home" className="btn btn-primary btn-full">
                Back to Today&apos;s Plan
              </Link>
              <Link to="/tests" className="btn btn-outline btn-full">
                View All Tests
              </Link>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="card stack-form">
            <div className="form-group">
              <label htmlFor="res-name">Test Name</label>
              <input
                id="res-name"
                type="text"
                required
                placeholder="e.g. Normalization Self Test"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="res-type">Test Type</label>
                <select
                  id="res-type"
                  value={testType}
                  disabled={Boolean(existingTest)}
                  onChange={(e) => {
                    setTestType(e.target.value);
                    setTopicRows([]);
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
                <label htmlFor="res-date">Test Date</label>
                <input
                  id="res-date"
                  type="date"
                  required
                  max={today}
                  value={completedDate}
                  onChange={(e) => setCompletedDate(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="res-subject">Subject (Optional for Mixed/Mock)</label>
              <select
                id="res-subject"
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

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="res-max">Maximum Marks</label>
                <input
                  id="res-max"
                  type="number"
                  step="0.5"
                  min="1"
                  required
                  value={maximumMarks}
                  onChange={(e) => setMaximumMarks(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="res-obt">Marks Obtained</label>
                <input
                  id="res-obt"
                  type="number"
                  step="0.5"
                  min="0"
                  required
                  value={obtainedMarks}
                  onChange={(e) => setObtainedMarks(e.target.value)}
                />
              </div>
            </div>

            <div className="percentage-preview">
              <span>Percentage</span>
              <strong>{livePercentage !== null ? `${livePercentage}%` : '—'}</strong>
            </div>

            <details className="optional-details">
              <summary>Optional Question Counts (Total / Correct / Wrong / Skipped)</summary>
              <div className="form-row" style={{ marginTop: '0.75rem' }}>
                <div className="form-group">
                  <label htmlFor="res-tq">Questions</label>
                  <input
                    id="res-tq"
                    type="number"
                    min="0"
                    value={totalQuestions}
                    onChange={(e) => setTotalQuestions(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="res-corr">Correct</label>
                  <input
                    id="res-corr"
                    type="number"
                    min="0"
                    value={correct}
                    onChange={(e) => setCorrect(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="res-wrong">Wrong</label>
                  <input
                    id="res-wrong"
                    type="number"
                    min="0"
                    value={wrong}
                    onChange={(e) => setWrong(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="res-skip">Skipped</label>
                  <input
                    id="res-skip"
                    type="number"
                    min="0"
                    value={skipped}
                    onChange={(e) => setSkipped(e.target.value)}
                  />
                </div>
              </div>
            </details>

            {availableTopics.length > 0 && (
              <div className="form-group">
                <span className="field-label">
                  {testType === 'topic' ? 'Tested Topic' : 'Topics Covered (Optional Breakdown)'}
                </span>
                {testType !== 'topic' && (
                  <span className="field-hint">
                    Leave topic marks blank if you only have an overall score. Topic mastery
                    updates only when topic-level marks are entered.
                  </span>
                )}
                <div className="topic-picker-list">
                  {availableTopics.map((t) => {
                    const checked = topicRows.some((r) => r.topic_id === t.id);
                    return (
                      <label key={t.id} className={`topic-check-item ${checked ? 'selected' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTopicInRows(t.id)}
                        />
                        <span>{t.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {testType !== 'topic' && topicRows.length > 0 && (
              <div className="stack-sm">
                <span className="field-label">Optional Topic-Wise Marks</span>
                {topicRows.map((row) => {
                  const t = topicsById.get(row.topic_id);
                  return (
                    <div key={row.topic_id} className="topic-breakdown-row">
                      <span className="topic-breakdown-name">{t?.name || 'Topic'}</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder="Obtained"
                        value={row.obtained_marks}
                        onChange={(e) =>
                          updateTopicRowField(row.topic_id, 'obtained_marks', e.target.value)
                        }
                      />
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        placeholder="Max"
                        value={row.maximum_marks}
                        onChange={(e) =>
                          updateTopicRowField(row.topic_id, 'maximum_marks', e.target.value)
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {error && <div className="alert alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary btn-full btn-large" disabled={submitting}>
              {submitting ? 'Saving & Adapting...' : 'SAVE RESULT'}
            </button>
          </form>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
