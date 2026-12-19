import { useEffect, useState } from 'react';
import BottomNav from '../components/BottomNav.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getBrowserTimezone } from '../lib/dates.js';
import { exportUserData } from '../services/profile.js';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
];

export default function SettingsPage() {
  const { user, profile, saveProfile, signOut } = useAuth();
  const browserTz = getBrowserTimezone();

  const [examName, setExamName] = useState(profile?.exam_name || 'GATE');
  const [examDate, setExamDate] = useState(profile?.exam_date || '');
  const [timezone, setTimezone] = useState(profile?.timezone || browserTz);
  const [dailyPlanLimit, setDailyPlanLimit] = useState(
    profile?.daily_plan_limit ? String(profile.daily_plan_limit) : ''
  );

  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setExamName(profile.exam_name || 'GATE');
    setExamDate(profile.exam_date || '');
    setTimezone(profile.timezone || browserTz);
    setDailyPlanLimit(profile.daily_plan_limit ? String(profile.daily_plan_limit) : '');
  }, [profile, browserTz]);

  const timezoneOptions = Array.from(new Set([timezone, browserTz, ...COMMON_TIMEZONES].filter(Boolean)));

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await saveProfile({
        exam_name: examName.trim() || 'GATE',
        exam_date: examDate || null,
        timezone: timezone.trim() || 'Asia/Kolkata',
        daily_plan_limit: dailyPlanLimit ? Number(dailyPlanLimit) : null,
      });
      setMessage('Settings saved.');
    } catch (err) {
      setError(err.message || 'Could not save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setError('');
    try {
      const payload = await exportUserData(user.id);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gate-revision-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="app-shell">
      <main className="page-content">
        <header className="page-header">
          <p className="app-kicker">PREFERENCES</p>
          <h1>Settings</h1>
        </header>

        <form onSubmit={handleSave} className="stack-form">
          <section className="card stack-form">
            <h2 className="section-heading">TARGET EXAM</h2>
            <div className="form-group">
              <label htmlFor="set-exam-name">Exam Name</label>
              <input
                id="set-exam-name"
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="set-exam-date">GATE Exam Date</label>
              <input
                id="set-exam-date"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
              <span className="field-hint">
                Prevents scheduling revisions after your exam and adjusts urgency as exam
                approaches.
              </span>
            </div>
          </section>

          <section className="card stack-form">
            <h2 className="section-heading">DATE SETTINGS</h2>
            <div className="form-group">
              <label htmlFor="set-tz">Timezone</label>
              <select
                id="set-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <span className="field-hint">
                Used to determine your exact local calendar date for Today&apos;s Plan.
              </span>
            </div>
          </section>

          <section className="card stack-form">
            <h2 className="section-heading">STUDY SETTINGS</h2>
            <div className="form-group">
              <label htmlFor="set-limit">Daily Plan Display Limit (Optional)</label>
              <input
                id="set-limit"
                type="number"
                min="1"
                max="50"
                placeholder="Show all due tasks"
                value={dailyPlanLimit}
                onChange={(e) => setDailyPlanLimit(e.target.value)}
              />
              <span className="field-hint">
                Shows the highest-priority tasks first; remaining items stay accessible.
              </span>
            </div>
          </section>

          {message && <div className="alert alert-success">{message}</div>}
          {error && <div className="alert alert-error">{error}</div>}

          <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>

        <section className="card stack-sm" style={{ marginTop: '1rem' }}>
          <h2 className="section-heading">ACCOUNT &amp; DATA</h2>
          <p className="muted-text">Signed in as: {user?.email}</p>
          <div className="row-gap-sm">
            <button
              type="button"
              className="btn btn-outline"
              style={{ flex: 1 }}
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? 'Exporting...' : 'Export Data (JSON)'}
            </button>
            <button
              type="button"
              className="btn btn-danger-outline"
              style={{ flex: 1 }}
              onClick={signOut}
            >
              Sign Out
            </button>
          </div>
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
