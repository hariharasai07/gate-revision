import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { generateTodayPlan } from '../lib/priority.js';
import { fetchSubjects } from '../services/subjects.js';
import { fetchTopics } from '../services/topics.js';
import { fetchRevisionTasks } from '../services/revisions.js';
import { fetchTests, fetchTestTopics } from '../services/tests.js';

export function usePlannerData() {
  const { user, profile, today } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const [revisionTasks, setRevisionTasks] = useState([]);
  const [tests, setTests] = useState([]);
  const [testTopics, setTestTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshAll = useCallback(async () => {
    if (!user) {
      setSubjects([]);
      setTopics([]);
      setRevisionTasks([]);
      setTests([]);
      setTestTopics([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [subj, tops, revs, tsts, tt] = await Promise.all([
        fetchSubjects(user.id, { includeArchived: true }),
        fetchTopics(user.id),
        fetchRevisionTasks(user.id),
        fetchTests(user.id),
        fetchTestTopics(user.id),
      ]);
      setSubjects(subj);
      setTopics(tops);
      setRevisionTasks(revs);
      setTests(tsts);
      setTestTopics(tt);
    } catch (err) {
      setError(err.message || 'Failed to load planner data');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const todayPlan = useMemo(
    () =>
      generateTodayPlan({
        topics,
        subjects,
        revisionTasks,
        tests,
        testTopics,
        today,
        examDate: profile?.exam_date || null,
        dailyPlanLimit: profile?.daily_plan_limit || null,
      }),
    [topics, subjects, revisionTasks, tests, testTopics, today, profile]
  );

  return {
    subjects,
    topics,
    revisionTasks,
    tests,
    testTopics,
    todayPlan,
    loading,
    error,
    refreshAll,
  };
}
