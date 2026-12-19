import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import { usePlannerData } from '../hooks/usePlannerData.js';
import { MASTERY_CONFIDENCE, STRENGTH_LEVELS } from '../lib/constants.js';

export default function ProgressPage() {
  const { subjects, topics, tests, loading, error } = usePlannerData();

  const metrics = useMemo(() => {
    const activeSubjectIds = new Set(subjects.filter((s) => !s.archived).map((s) => s.id));
    const activeTopics = topics.filter((t) => activeSubjectIds.has(t.subject_id));
    const completedTests = tests.filter((t) => t.status === 'completed');

    const avgTestScore =
      completedTests.length > 0
        ? (
            completedTests.reduce((acc, t) => acc + Number(t.percentage || 0), 0) /
            completedTests.length
          ).toFixed(1)
        : null;

    return {
      totalTopics: activeTopics.length,
      inCore: activeTopics.filter((t) => !t.core_cycle_completed).length,
      coreCompleted: activeTopics.filter((t) => t.core_cycle_completed).length,
      veryWeak: activeTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.VERY_WEAK)
        .length,
      weak: activeTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.WEAK).length,
      good: activeTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.GOOD).length,
      strong: activeTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.STRONG).length,
      longTermVerified: activeTopics.filter(
        (t) => t.mastery_confidence === MASTERY_CONFIDENCE.LONG_TERM_VERIFIED
      ).length,
      testsTaken: completedTests.length,
      avgTestScore,
      subjectProgress: subjects
        .filter((s) => !s.archived)
        .map((subj) => {
          const subjTopics = activeTopics.filter((t) => t.subject_id === subj.id);
          const subjTests = completedTests.filter(
            (t) => t.subject_id === subj.id && t.test_type === 'subject'
          );
          const subjAvg =
            subjTests.length > 0
              ? (
                  subjTests.reduce((acc, t) => acc + Number(t.percentage || 0), 0) /
                  subjTests.length
                ).toFixed(0)
              : null;

          const strongOrGood = subjTopics.filter(
            (t) =>
              t.current_strength === STRENGTH_LEVELS.STRONG ||
              t.current_strength === STRENGTH_LEVELS.GOOD
          ).length;

          return {
            subject: subj,
            total: subjTopics.length,
            strong: subjTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.STRONG)
              .length,
            good: subjTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.GOOD).length,
            weak: subjTopics.filter(
              (t) =>
                t.current_strength === STRENGTH_LEVELS.WEAK ||
                t.current_strength === STRENGTH_LEVELS.VERY_WEAK
            ).length,
            verified: subjTopics.filter(
              (t) => t.mastery_confidence === MASTERY_CONFIDENCE.LONG_TERM_VERIFIED
            ).length,
            pctReady: subjTopics.length > 0 ? Math.round((strongOrGood / subjTopics.length) * 100) : 0,
            subjAvg,
          };
        }),
    };
  }, [subjects, topics, tests]);

  return (
    <div className="app-shell">
      <main className="page-content">
        <header className="page-header">
          <p className="app-kicker">RETENTION OVERVIEW</p>
          <h1>Progress</h1>
          <p className="muted-text">
            Long-term mastery requires repeated strong tests across time.
          </p>
        </header>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="card muted-text">Calculating progress...</div>
        ) : (
          <>
            <section className="progress-grid">
              <div className="card stat-card">
                <span className="stat-label">Total Topics</span>
                <strong className="stat-big">{metrics.totalTopics}</strong>
              </div>
              <div className="card stat-card">
                <span className="stat-label">In Core 1–4–7</span>
                <strong className="stat-big">{metrics.inCore}</strong>
              </div>
              <div className="card stat-card">
                <span className="stat-label">Core Completed</span>
                <strong className="stat-big">{metrics.coreCompleted}</strong>
              </div>
              <div className="card stat-card">
                <span className="stat-label">Long-Term Verified</span>
                <strong className="stat-big">{metrics.longTermVerified}</strong>
              </div>
            </section>

            <section className="section-block">
              <h2 className="section-heading">STRENGTH BREAKDOWN</h2>
              <div className="stats-strip stats-strip-4">
                <div className="stat-box">
                  <span className="stat-label">Strong</span>
                  <strong className="stat-value">{metrics.strong}</strong>
                </div>
                <div className="stat-box">
                  <span className="stat-label">Good</span>
                  <strong className="stat-value">{metrics.good}</strong>
                </div>
                <div className="stat-box">
                  <span className="stat-label">Weak</span>
                  <strong className="stat-value">{metrics.weak}</strong>
                </div>
                <div className="stat-box">
                  <span className="stat-label">Very Weak</span>
                  <strong className="stat-value">{metrics.veryWeak}</strong>
                </div>
              </div>
            </section>

            <section className="section-block">
              <div className="section-header-row">
                <h2 className="section-heading">SELF-TESTS</h2>
                <Link to="/tests" className="btn-ghost-sm">
                  View Tests
                </Link>
              </div>
              <div className="stats-strip">
                <div className="stat-box">
                  <span className="stat-label">Tests Taken</span>
                  <strong className="stat-value">{metrics.testsTaken}</strong>
                </div>
                <div className="stat-box">
                  <span className="stat-label">Average Score</span>
                  <strong className="stat-value">
                    {metrics.avgTestScore !== null ? `${metrics.avgTestScore}%` : '—'}
                  </strong>
                </div>
              </div>
            </section>

            <section className="section-block">
              <h2 className="section-heading">SUBJECT-WISE PROGRESS</h2>
              {metrics.subjectProgress.length === 0 ? (
                <div className="card muted-text">Add subjects to view subject progress.</div>
              ) : (
                <div className="card-list">
                  {metrics.subjectProgress.map((sp) => (
                    <Link
                      key={sp.subject.id}
                      to={`/subjects/${sp.subject.id}`}
                      className="subject-card"
                    >
                      <div className="subject-card-top">
                        <h3 className="subject-card-name">{sp.subject.name}</h3>
                        <span className="muted-pill">
                          {sp.total} {sp.total === 1 ? 'topic' : 'topics'}
                        </span>
                      </div>
                      <div className="progress-bar-track" aria-hidden="true">
                        <div
                          className="progress-bar-fill"
                          style={{ width: `${sp.pctReady}%` }}
                        />
                      </div>
                      <div className="subject-strength-row">
                        <span>Strong {sp.strong}</span>
                        <span>Good {sp.good}</span>
                        <span>Weak/VW {sp.weak}</span>
                        <span>Verified {sp.verified}</span>
                      </div>
                      {sp.subjAvg !== null && (
                        <p className="muted-text" style={{ marginTop: '0.35rem' }}>
                          Subject test average: {sp.subjAvg}%
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
