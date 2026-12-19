import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import TopicCard from '../components/TopicCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlannerData } from '../hooks/usePlannerData.js';
import { STRENGTH_LEVELS } from '../lib/constants.js';
import { renameSubject, setSubjectArchived } from '../services/subjects.js';

export default function SubjectDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { today } = useAuth();
  const { subjects, topics, revisionTasks, tests, testTopics, loading, refreshAll } =
    usePlannerData();

  const [search, setSearch] = useState('');
  const [strengthFilter, setStrengthFilter] = useState('all');
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [actionError, setActionError] = useState('');

  const subject = subjects.find((s) => s.id === id);
  const subjectTopics = useMemo(
    () => topics.filter((t) => t.subject_id === id),
    [topics, id]
  );

  const pendingRevByTopic = useMemo(() => {
    const map = new Map();
    for (const r of revisionTasks) {
      if (r.status === 'pending' && !map.has(r.topic_id)) {
        map.set(r.topic_id, r);
      }
    }
    return map;
  }, [revisionTasks]);

  const plannedTestByTopic = useMemo(() => {
    const testById = new Map(tests.map((t) => [t.id, t]));
    const map = new Map();
    for (const tt of testTopics) {
      const t = testById.get(tt.test_id);
      if (t && t.status === 'planned') {
        const existing = map.get(tt.topic_id);
        if (!existing || t.planned_date < existing.planned_date) {
          map.set(tt.topic_id, t);
        }
      }
    }
    return map;
  }, [tests, testTopics]);

  const stats = useMemo(
    () => ({
      total: subjectTopics.length,
      strong: subjectTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.STRONG).length,
      good: subjectTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.GOOD).length,
      weak: subjectTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.WEAK).length,
      veryWeak: subjectTopics.filter((t) => t.current_strength === STRENGTH_LEVELS.VERY_WEAK)
        .length,
    }),
    [subjectTopics]
  );

  const filteredTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjectTopics.filter((t) => {
      if (strengthFilter !== 'all' && t.current_strength !== strengthFilter) return false;
      if (q && !t.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [subjectTopics, search, strengthFilter]);

  const handleRename = async (e) => {
    e.preventDefault();
    setActionError('');
    try {
      await renameSubject(id, nameInput);
      setEditingName(false);
      await refreshAll();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleArchive = async () => {
    setActionError('');
    try {
      await setSubjectArchived(id, !subject.archived);
      await refreshAll();
      if (!subject.archived) navigate('/subjects');
    } catch (err) {
      setActionError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="card muted-text">Loading subject...</div>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="app-shell">
        <main className="page-content">
          <div className="card">
            <p>Subject not found.</p>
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
          <Link to="/subjects" className="btn-link">
            ← Subjects
          </Link>
          <div className="row-gap-sm">
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => {
                setNameInput(subject.name);
                setEditingName((prev) => !prev);
              }}
            >
              Rename
            </button>
            <button type="button" className="btn-ghost-sm" onClick={handleArchive}>
              {subject.archived ? 'Restore' : 'Archive'}
            </button>
          </div>
        </div>

        {editingName ? (
          <form onSubmit={handleRename} className="card inline-subject-form">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary">
              Save
            </button>
          </form>
        ) : (
          <header className="page-header">
            <h1>{subject.name}</h1>
            <p className="muted-text">
              {stats.total} {stats.total === 1 ? 'Topic' : 'Topics'}
            </p>
          </header>
        )}

        {actionError && <div className="alert alert-error">{actionError}</div>}

        <section className="stats-strip stats-strip-4">
          <div className="stat-box">
            <span className="stat-label">Strong</span>
            <strong className="stat-value">{stats.strong}</strong>
          </div>
          <div className="stat-box">
            <span className="stat-label">Good</span>
            <strong className="stat-value">{stats.good}</strong>
          </div>
          <div className="stat-box">
            <span className="stat-label">Weak</span>
            <strong className="stat-value">{stats.weak}</strong>
          </div>
          <div className="stat-box">
            <span className="stat-label">Very Weak</span>
            <strong className="stat-value">{stats.veryWeak}</strong>
          </div>
        </section>

        <section className="section-block">
          <input
            type="search"
            placeholder="Search topics in this subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="search-input"
          />

          <div className="filter-chips">
            {[
              ['all', 'All'],
              [STRENGTH_LEVELS.VERY_WEAK, 'Very Weak'],
              [STRENGTH_LEVELS.WEAK, 'Weak'],
              [STRENGTH_LEVELS.GOOD, 'Good'],
              [STRENGTH_LEVELS.STRONG, 'Strong'],
              [STRENGTH_LEVELS.UNASSESSED, 'Core'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`filter-chip ${strengthFilter === val ? 'active' : ''}`}
                onClick={() => setStrengthFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="section-block">
          {filteredTopics.length === 0 ? (
            <div className="card empty-card">
              <p className="muted-text">No matching topics in {subject.name}.</p>
            </div>
          ) : (
            <div className="card-list">
              {filteredTopics.map((topic) => (
                <TopicCard
                  key={topic.id}
                  topic={topic}
                  nextRevision={pendingRevByTopic.get(topic.id)}
                  nextTest={plannedTestByTopic.get(topic.id)}
                  today={today}
                />
              ))}
            </div>
          )}
        </section>

        <Link to={`/add?subjectId=${subject.id}`} className="btn btn-primary btn-full">
          + ADD TOPIC TO {subject.name.toUpperCase()}
        </Link>
      </main>

      <BottomNav />
    </div>
  );
}
