import {
  EXAM_PROXIMITY_RULES,
  IMPORTANCE_WEIGHTS,
  MASTERY_CONFIDENCE,
  MEMORY_NEED_WEIGHTS,
  STRENGTH_LEVELS,
} from './constants.js';
import { diffDays } from './dates.js';

/**
 * Compute internal exam boost when GATE is approaching.
 * Never displayed as a raw score to the user.
 */
export function getExamBoost(importance, currentStrength, daysToExam) {
  if (daysToExam === null || daysToExam === undefined) return 0;
  if (daysToExam <= 0) return 0;

  let baseBoost = 0;
  if (daysToExam <= EXAM_PROXIMITY_RULES.FINAL_MODE_DAYS) {
    baseBoost = EXAM_PROXIMITY_RULES.FINAL_MODE_BOOST;
    // Extra priority for Very Important + Weak/Very Weak in final revision mode
    if (
      importance === 'very_important' &&
      (currentStrength === STRENGTH_LEVELS.WEAK ||
        currentStrength === STRENGTH_LEVELS.VERY_WEAK)
    ) {
      baseBoost += 4;
    }
  } else if (daysToExam <= EXAM_PROXIMITY_RULES.NEAR_MODE_DAYS) {
    baseBoost = EXAM_PROXIMITY_RULES.NEAR_MODE_BOOST;
  } else if (daysToExam <= EXAM_PROXIMITY_RULES.MEDIUM_MODE_DAYS) {
    baseBoost = EXAM_PROXIMITY_RULES.MEDIUM_MODE_BOOST;
  }
  return baseBoost;
}

/**
 * Internal urgency formula:
 * urgency = (importance * 3) + (memoryNeed * 4) + min(daysPending, 7) + examBoost
 */
export function calculateUrgency({
  importance = 'normal',
  currentStrength = STRENGTH_LEVELS.UNASSESSED,
  masteryConfidence = MASTERY_CONFIDENCE.UNVERIFIED,
  daysPending = 0,
  daysToExam = null,
  isTest = false,
}) {
  const importanceWeight = IMPORTANCE_WEIGHTS[importance] ?? 1;

  const isLongTermStrong =
    currentStrength === STRENGTH_LEVELS.STRONG &&
    masteryConfidence === MASTERY_CONFIDENCE.LONG_TERM_VERIFIED;

  const memoryNeed = isLongTermStrong
    ? MEMORY_NEED_WEIGHTS.LONG_TERM_STRONG
    : (MEMORY_NEED_WEIGHTS[currentStrength] ?? 2);

  const cappedPending = Math.min(Math.max(daysPending, 0), 7);
  const examBoost = getExamBoost(importance, currentStrength, daysToExam);
  // Slight nudge so due tests surface prominently alongside revisions of equal need
  const testNudge = isTest ? 1 : 0;

  return importanceWeight * 3 + memoryNeed * 4 + cappedPending + examBoost + testNudge;
}

/**
 * Generate the complete Today's Plan, stats, today's learning summary, and upcoming preview.
 */
export function generateTodayPlan({
  topics = [],
  subjects = [],
  revisionTasks = [],
  tests = [],
  testTopics = [],
  today,
  examDate = null,
  dailyPlanLimit = null,
}) {
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const daysToExam = examDate ? diffDays(examDate, today) : null;

  // Map testId -> linked topics
  const topicsByTestId = new Map();
  for (const tt of testTopics) {
    if (!topicsByTestId.has(tt.test_id)) {
      topicsByTestId.set(tt.test_id, []);
    }
    const topic = topicById.get(tt.topic_id);
    if (topic) {
      topicsByTestId.get(tt.test_id).push(topic);
    }
  }

  const dueRevisions = revisionTasks
    .filter((task) => task.status === 'pending' && task.scheduled_date <= today)
    .map((task) => {
      const topic = topicById.get(task.topic_id);
      if (!topic) return null;
      const subject = subjectById.get(topic.subject_id);
      if (subject?.archived) return null;

      const daysPending = diffDays(today, task.scheduled_date);
      const urgency = calculateUrgency({
        importance: topic.importance,
        currentStrength: topic.current_strength,
        masteryConfidence: topic.mastery_confidence,
        daysPending,
        daysToExam,
        isTest: false,
      });

      return {
        kind: 'revision',
        id: task.id,
        dueDate: task.scheduled_date,
        daysPending,
        urgency,
        task,
        topic,
        subject,
      };
    })
    .filter(Boolean);

  const dueTests = tests
    .filter((test) => test.status === 'planned' && test.planned_date <= today)
    .map((test) => {
      const linkedTopics = topicsByTestId.get(test.id) || [];
      const primaryTopic = linkedTopics[0] || null;
      const subject =
        subjectById.get(test.subject_id) ||
        (primaryTopic ? subjectById.get(primaryTopic.subject_id) : null);

      if (subject?.archived) return null;

      const daysPending = diffDays(today, test.planned_date);
      let maxUrgency = calculateUrgency({
        importance: primaryTopic?.importance || 'important',
        currentStrength: primaryTopic?.current_strength || STRENGTH_LEVELS.UNASSESSED,
        masteryConfidence: primaryTopic?.mastery_confidence || MASTERY_CONFIDENCE.UNVERIFIED,
        daysPending,
        daysToExam,
        isTest: true,
      });

      for (const lt of linkedTopics) {
        const u = calculateUrgency({
          importance: lt.importance,
          currentStrength: lt.current_strength,
          masteryConfidence: lt.mastery_confidence,
          daysPending,
          daysToExam,
          isTest: true,
        });
        if (u > maxUrgency) maxUrgency = u;
      }

      return {
        kind: 'test',
        id: test.id,
        dueDate: test.planned_date,
        daysPending,
        urgency: maxUrgency,
        test,
        linkedTopics,
        subject,
      };
    })
    .filter(Boolean);

  const allDueItems = [...dueRevisions, ...dueTests].sort((a, b) => {
    if (b.urgency !== a.urgency) return b.urgency - a.urgency;
    if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    const nameA = a.kind === 'revision' ? a.topic.name : a.test.name;
    const nameB = b.kind === 'revision' ? b.topic.name : b.test.name;
    return nameA.localeCompare(nameB);
  });

  const limit = dailyPlanLimit && dailyPlanLimit > 0 ? dailyPlanLimit : null;
  const primaryItems = limit ? allDueItems.slice(0, limit) : allDueItems;
  const overflowItems = limit ? allDueItems.slice(limit) : [];

  const completedRevisionsToday = revisionTasks.filter(
    (t) => t.status === 'completed' && t.completed_date === today
  ).length;
  const completedTestsToday = tests.filter(
    (t) => t.status === 'completed' && t.completed_date === today
  ).length;

  // Today's Learning grouped by subject
  const todayTopics = topics.filter((t) => {
    if (t.learned_date !== today) return false;
    const subject = subjectById.get(t.subject_id);
    return !subject?.archived;
  });

  const learningBySubjectMap = new Map();
  for (const topic of todayTopics) {
    const subject = subjectById.get(topic.subject_id);
    const subjName = subject?.name || 'Subject';
    if (!learningBySubjectMap.has(topic.subject_id)) {
      learningBySubjectMap.set(topic.subject_id, {
        subjectId: topic.subject_id,
        subjectName: subjName,
        topics: [],
      });
    }
    learningBySubjectMap.get(topic.subject_id).topics.push(topic);
  }

  // Upcoming summary (> today, next few scheduled dates)
  const upcomingMap = new Map();
  for (const task of revisionTasks) {
    if (task.status === 'pending' && task.scheduled_date > today) {
      const topic = topicById.get(task.topic_id);
      const subject = topic ? subjectById.get(topic.subject_id) : null;
      if (subject?.archived) continue;
      if (!upcomingMap.has(task.scheduled_date)) {
        upcomingMap.set(task.scheduled_date, { date: task.scheduled_date, revisions: 0, tests: 0 });
      }
      upcomingMap.get(task.scheduled_date).revisions += 1;
    }
  }
  for (const test of tests) {
    if (test.status === 'planned' && test.planned_date > today) {
      const subject = test.subject_id ? subjectById.get(test.subject_id) : null;
      if (subject?.archived) continue;
      if (!upcomingMap.has(test.planned_date)) {
        upcomingMap.set(test.planned_date, { date: test.planned_date, revisions: 0, tests: 0 });
      }
      upcomingMap.get(test.planned_date).tests += 1;
    }
  }

  const upcomingDates = [...upcomingMap.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  return {
    stats: {
      revisionsCount: dueRevisions.length,
      testsCount: dueTests.length,
      completedCount: completedRevisionsToday + completedTestsToday,
    },
    primaryItems,
    overflowItems,
    totalDueCount: allDueItems.length,
    todayLearningCount: todayTopics.length,
    todayLearningBySubject: [...learningBySubjectMap.values()],
    upcomingDates,
    daysToExam,
  };
}
