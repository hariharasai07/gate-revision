import {
  ADAPTIVE_INTERVALS,
  CORE_STAGE_INTERVALS,
  EXAM_PROXIMITY_RULES,
  FIRST_TEST_AFTER_CORE_DAYS,
  MASTERY_CONFIDENCE,
  POST_CORE_FEEDBACK_RULES,
  REINFORCEMENT_INTERVAL_DAYS,
  STRENGTH_LEVELS,
} from './constants.js';
import { addDaysToDate, diffDays } from './dates.js';

/**
 * Clamp a candidate scheduled date so we never schedule meaningful GATE tasks
 * after the user's configured exam date.
 * Returns null if the exam date has already been reached or passed on referenceDate.
 */
export function applyExamDateLimit(candidateDate, examDate, referenceDate) {
  if (!candidateDate) return null;
  if (!examDate) return candidateDate;

  const daysRemainingFromRef = diffDays(examDate, referenceDate);
  if (daysRemainingFromRef <= 0) {
    // Exam day reached or passed: do not schedule post-exam GATE tasks
    return null;
  }

  if (diffDays(candidateDate, examDate) > 0) {
    return examDate;
  }
  return candidateDate;
}

/**
 * Apply exam-proximity interval compression when the GATE exam is approaching.
 */
export function compressIntervalForExam(intervalDays, referenceDate, examDate, kind = 'revision') {
  if (!examDate) return intervalDays;
  const daysRemaining = diffDays(examDate, referenceDate);
  if (daysRemaining <= 0) return 0;

  if (daysRemaining <= EXAM_PROXIMITY_RULES.FINAL_MODE_DAYS) {
    const cap =
      kind === 'test'
        ? EXAM_PROXIMITY_RULES.FINAL_MODE_MAX_TEST_DAYS
        : EXAM_PROXIMITY_RULES.FINAL_MODE_MAX_REV_DAYS;
    return Math.min(intervalDays, cap);
  }
  if (daysRemaining <= EXAM_PROXIMITY_RULES.NEAR_MODE_DAYS) {
    const cap =
      kind === 'test'
        ? EXAM_PROXIMITY_RULES.NEAR_MODE_MAX_TEST_DAYS
        : EXAM_PROXIMITY_RULES.NEAR_MODE_MAX_REV_DAYS;
    return Math.min(intervalDays, cap);
  }
  if (daysRemaining <= EXAM_PROXIMITY_RULES.MEDIUM_MODE_DAYS) {
    const cap =
      kind === 'test'
        ? EXAM_PROXIMITY_RULES.MEDIUM_MODE_MAX_TEST_DAYS
        : EXAM_PROXIMITY_RULES.MEDIUM_MODE_MAX_REV_DAYS;
    return Math.min(intervalDays, cap);
  }
  return intervalDays;
}

/**
 * Compute Revision 1 scheduled date from learned_date (NOT created_at).
 */
export function createInitialRevision(learnedDate, examDate = null, referenceDate = learnedDate) {
  const rawDate = addDaysToDate(learnedDate, CORE_STAGE_INTERVALS[1]);
  const scheduledDate = applyExamDateLimit(rawDate, examDate, referenceDate);
  if (!scheduledDate) return null;
  return {
    revision_type: 'core',
    core_stage: 1,
    target_core_stage: null,
    scheduled_date: scheduledDate,
  };
}

/**
 * Compute next core revision (R2 or R3) strictly from actualCompletionDate.
 */
export function scheduleNextCoreRevision(completedStage, actualCompletionDate, examDate = null) {
  const nextStage = completedStage + 1;
  if (nextStage !== 2 && nextStage !== 3) {
    return null;
  }
  const interval = CORE_STAGE_INTERVALS[nextStage];
  const rawDate = addDaysToDate(actualCompletionDate, interval);
  const scheduledDate = applyExamDateLimit(rawDate, examDate, actualCompletionDate);
  if (!scheduledDate) return null;

  return {
    revision_type: 'core',
    core_stage: nextStage,
    target_core_stage: null,
    scheduled_date: scheduledDate,
  };
}

/**
 * Create a reinforcement revision ~1 day after a "Forgot" attempt.
 */
export function createReinforcement(actualCompletionDate, targetCoreStage = null, examDate = null) {
  const rawDate = addDaysToDate(actualCompletionDate, REINFORCEMENT_INTERVAL_DAYS);
  const scheduledDate = applyExamDateLimit(rawDate, examDate, actualCompletionDate);
  if (!scheduledDate) return null;

  return {
    revision_type: 'reinforcement',
    core_stage: null,
    target_core_stage: targetCoreStage,
    scheduled_date: scheduledDate,
  };
}

/**
 * Schedule adaptive revision interval based on current strength & mastery confidence.
 */
export function scheduleAdaptiveRevision(
  currentStrength,
  masteryConfidence,
  referenceDate,
  examDate = null
) {
  const isLongTermStrong =
    currentStrength === STRENGTH_LEVELS.STRONG &&
    masteryConfidence === MASTERY_CONFIDENCE.LONG_TERM_VERIFIED;

  const baseDays = isLongTermStrong
    ? ADAPTIVE_INTERVALS.LONG_TERM_MAINTENANCE.revisionDays
    : (ADAPTIVE_INTERVALS[currentStrength] || ADAPTIVE_INTERVALS.unassessed).revisionDays;

  const effectiveDays = compressIntervalForExam(baseDays, referenceDate, examDate, 'revision');
  if (effectiveDays <= 0) return null;

  const rawDate = addDaysToDate(referenceDate, effectiveDays);
  return applyExamDateLimit(rawDate, examDate, referenceDate);
}

/**
 * Schedule adaptive next self-test date based on current strength & mastery confidence.
 */
export function scheduleAdaptiveTest(
  currentStrength,
  masteryConfidence,
  referenceDate,
  examDate = null
) {
  const isLongTermStrong =
    currentStrength === STRENGTH_LEVELS.STRONG &&
    masteryConfidence === MASTERY_CONFIDENCE.LONG_TERM_VERIFIED;

  const baseDays = isLongTermStrong
    ? ADAPTIVE_INTERVALS.LONG_TERM_MAINTENANCE.testDays
    : (ADAPTIVE_INTERVALS[currentStrength] || ADAPTIVE_INTERVALS.unassessed).testDays;

  const effectiveDays = compressIntervalForExam(baseDays, referenceDate, examDate, 'test');
  if (effectiveDays <= 0) return null;

  const rawDate = addDaysToDate(referenceDate, effectiveDays);
  return applyExamDateLimit(rawDate, examDate, referenceDate);
}

/**
 * Complete a pending revision task and determine exact state transitions:
 * - Forgot -> needs_reinforcement, create reinforcement tomorrow, lock next core stage.
 * - Partly / Remembered Well:
 *   - Core stage 1 or 2 -> advance to next core stage from actualCompletionDate.
 *   - Core stage 3 -> mark core_cycle_completed = true, schedule first delayed self-test.
 *   - Reinforcement (with target_core_stage) -> treat blocked core stage as passed:
 *     - target 1 or 2 -> schedule stage 2 or 3 from actualCompletionDate
 *     - target 3 -> mark core_cycle_completed = true, schedule first delayed self-test
 *     - post-core reinforcement (target null) -> schedule adaptive long_term revision + bring test closer
 *   - Long-term revision -> schedule next adaptive long_term revision (respecting Partly/Remembered Well).
 */
export function completeRevision({
  task,
  topic,
  memoryRating,
  actualCompletionDate,
  examDate = null,
  existingPlannedTestDate = null,
}) {
  if (!task || !topic) {
    throw new Error('Task and topic are required to complete a revision');
  }

  // FORGOT branch
  if (memoryRating === 'forgot') {
    const blockedCoreStage =
      task.revision_type === 'core'
        ? task.core_stage
        : task.revision_type === 'reinforcement'
          ? task.target_core_stage
          : null;

    const nextRevision = createReinforcement(
      actualCompletionDate,
      blockedCoreStage,
      examDate
    );

    let shortenTestTo = null;
    if (task.revision_type === 'long_term' && existingPlannedTestDate) {
      const candidate = applyExamDateLimit(
        addDaysToDate(actualCompletionDate, POST_CORE_FEEDBACK_RULES.FORGOT_TEST_MAX_DAYS),
        examDate,
        actualCompletionDate
      );
      if (candidate && diffDays(existingPlannedTestDate, candidate) > 0) {
        shortenTestTo = candidate;
      }
    }

    return {
      outcome: 'needs_reinforcement',
      coreCycleCompleted: Boolean(topic.core_cycle_completed),
      needsRefresh: task.revision_type === 'long_term' ? true : Boolean(topic.needs_refresh),
      nextRevision,
      nextTest: null,
      shortenTestTo,
    };
  }

  // PASSED branch: 'partly' or 'remembered_well'
  const effectiveCoreStage =
    task.revision_type === 'core'
      ? task.core_stage
      : task.revision_type === 'reinforcement'
        ? task.target_core_stage
        : null;

  // Still inside 1-4-7 core cycle (either direct core stage or reinforcement unlocking a core stage)
  if (effectiveCoreStage === 1 || effectiveCoreStage === 2) {
    const nextRevision = scheduleNextCoreRevision(
      effectiveCoreStage,
      actualCompletionDate,
      examDate
    );
    return {
      outcome: 'passed',
      coreCycleCompleted: false,
      needsRefresh: false,
      nextRevision,
      nextTest: null,
      shortenTestTo: null,
    };
  }

  if (effectiveCoreStage === 3) {
    const rawFirstTestDate = addDaysToDate(actualCompletionDate, FIRST_TEST_AFTER_CORE_DAYS);
    const compressedDays = compressIntervalForExam(
      FIRST_TEST_AFTER_CORE_DAYS,
      actualCompletionDate,
      examDate,
      'test'
    );
    const testDate =
      compressedDays > 0
        ? applyExamDateLimit(
            addDaysToDate(actualCompletionDate, compressedDays),
            examDate,
            actualCompletionDate
          ) || applyExamDateLimit(rawFirstTestDate, examDate, actualCompletionDate)
        : null;

    return {
      outcome: 'passed',
      coreCycleCompleted: true,
      needsRefresh: false,
      nextRevision: null,
      nextTest: testDate
        ? {
            name: `${topic.name} Topic Test`,
            planned_date: testDate,
          }
        : null,
      shortenTestTo: null,
    };
  }

  // Post-core (long-term revision or post-core reinforcement)
  let nextRevisionDate = scheduleAdaptiveRevision(
    topic.current_strength,
    topic.mastery_confidence,
    actualCompletionDate,
    examDate
  );

  let shortenTestTo = null;
  if (memoryRating === 'partly' && nextRevisionDate) {
    const maxPartlyRev = applyExamDateLimit(
      addDaysToDate(actualCompletionDate, POST_CORE_FEEDBACK_RULES.PARTLY_REVISION_MAX_DAYS),
      examDate,
      actualCompletionDate
    );
    if (maxPartlyRev && diffDays(nextRevisionDate, maxPartlyRev) > 0) {
      nextRevisionDate = maxPartlyRev;
    }

    if (existingPlannedTestDate) {
      const remaining = diffDays(existingPlannedTestDate, actualCompletionDate);
      if (remaining > 2) {
        const shortenedDays = Math.max(
          2,
          Math.round(remaining * POST_CORE_FEEDBACK_RULES.PARTLY_TEST_SHORTEN_FACTOR)
        );
        const candidate = applyExamDateLimit(
          addDaysToDate(actualCompletionDate, shortenedDays),
          examDate,
          actualCompletionDate
        );
        if (candidate && diffDays(existingPlannedTestDate, candidate) > 0) {
          shortenTestTo = candidate;
        }
      }
    }
  }

  return {
    outcome: 'passed',
    coreCycleCompleted: true,
    needsRefresh: memoryRating === 'remembered_well' ? false : Boolean(topic.needs_refresh),
    nextRevision: nextRevisionDate
      ? {
          revision_type: 'long_term',
          core_stage: null,
          target_core_stage: null,
          scheduled_date: nextRevisionDate,
        }
      : null,
    nextTest: null,
    shortenTestTo,
  };
}

/**
 * Compute adaptive mastery & schedule updates from a completed test.
 * Strictly follows Section 25: only updates individual topic mastery when
 * topic-level evidence exists (never applies overall subject/mixed/mock score blindly).
 */
export function evaluateTestAdaptiveUpdates({
  testType,
  completedDate,
  overallPercentage,
  overallMarks,
  topicEntries = [],
  topicsById = new Map(),
  existingTopicEvidenceMap = new Map(),
  examDate = null,
  calculateMasteryFn,
}) {
  const topicResults = [];
  const topicSchedules = [];

  for (const entry of topicEntries) {
    const topic = topicsById.get(entry.topic_id);
    if (!topic) continue;

    let topicPercentage = null;
    let maxMarks = entry.maximum_marks ?? null;
    let obtMarks = entry.obtained_marks ?? null;

    if (testType === 'topic' && topicEntries.length === 1) {
      topicPercentage = overallPercentage;
      maxMarks = overallMarks?.maximum_marks ?? maxMarks;
      obtMarks = overallMarks?.obtained_marks ?? obtMarks;
    } else if (
      entry.percentage !== null &&
      entry.percentage !== undefined &&
      entry.percentage !== ''
    ) {
      topicPercentage = Number(entry.percentage);
    }

    if (topicPercentage === null) {
      // Topic included in syllabus of a subject/mixed/mock test without topic-level score.
      topicResults.push({
        topic_id: entry.topic_id,
        maximum_marks: null,
        obtained_marks: null,
        percentage: null,
        total_questions: entry.total_questions ?? null,
        correct: entry.correct ?? null,
        wrong: entry.wrong ?? null,
        skipped: entry.skipped ?? null,
        resulting_strength: null,
        resulting_confidence: null,
      });
      continue;
    }

    const priorEvidence = existingTopicEvidenceMap.get(entry.topic_id) || [];
    const combinedEvidence = [
      ...priorEvidence,
      { date: completedDate, percentage: topicPercentage },
    ];

    const mastery = calculateMasteryFn(combinedEvidence, {
      previousLongTermVerified: Boolean(topic.previous_long_term_verified),
    });

    topicResults.push({
      topic_id: entry.topic_id,
      maximum_marks: maxMarks,
      obtained_marks: obtMarks,
      percentage: topicPercentage,
      total_questions: entry.total_questions ?? null,
      correct: entry.correct ?? null,
      wrong: entry.wrong ?? null,
      skipped: entry.skipped ?? null,
      resulting_strength: mastery.currentStrength,
      resulting_confidence: mastery.masteryConfidence,
    });

    const nextRevisionDate = topic.core_cycle_completed
      ? scheduleAdaptiveRevision(
          mastery.currentStrength,
          mastery.masteryConfidence,
          completedDate,
          examDate
        )
      : null;

    const nextTestDate = scheduleAdaptiveTest(
      mastery.currentStrength,
      mastery.masteryConfidence,
      completedDate,
      examDate
    );

    topicSchedules.push({
      topic_id: entry.topic_id,
      subject_id: topic.subject_id,
      current_strength: mastery.currentStrength,
      mastery_confidence: mastery.masteryConfidence,
      previous_long_term_verified: mastery.previousLongTermVerified,
      needs_refresh: mastery.needsRefresh,
      next_revision_date: nextRevisionDate,
      next_test_date: nextTestDate,
      next_test_name: `${topic.name} Topic Test`,
    });
  }

  return { topicResults, topicSchedules };
}
