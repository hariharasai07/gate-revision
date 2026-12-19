import { useState } from 'react';
import { Link } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import DateHeader from '../components/DateHeader.jsx';
import RevisionCard from '../components/RevisionCard.jsx';
import TestCard from '../components/TestCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlannerData } from '../hooks/usePlannerData.js';
import { formatCompactDate, getBrowserTimezone } from '../lib/dates.js';

export default function HomePage() {
  const { profile, today, saveProfile } = useAuth();
  const { todayPlan, loading, error } = usePlannerData();
  const [showAllPending, setShowAllPending] = useState(false);

  // Quick setup form state when exam_date is not configured yet
  const [setupExamDate, setSetupExamDate] = useState('');
  const [setupTimezone, setSetupTimezone] = useState(
    profile?.timezone || getBrowserTimezone()
  );
  const [setupLimit, setSetupLimit] = useState('');
  const [savingSetup, setSavingSetup] = useState(false);
  const [setupMsg, setSetupMsg] = useState('');

  const handleQuickSetup = async (e) => {
    e.preventDefault();
    setSavingSetup(true);
    setSetupMsg('');
    try {
      await saveProfile({
        exam_name: 'GATE',
        exam_date: setupExamDate || null,
        timezone: setupTimezone || getBrowserTimezone(),
        daily_plan_limit: setupLimit ? Number(setupLimit) : null,
      });
      setSetupMsg('Study profile saved.');
    } catch (err) {
      setSetupMsg(err.message || 'Could not save setup');
    } finally {
      setSavingSetup(false);
    }
  };

  const visibleItems = showAllPending
    ? [...todayPlan.primaryItems, ...todayPlan.overflowItems]
    : todayPlan.primaryItems;

  return (
    <div className="app-shell">
      <main className="page-content">
        <DateHeader
          title="GATE REVISION"
          today={today}
          examName={profile?.exam_name || 'GATE'}
          daysToExam={todayPlan.daysToExam}
        />

        {profile && !profile.exam_date && (
          <section className="card setup-card">
            <h2 className="section-title">Set Your GATE Target</h2>
            <p className="muted-text">
              Your exam date keeps revision spacing realistic and prevents post-exam tasks.
            </p>
            <form onSubmit={handleQuickSetup} className="stack-form">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="setup-exam-date">GATE Exam Date</label>
                  <input
                    id="setup-exam-date"
                    type="date"
                    required
                    value={setupExamDate}
                    onChange={(e) => setSetupExamDate(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="setup-daily-limit">Daily Plan Size (Optional)</label>
                  <input
                    id="setup-daily-limit"
                    type="number"
                    min="1"
                    max="50"
                    placeholder="All due"
                    value={setupLimit}
                    onChange={(e) => setSetupLimit(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="setup-tz">Timezone</label>
                <input
                  id="setup-tz"
                  type="text"
                  value={setupTimezone}
                  onChange={(e) => setSetupTimezone(e.target.value)}
                />
              </div>
              {setupMsg && <p className="muted-text">{setupMsg}</p>}
              <button type="submit" className="btn btn-primary" disabled={savingSetup}>
                {savingSetup ? 'Saving...' : 'Save Target Exam'}
              </button>
            </form>
          </section>
        )}

        {/* TODAY STATS */}
        <section className="stats-strip" aria-label="Today summary">
          <div className="stat-box">
            <span className="stat-label">Revisions</span>
            <strong className="stat-value">{todayPlan.stats.revisionsCount}</strong>
          </div>
          <Link to="/tests" className="stat-box stat-box-link">
            <span className="stat-label">Tests</span>
            <strong className="stat-value">{todayPlan.stats.testsCount}</strong>
          </Link>
          <div className="stat-box">
            <span className="stat-label">Completed</span>
            <strong className="stat-value">{todayPlan.stats.completedCount}</strong>
          </div>
        </section>

        {error && <div className="alert alert-error">{error}</div>}

        {/* TODAY'S PLAN */}
        <section className="section-block">
          <div className="section-header-row">
            <h2 className="section-heading">TODAY&apos;S PLAN</h2>
            {todayPlan.totalDueCount > 0 && (
              <span className="muted-pill">{todayPlan.totalDueCount} due</span>
            )}
          </div>

          {loading ? (
            <div className="card muted-text">Calculating today&apos;s plan...</div>
          ) : visibleItems.length === 0 ? (
            <div className="card empty-card">
              <p className="empty-title">No pending revisions or tests for today.</p>
              <p className="muted-text">
                Add what you learned today below, or check your subjects to review notes.
              </p>
            </div>
          ) : (
            <div className="card-list">
              {visibleItems.map((item) =>
                item.kind === 'revision' ? (
                  <RevisionCard key={`rev-${item.id}`} item={item} />
                ) : (
                  <TestCard key={`test-${item.id}`} item={item} />
                )
              )}

              {todayPlan.overflowItems.length > 0 && (
                <button
                  type="button"
                  className="btn btn-outline btn-full"
                  onClick={() => setShowAllPending((prev) => !prev)}
                >
                  {showAllPending
                    ? 'Show Top Priority Only'
                    : `View ${todayPlan.overflowItems.length} More Pending Items`}
                </button>
              )}
            </div>
          )}
        </section>

        {/* PROMINENT ADD TODAY'S LEARNING CTA */}
        <section className="section-block">
          <Link to="/add" className="btn btn-accent btn-full btn-large">
            + ADD TODAY&apos;S LEARNING
          </Link>
        </section>

        {/* TODAY'S LEARNING */}
        <section className="section-block">
          <div className="section-header-row">
            <h2 className="section-heading">TODAY&apos;S LEARNING</h2>
            <Link to="/add" className="btn-ghost-sm">
              ADD MORE
            </Link>
          </div>

          {todayPlan.todayLearningCount === 0 ? (
            <div className="card muted-text">
              No topics added for today yet. Tap &ldquo;+ ADD TODAY&apos;S LEARNING&rdquo; after
              studying a topic.
            </div>
          ) : (
            <div className="card">
              {todayPlan.todayLearningBySubject.map((group) => (
                <div key={group.subjectId} className="today-learning-group">
                  <p className="today-learning-subject">{group.subjectName}</p>
                  <ul className="check-list">
                    {group.topics.map((topic) => (
                      <li key={topic.id}>
                        <Link to={`/topics/${topic.id}`} className="check-link">
                          <span aria-hidden="true">✓</span> {topic.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="today-learning-count">
                {todayPlan.todayLearningCount}{' '}
                {todayPlan.todayLearningCount === 1 ? 'topic' : 'topics'} learned today
              </p>
            </div>
          )}
        </section>

        {/* UPCOMING */}
        <section className="section-block">
          <h2 className="section-heading">UPCOMING</h2>
          {todayPlan.upcomingDates.length === 0 ? (
            <div className="card muted-text">No upcoming scheduled revisions or tests yet.</div>
          ) : (
            <div className="card upcoming-list">
              {todayPlan.upcomingDates.map((entry) => {
                const parts = [];
                if (entry.revisions > 0) {
                  parts.push(`${entry.revisions} ${entry.revisions === 1 ? 'revision' : 'revisions'}`);
                }
                if (entry.tests > 0) {
                  parts.push(`${entry.tests} ${entry.tests === 1 ? 'test' : 'tests'}`);
                }
                return (
                  <div key={entry.date} className="upcoming-row">
                    <span className="upcoming-date">{formatCompactDate(entry.date)}</span>
                    <span className="upcoming-summary">{parts.join(' • ')}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
