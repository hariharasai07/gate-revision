import { supabase } from '../lib/supabase.js';
import { calculateMastery, computeTestPercentage } from '../lib/mastery.js';
import { evaluateTestAdaptiveUpdates } from '../lib/scheduler.js';

export async function fetchTests(userId) {
  const { data, error } = await supabase
    .from('tests')
    .select('*')
    .eq('user_id', userId)
    .neq('status', 'cancelled')
    .order('planned_date', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function fetchTestTopics(userId) {
  const { data, error } = await supabase
    .from('test_topics')
    .select('*')
    .eq('user_id', userId);

  if (error) throw error;
  return data || [];
}

export async function createPlannedTest({
  userId,
  name,
  testType,
  subjectId = null,
  plannedDate,
  topicIds = [],
}) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Test name is required');

  const { data: test, error } = await supabase
    .from('tests')
    .insert({
      user_id: userId,
      name: trimmed,
      test_type: testType,
      subject_id: subjectId || null,
      source: 'user_created',
      planned_date: plannedDate,
      status: 'planned',
    })
    .select()
    .single();

  if (error) throw error;

  if (topicIds.length > 0) {
    const rows = topicIds.map((topicId) => ({
      user_id: userId,
      test_id: test.id,
      topic_id: topicId,
    }));
    const { error: ttError } = await supabase.from('test_topics').insert(rows);
    if (ttError) throw ttError;
  }

  return test;
}

export async function deletePlannedTest(testId) {
  const { error } = await supabase.from('tests').delete().eq('id', testId);
  if (error) throw error;
}

/**
 * Build chronological topic-level evidence map from completed tests + test_topics.
 * Excludes the current testId if re-recording or completing an existing row.
 */
export function buildTopicEvidenceMap(tests, testTopics, excludeTestId = null) {
  const testById = new Map(tests.map((t) => [t.id, t]));
  const evidenceMap = new Map();

  for (const tt of testTopics) {
    if (excludeTestId && tt.test_id === excludeTestId) continue;
    if (tt.percentage === null || tt.percentage === undefined) continue;

    const parentTest = testById.get(tt.test_id);
    if (!parentTest || parentTest.status !== 'completed') continue;

    const date = parentTest.completed_date || parentTest.planned_date;
    if (!evidenceMap.has(tt.topic_id)) {
      evidenceMap.set(tt.topic_id, []);
    }
    evidenceMap.get(tt.topic_id).push({
      date,
      percentage: Number(tt.percentage),
    });
  }

  return evidenceMap;
}

export async function submitTestResult({
  testId = null,
  name,
  testType,
  subjectId = null,
  source = 'user_created',
  plannedDate,
  completedDate,
  maximumMarks,
  obtainedMarks,
  totalQuestions = null,
  correct = null,
  wrong = null,
  skipped = null,
  topicEntries = [],
  topicsById = new Map(),
  allTests = [],
  allTestTopics = [],
  examDate = null,
}) {
  const overallPercentage = computeTestPercentage(obtainedMarks, maximumMarks);
  const existingTopicEvidenceMap = buildTopicEvidenceMap(allTests, allTestTopics, testId);

  const normalizedEntries = topicEntries.map((entry) => {
    const hasTopicMarks =
      entry.maximum_marks !== '' &&
      entry.maximum_marks !== null &&
      entry.maximum_marks !== undefined &&
      entry.obtained_marks !== '' &&
      entry.obtained_marks !== null &&
      entry.obtained_marks !== undefined;

    let pct = null;
    if (hasTopicMarks) {
      pct = computeTestPercentage(entry.obtained_marks, entry.maximum_marks);
    }

    return {
      topic_id: entry.topic_id,
      maximum_marks: hasTopicMarks ? Number(entry.maximum_marks) : null,
      obtained_marks: hasTopicMarks ? Number(entry.obtained_marks) : null,
      percentage: pct,
      total_questions: entry.total_questions ? Number(entry.total_questions) : null,
      correct: entry.correct !== '' && entry.correct !== null && entry.correct !== undefined ? Number(entry.correct) : null,
      wrong: entry.wrong !== '' && entry.wrong !== null && entry.wrong !== undefined ? Number(entry.wrong) : null,
      skipped: entry.skipped !== '' && entry.skipped !== null && entry.skipped !== undefined ? Number(entry.skipped) : null,
    };
  });

  const { topicResults, topicSchedules } = evaluateTestAdaptiveUpdates({
    testType,
    completedDate,
    overallPercentage,
    overallMarks: {
      maximum_marks: Number(maximumMarks),
      obtained_marks: Number(obtainedMarks),
    },
    topicEntries: normalizedEntries,
    topicsById,
    existingTopicEvidenceMap,
    examDate,
    calculateMasteryFn: calculateMastery,
  });

  const testPayload = {
    name: name.trim(),
    test_type: testType,
    subject_id: subjectId || null,
    source,
    planned_date: plannedDate || completedDate,
    completed_date: completedDate,
    maximum_marks: Number(maximumMarks),
    obtained_marks: Number(obtainedMarks),
    percentage: overallPercentage,
    total_questions: totalQuestions ? Number(totalQuestions) : null,
    correct: correct !== '' && correct !== null && correct !== undefined ? Number(correct) : null,
    wrong: wrong !== '' && wrong !== null && wrong !== undefined ? Number(wrong) : null,
    skipped: skipped !== '' && skipped !== null && skipped !== undefined ? Number(skipped) : null,
  };

  const { data, error } = await supabase.rpc('record_test_result_tx', {
    p_test_id: testId,
    p_test_payload: testPayload,
    p_topic_results: topicResults,
    p_topic_schedules: topicSchedules,
  });

  if (error) throw error;
  return { test: data, topicResults, topicSchedules };
}
