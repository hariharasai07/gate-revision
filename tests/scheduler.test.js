import { describe, expect, it } from 'vitest';
import {
  formatCompactDate,
  formatLongDate,
  getTodayInTimezone,
} from '../src/lib/dates.js';
import {
  calculateMastery,
  classifyTestScore,
  computeTestPercentage,
} from '../src/lib/mastery.js';
import { calculateUrgency, generateTodayPlan } from '../src/lib/priority.js';
import {
  applyExamDateLimit,
  completeRevision,
  createInitialRevision,
  evaluateTestAdaptiveUpdates,
  scheduleAdaptiveRevision,
  scheduleAdaptiveTest,
} from '../src/lib/scheduler.js';

describe('Date helpers & timezone accuracy', () => {
  it('determines today strictly in user timezone rather than UTC', () => {
    // 2026-12-18T20:00:00Z is already 2026-12-19 in Asia/Kolkata (+05:30),
    // but still 2026-12-18 in America/New_York (-05:00).
    const utcMoment = new Date('2026-12-18T20:00:00Z');
    expect(getTodayInTimezone('Asia/Kolkata', utcMoment)).toBe('2026-12-19');
    expect(getTodayInTimezone('America/New_York', utcMoment)).toBe('2026-12-18');
  });

  it('formats long and compact dates as specified', () => {
    expect(formatLongDate('2026-12-18')).toBe('Friday, 18 December 2026');
    expect(formatCompactDate('2026-12-18')).toBe('Fri, 18 Dec');
  });
});

describe('1-4-7 Core Revision Scheduler', () => {
  it('creates ONLY Revision 1 at learned_date + 1 day (using backdated learned_date)', () => {
    const r1 = createInitialRevision('2026-12-17', null, '2026-12-18');
    expect(r1).toEqual({
      revision_type: 'core',
      core_stage: 1,
      target_core_stage: null,
      scheduled_date: '2026-12-18',
    });
  });

  it('calculates R2 from actual completion date when R1 is completed late', () => {
    const topic = { id: 't1', name: 'Normalization', core_cycle_completed: false };
    const r1Task = {
      id: 'rev1',
      topic_id: 't1',
      revision_type: 'core',
      core_stage: 1,
      target_core_stage: null,
      scheduled_date: '2026-12-19',
      status: 'pending',
    };

    // Completed 2 days late on 2026-12-21 -> R2 must be 2026-12-24 (not 22 Dec!)
    const res = completeRevision({
      task: r1Task,
      topic,
      memoryRating: 'remembered_well',
      actualCompletionDate: '2026-12-21',
    });

    expect(res.outcome).toBe('passed');
    expect(res.coreCycleCompleted).toBe(false);
    expect(res.nextRevision).toEqual({
      revision_type: 'core',
      core_stage: 2,
      target_core_stage: null,
      scheduled_date: '2026-12-24',
    });
    expect(res.nextTest).toBeNull();
  });

  it('locks next core stage on Forgot and creates reinforcement for tomorrow', () => {
    const topic = { id: 't1', name: 'Normalization', core_cycle_completed: false };
    const r1Task = {
      id: 'rev1',
      topic_id: 't1',
      revision_type: 'core',
      core_stage: 1,
      target_core_stage: null,
      scheduled_date: '2026-12-19',
      status: 'pending',
    };

    const forgotRes = completeRevision({
      task: r1Task,
      topic,
      memoryRating: 'forgot',
      actualCompletionDate: '2026-12-19',
    });

    expect(forgotRes.outcome).toBe('needs_reinforcement');
    expect(forgotRes.coreCycleCompleted).toBe(false);
    expect(forgotRes.nextRevision).toEqual({
      revision_type: 'reinforcement',
      core_stage: null,
      target_core_stage: 1,
      scheduled_date: '2026-12-20',
    });

    // When reinforcement succeeds on 2026-12-20, R1 passes and R2 schedules for +3 days (23 Dec)
    const reinforcementTask = {
      id: 'reinf1',
      topic_id: 't1',
      ...forgotRes.nextRevision,
      status: 'pending',
    };

    const passedRes = completeRevision({
      task: reinforcementTask,
      topic,
      memoryRating: 'partly',
      actualCompletionDate: '2026-12-20',
    });

    expect(passedRes.outcome).toBe('passed');
    expect(passedRes.coreCycleCompleted).toBe(false);
    expect(passedRes.nextRevision).toEqual({
      revision_type: 'core',
      core_stage: 2,
      target_core_stage: null,
      scheduled_date: '2026-12-23',
    });
  });

  it('advances core stage on Partly Remembered and completes core cycle on R3 with first self-test', () => {
    const topic = { id: 't1', name: 'Deadlocks', core_cycle_completed: false };
    const r2Task = {
      id: 'rev2',
      topic_id: 't1',
      revision_type: 'core',
      core_stage: 2,
      scheduled_date: '2026-12-22',
    };

    const r2Res = completeRevision({
      task: r2Task,
      topic,
      memoryRating: 'partly',
      actualCompletionDate: '2026-12-22',
    });
    expect(r2Res.nextRevision.core_stage).toBe(3);
    expect(r2Res.nextRevision.scheduled_date).toBe('2026-12-25');

    const r3Task = {
      id: 'rev3',
      topic_id: 't1',
      ...r2Res.nextRevision,
    };

    const r3Res = completeRevision({
      task: r3Task,
      topic,
      memoryRating: 'remembered_well',
      actualCompletionDate: '2026-12-25',
    });

    expect(r3Res.coreCycleCompleted).toBe(true);
    expect(r3Res.nextRevision).toBeNull();
    expect(r3Res.nextTest).toEqual({
      name: 'Deadlocks Topic Test',
      planned_date: '2027-01-01',
    });
  });

  it('shortens upcoming test date if post-core revision is Forgot', () => {
    const topic = {
      id: 't1',
      name: 'SQL',
      core_cycle_completed: true,
      current_strength: 'good',
      mastery_confidence: 'unverified',
    };
    const longTermRev = {
      id: 'lt1',
      topic_id: 't1',
      revision_type: 'long_term',
      core_stage: null,
      scheduled_date: '2027-01-10',
    };

    const res = completeRevision({
      task: longTermRev,
      topic,
      memoryRating: 'forgot',
      actualCompletionDate: '2027-01-10',
      existingPlannedTestDate: '2027-01-25',
    });

    expect(res.outcome).toBe('needs_reinforcement');
    expect(res.nextRevision.scheduled_date).toBe('2027-01-11');
    expect(res.shortenTestTo).toBe('2027-01-13');
  });
});

describe('Mastery & Adaptive Testing', () => {
  it('classifies test percentages accurately', () => {
    expect(computeTestPercentage(16, 20)).toBe(80);
    expect(classifyTestScore(90)).toBe('strong');
    expect(classifyTestScore(80)).toBe('good');
    expect(classifyTestScore(60)).toBe('weak');
    expect(classifyTestScore(40)).toBe('very_weak');
  });

  it('never marks a topic Long-Term Verified after a single 90% test', () => {
    const mastery = calculateMastery([{ date: '2027-01-01', percentage: 90 }]);
    expect(mastery.currentStrength).toBe('strong');
    expect(mastery.masteryConfidence).toBe('unverified');
    expect(mastery.previousLongTermVerified).toBe(false);
  });

  it('requires >= 3 spaced strong tests spanning >= 30 days for Long-Term Verified', () => {
    // 2 tests -> Building
    const building = calculateMastery([
      { date: '2027-01-01', percentage: 90 },
      { date: '2027-01-15', percentage: 87 },
    ]);
    expect(building.currentStrength).toBe('strong');
    expect(building.masteryConfidence).toBe('building');

    // 3rd test within 30 days total -> still Building
    const tooSoon = calculateMastery([
      { date: '2027-01-01', percentage: 90 },
      { date: '2027-01-10', percentage: 88 },
      { date: '2027-01-20', percentage: 91 },
    ]);
    expect(tooSoon.masteryConfidence).toBe('building');

    // 3rd test after >= 30 days span and >= 7 day separation -> Long-Term Verified
    const verified = calculateMastery([
      { date: '2027-01-01', percentage: 90 },
      { date: '2027-01-15', percentage: 87 },
      { date: '2027-02-02', percentage: 89 },
    ]);
    expect(verified.currentStrength).toBe('strong');
    expect(verified.masteryConfidence).toBe('long_term_verified');
    expect(verified.previousLongTermVerified).toBe(true);
  });

  it('handles sudden poor score on previously Long-Term Verified topic without erasing history', () => {
    const drop = calculateMastery([
      { date: '2027-01-01', percentage: 88 },
      { date: '2027-01-15', percentage: 91 },
      { date: '2027-02-02', percentage: 89 },
      { date: '2027-02-20', percentage: 55 },
    ]);
    expect(drop.currentStrength).toBe('weak');
    expect(drop.needsRefresh).toBe(true);
    expect(drop.previousLongTermVerified).toBe(true);

    // Next test returns to strong -> restores Strong + Long-Term Verified
    const recovered = calculateMastery([
      { date: '2027-01-01', percentage: 88 },
      { date: '2027-01-15', percentage: 91 },
      { date: '2027-02-02', percentage: 89 },
      { date: '2027-02-20', percentage: 55 },
      { date: '2027-02-27', percentage: 90 },
    ]);
    expect(recovered.currentStrength).toBe('strong');
    expect(recovered.needsRefresh).toBe(false);
    expect(recovered.masteryConfidence).toBe('long_term_verified');

    // Two consecutive poor tests -> downgrades confidence
    const downgraded = calculateMastery([
      { date: '2027-01-01', percentage: 88 },
      { date: '2027-01-15', percentage: 91 },
      { date: '2027-02-02', percentage: 89 },
      { date: '2027-02-20', percentage: 55 },
      { date: '2027-02-27', percentage: 48 },
    ]);
    expect(downgraded.currentStrength).toBe('very_weak');
    expect(downgraded.masteryConfidence).toBe('unverified');
    expect(downgraded.previousLongTermVerified).toBe(true);
  });

  it('shortens intervals for weak results and widens intervals for strong/verified results', () => {
    expect(scheduleAdaptiveRevision('very_weak', 'unverified', '2027-01-01')).toBe('2027-01-02');
    expect(scheduleAdaptiveTest('very_weak', 'unverified', '2027-01-01')).toBe('2027-01-04');

    expect(scheduleAdaptiveRevision('weak', 'unverified', '2027-01-01')).toBe('2027-01-04');
    expect(scheduleAdaptiveTest('weak', 'unverified', '2027-01-01')).toBe('2027-01-08');

    expect(scheduleAdaptiveRevision('strong', 'unverified', '2027-01-01')).toBe('2027-01-15');
    expect(scheduleAdaptiveTest('strong', 'unverified', '2027-01-01')).toBe('2027-01-31');

    expect(scheduleAdaptiveRevision('strong', 'long_term_verified', '2027-01-01')).toBe('2027-01-22');
    expect(scheduleAdaptiveTest('strong', 'long_term_verified', '2027-01-01')).toBe('2027-02-15');
  });

  it('NEVER updates individual topic mastery on a Subject test without topic breakdown', () => {
    const topicsById = new Map([
      ['t1', { id: 't1', subject_id: 's1', name: 'Normalization', core_cycle_completed: true }],
      ['t2', { id: 't2', subject_id: 's1', name: 'SQL', core_cycle_completed: true }],
    ]);

    const { topicResults, topicSchedules } = evaluateTestAdaptiveUpdates({
      testType: 'subject',
      completedDate: '2027-01-05',
      overallPercentage: 82,
      overallMarks: { maximum_marks: 50, obtained_marks: 41 },
      topicEntries: [
        { topic_id: 't1', maximum_marks: null, obtained_marks: null, percentage: null },
        { topic_id: 't2', maximum_marks: null, obtained_marks: null, percentage: null },
      ],
      topicsById,
      existingTopicEvidenceMap: new Map(),
      calculateMasteryFn: calculateMastery,
    });

    expect(topicResults).toHaveLength(2);
    expect(topicResults[0].percentage).toBeNull();
    expect(topicSchedules).toHaveLength(0);
  });

  it('DOES update only topics with explicit topic-level evidence in a Subject test', () => {
    const topicsById = new Map([
      ['t1', { id: 't1', subject_id: 's1', name: 'Normalization', core_cycle_completed: true }],
      ['t2', { id: 't2', subject_id: 's1', name: 'SQL', core_cycle_completed: true }],
    ]);

    const { topicSchedules } = evaluateTestAdaptiveUpdates({
      testType: 'subject',
      completedDate: '2027-01-05',
      overallPercentage: 75,
      topicEntries: [
        { topic_id: 't1', maximum_marks: 20, obtained_marks: 18, percentage: 90 },
        { topic_id: 't2', maximum_marks: null, obtained_marks: null, percentage: null },
      ],
      topicsById,
      existingTopicEvidenceMap: new Map(),
      calculateMasteryFn: calculateMastery,
    });

    expect(topicSchedules).toHaveLength(1);
    expect(topicSchedules[0].topic_id).toBe('t1');
    expect(topicSchedules[0].current_strength).toBe('strong');
  });
});

describe('Exam Proximity & Today Plan Priority', () => {
  it('prevents scheduling after the GATE exam date', () => {
    expect(applyExamDateLimit('2027-02-10', '2027-02-06', '2027-02-01')).toBe('2027-02-06');
    expect(applyExamDateLimit('2027-02-07', '2027-02-06', '2027-02-06')).toBeNull();
  });

  it('prioritizes Very Important + Weak over Normal + Strong', () => {
    const urgent = calculateUrgency({
      importance: 'very_important',
      currentStrength: 'very_weak',
      daysPending: 2,
      daysToExam: 10,
    });
    const maintenance = calculateUrgency({
      importance: 'normal',
      currentStrength: 'strong',
      masteryConfidence: 'long_term_verified',
      daysPending: 2,
      daysToExam: 10,
    });
    expect(urgent).toBeGreaterThan(maintenance);
  });

  it('surfaces unfinished tasks after missing the app for 10 days without deleting anything', () => {
    const subjects = [{ id: 's1', name: 'DBMS', archived: false }];
    const topics = [
      {
        id: 't1',
        subject_id: 's1',
        name: 'Normalization',
        learned_date: '2026-12-30',
        importance: 'very_important',
        current_strength: 'weak',
        mastery_confidence: 'unverified',
      },
      {
        id: 't2',
        subject_id: 's1',
        name: 'ER Diagrams',
        learned_date: '2026-12-30',
        importance: 'normal',
        current_strength: 'strong',
        mastery_confidence: 'long_term_verified',
      },
    ];
    const revisionTasks = [
      {
        id: 'r1',
        topic_id: 't1',
        revision_type: 'core',
        core_stage: 1,
        scheduled_date: '2027-01-01',
        status: 'pending',
      },
      {
        id: 'r2',
        topic_id: 't2',
        revision_type: 'long_term',
        scheduled_date: '2027-01-02',
        status: 'pending',
      },
    ];

    const plan = generateTodayPlan({
      topics,
      subjects,
      revisionTasks,
      tests: [],
      testTopics: [],
      today: '2027-01-10',
      dailyPlanLimit: 1,
    });

    expect(plan.totalDueCount).toBe(2);
    expect(plan.primaryItems[0].topic.name).toBe('Normalization');
    expect(plan.overflowItems[0].topic.name).toBe('ER Diagrams');
  });
});
