import { useState } from 'react';
import { Link } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlannerData } from '../hooks/usePlannerData.js';
import { createSubject, setSubjectArchived } from '../services/subjects.js';

export default function SubjectsPage() {
  const { user } = useAuth();
  const { subjects, topics, loading, error, refreshAll } = usePlannerData();
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const activeSubjects = subjects.filter((s) => !s.archived);
  const archivedSubjects = subjects.filter((s) => s.archived);

  const getSubjectStats = (subjectId) => {
    const subjTopics = topics.filter((t) => t.subject_id === subjectId);
    return {
      total: subjTopics.length,
      strong: subjTopics.filter((t) => t.current_strength === 'strong').length,
      good: subjTopics.filter((t) => t.current_strength === 'good').length,
      weak: subjTopics.filter((t) => t.current_strength === 'weak').length,
      veryWeak: subjTopics.filter((t) => t.current_strength === 'very_weak').length,
    };
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!newName.trim()) return;

    setSubmitting(true);
    try {
      await createSubject(user.id, newName);
      setNewName('');
      await refreshAll();
    } catch (err) {
      setFormError(err.message || 'Could not create subject');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleArchive = async (subject) => {
    try {
      await setSubjectArchived(subject.id, !subject.archived);
      await refreshAll();
    } catch (err) {
      setFormError(err.message || 'Could not update subject');
    }
  };

  return (
    <div className="app-shell">
      <main className="page-content">
        <header className="page-header">
          <p className="app-kicker">CURRICULUM</p>
          <h1>Subjects</h1>
          <p className="muted-text">Add your GATE or exam subjects and track topic strength.</p>
        </header>

        <form onSubmit={handleCreate} className="card inline-subject-form">
          <input
            type="text"
            placeholder="New subject (e.g. DBMS, Algorithms, OS)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Adding...' : 'Add'}
          </button>
        </form>

        {(formError || error) && (
          <div className="alert alert-error">{formError || error}</div>
        )}

        {loading ? (
          <div className="card muted-text">Loading subjects...</div>
        ) : activeSubjects.length === 0 ? (
          <div className="card empty-card">
            <p className="empty-title">No subjects yet.</p>
            <p className="muted-text">
              Create your first subject above (for example: DBMS, Operating Systems,
              Computer Networks, Algorithms).
            </p>
          </div>
        ) : (
          <div className="card-list">
            {activeSubjects.map((subject) => {
              const stats = getSubjectStats(subject.id);
              return (
                <Link
                  key={subject.id}
                  to={`/subjects/${subject.id}`}
                  className="subject-card"
                >
                  <div className="subject-card-top">
                    <h2 className="subject-card-name">{subject.name}</h2>
                    <span className="muted-pill">
                      {stats.total} {stats.total === 1 ? 'Topic' : 'Topics'}
                    </span>
                  </div>
                  <div className="subject-strength-row">
                    <span>Strong {stats.strong}</span>
                    <span>Good {stats.good}</span>
                    <span>Weak {stats.weak}</span>
                    <span>Very Weak {stats.veryWeak}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {archivedSubjects.length > 0 && (
          <section className="section-block">
            <button
              type="button"
              className="btn-link"
              onClick={() => setShowArchived((prev) => !prev)}
            >
              {showArchived ? 'Hide' : 'Show'} Archived Subjects ({archivedSubjects.length})
            </button>
            {showArchived && (
              <div className="card-list" style={{ marginTop: '0.75rem' }}>
                {archivedSubjects.map((subject) => (
                  <div key={subject.id} className="card row-between">
                    <span>{subject.name}</span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleToggleArchive(subject)}
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
