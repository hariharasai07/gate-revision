import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import BottomNav from '../components/BottomNav.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { IMPORTANCE_LABELS, IMPORTANCE_LEVELS } from '../lib/constants.js';
import { formatCompactDate } from '../lib/dates.js';
import { createSubject, fetchSubjects } from '../services/subjects.js';
import { createTopic } from '../services/topics.js';

export default function AddLearningPage() {
  const { user, profile, today } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const topicInputRef = useRef(null);

  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState(searchParams.get('subjectId') || '');
  const [learnedDate, setLearnedDate] = useState(today);
  const [topicName, setTopicName] = useState('');
  const [importance, setImportance] = useState(IMPORTANCE_LEVELS.IMPORTANT);
  const [notes, setNotes] = useState('');

  // Inline quick subject creation
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [sessionCount, setSessionCount] = useState(0);

  useEffect(() => {
    setLearnedDate((prev) => prev || today);
  }, [today]);

  useEffect(() => {
    if (!user) return;
    fetchSubjects(user.id, { includeArchived: false })
      .then((list) => {
        setSubjects(list);
        if (!subjectId && list.length > 0) {
          setSubjectId(list[0].id);
        }
      })
      .catch((err) => setError(err.message));
  }, [user]);

  const handleCreateQuickSubject = async () => {
    if (!newSubjectName.trim()) return;
    setError('');
    try {
      const created = await createSubject(user.id, newSubjectName);
      setSubjects((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setSubjectId(created.id);
      setNewSubjectName('');
      setCreatingSubject(false);
    } catch (err) {
      setError(err.message || 'Could not create subject');
    }
  };

  const saveCurrentTopic = async () => {
    const result = await createTopic({
      subjectId,
      name: topicName,
      learnedDate,
      importance,
      notes,
      examDate: profile?.exam_date || null,
      today,
    });
    return result;
  };

  const handleSaveAndAddAnother = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');

    if (!subjectId) {
      setError('Please select or create a subject first.');
      return;
    }
    if (!topicName.trim()) {
      setError('Please enter a topic name.');
      return;
    }

    setSaving(true);
    try {
      const res = await saveCurrentTopic();
      const savedName = res?.topic?.name || topicName.trim();
      const r1Date = res?.revision?.scheduled_date;

      // Keep Subject, Learning Date, and Importance! Clear ONLY Topic Name & Notes.
      setTopicName('');
      setNotes('');
      setSessionCount((c) => c + 1);
      setStatusMessage(
        r1Date
          ? `Saved "${savedName}". Revision 1 scheduled for ${formatCompactDate(r1Date)}.`
          : `Saved "${savedName}".`
      );
      topicInputRef.current?.focus();
    } catch (err) {
      setError(err.message || 'Failed to save topic');
    } finally {
      setSaving(false);
    }
  };

  const handleDone = async () => {
    setError('');
    if (!topicName.trim()) {
      navigate('/home');
      return;
    }
    if (!subjectId) {
      setError('Please select or create a subject first.');
      return;
    }
    setSaving(true);
    try {
      await saveCurrentTopic();
      navigate('/home');
    } catch (err) {
      setError(err.message || 'Failed to save topic');
      setSaving(false);
    }
  };

  return (
    <div className="app-shell">
      <main className="page-content">
        <header className="page-header">
          <p className="app-kicker">DAILY CAPTURE</p>
          <h1>Add Today&apos;s Learning</h1>
          <p className="muted-text">
            Creates Revision 1 automatically from your Learning Date.
          </p>
        </header>

        <form onSubmit={handleSaveAndAddAnother} className="card stack-form">
          <div className="form-group">
            <div className="label-row">
              <label htmlFor="add-subject">Subject</label>
              <button
                type="button"
                className="btn-link"
                onClick={() => setCreatingSubject((prev) => !prev)}
              >
                {creatingSubject ? 'Cancel' : '+ New Subject'}
              </button>
            </div>

            {creatingSubject ? (
              <div className="inline-add-row">
                <input
                  type="text"
                  placeholder="e.g. DBMS, Operating Systems"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleCreateQuickSubject}
                >
                  Add
                </button>
              </div>
            ) : (
              <select
                id="add-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                required
              >
                {subjects.length === 0 ? (
                  <option value="">Create a subject first...</option>
                ) : (
                  subjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.name}
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="add-learned-date">Learning Date</label>
            <input
              id="add-learned-date"
              type="date"
              required
              max={today}
              value={learnedDate}
              onChange={(e) => setLearnedDate(e.target.value)}
            />
            <span className="field-hint">
              Defaults to today. Change if you learned this topic earlier.
            </span>
          </div>

          <div className="form-group">
            <label htmlFor="add-topic-name">Topic Name</label>
            <input
              ref={topicInputRef}
              id="add-topic-name"
              type="text"
              placeholder="e.g. Normalization"
              value={topicName}
              onChange={(e) => setTopicName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <span className="field-label">GATE Importance</span>
            <div className="pill-radio-group" role="radiogroup" aria-label="GATE Importance">
              {Object.values(IMPORTANCE_LEVELS).map((level) => (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={importance === level}
                  className={`pill-radio ${importance === level ? 'active' : ''}`}
                  onClick={() => setImportance(level)}
                >
                  {IMPORTANCE_LABELS[level]}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="add-notes">Revision Notes (Optional)</label>
            <textarea
              id="add-notes"
              rows={5}
              placeholder={`Definition:\n...\n\nImportant Concepts:\n• \n\nImportant Differences / Rules:\n• `}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {statusMessage && (
            <div className="alert alert-success">
              {statusMessage}
              {sessionCount > 1 && ` (${sessionCount} added in this session)`}
            </div>
          )}

          <div className="form-actions-stack">
            <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
              {saving ? 'Saving...' : 'SAVE & ADD ANOTHER'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-full"
              disabled={saving}
              onClick={handleDone}
            >
              {topicName.trim() ? 'SAVE & DONE' : 'DONE'}
            </button>
          </div>
        </form>
      </main>

      <BottomNav />
    </div>
  );
}
