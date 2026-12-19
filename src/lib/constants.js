// Centralized scheduling, mastery, and priority configuration constants.
// Adjust these values here rather than duplicating rules across components.

export const CORE_STAGE_INTERVALS = {
  1: 1, // R1 = learned_date + 1 day (Day 1)
  2: 3, // R2 = R1 actual completion + 3 days (Day 4 when on schedule)
  3: 3, // R3 = R2 actual completion + 3 days (Day 7 when on schedule)
};

export const REINFORCEMENT_INTERVAL_DAYS = 1;
export const FIRST_TEST_AFTER_CORE_DAYS = 7;

export const SCORE_THRESHOLDS = {
  STRONG_MIN: 85,
  GOOD_MIN: 70,
  WEAK_MIN: 50,
};

export const STRENGTH_LEVELS = {
  UNASSESSED: 'unassessed',
  VERY_WEAK: 'very_weak',
  WEAK: 'weak',
  GOOD: 'good',
  STRONG: 'strong',
};

export const MASTERY_CONFIDENCE = {
  UNVERIFIED: 'unverified',
  BUILDING: 'building',
  LONG_TERM_VERIFIED: 'long_term_verified',
};

export const IMPORTANCE_LEVELS = {
  NORMAL: 'normal',
  IMPORTANT: 'important',
  VERY_IMPORTANT: 'very_important',
};

export const ADAPTIVE_INTERVALS = {
  [STRENGTH_LEVELS.STRONG]: { revisionDays: 14, testDays: 30 },
  [STRENGTH_LEVELS.GOOD]: { revisionDays: 7, testDays: 14 },
  [STRENGTH_LEVELS.WEAK]: { revisionDays: 3, testDays: 7 },
  [STRENGTH_LEVELS.VERY_WEAK]: { revisionDays: 1, testDays: 3 },
  [STRENGTH_LEVELS.UNASSESSED]: { revisionDays: 7, testDays: 14 },
  LONG_TERM_MAINTENANCE: { revisionDays: 21, testDays: 45 },
};

export const LONG_TERM_MASTERY_RULES = {
  MIN_STRONG_TESTS: 3,
  MIN_DAYS_BETWEEN_STRONG_TESTS: 7,
  MIN_SPAN_DAYS: 30,
};

export const POST_CORE_FEEDBACK_RULES = {
  PARTLY_REVISION_MAX_DAYS: 7,
  PARTLY_TEST_SHORTEN_FACTOR: 0.75,
  FORGOT_TEST_MAX_DAYS: 3,
};

export const IMPORTANCE_WEIGHTS = {
  [IMPORTANCE_LEVELS.NORMAL]: 1,
  [IMPORTANCE_LEVELS.IMPORTANT]: 2,
  [IMPORTANCE_LEVELS.VERY_IMPORTANT]: 3,
};

export const MEMORY_NEED_WEIGHTS = {
  LONG_TERM_STRONG: 0,
  [STRENGTH_LEVELS.STRONG]: 1,
  [STRENGTH_LEVELS.GOOD]: 2,
  [STRENGTH_LEVELS.UNASSESSED]: 2,
  [STRENGTH_LEVELS.WEAK]: 3,
  [STRENGTH_LEVELS.VERY_WEAK]: 4,
};

export const EXAM_PROXIMITY_RULES = {
  FINAL_MODE_DAYS: 7,
  FINAL_MODE_MAX_REV_DAYS: 2,
  FINAL_MODE_MAX_TEST_DAYS: 3,
  FINAL_MODE_BOOST: 6,

  NEAR_MODE_DAYS: 14,
  NEAR_MODE_MAX_REV_DAYS: 5,
  NEAR_MODE_MAX_TEST_DAYS: 7,
  NEAR_MODE_BOOST: 4,

  MEDIUM_MODE_DAYS: 30,
  MEDIUM_MODE_MAX_REV_DAYS: 10,
  MEDIUM_MODE_MAX_TEST_DAYS: 14,
  MEDIUM_MODE_BOOST: 2,
};

export const IMPORTANCE_LABELS = {
  [IMPORTANCE_LEVELS.NORMAL]: 'Normal',
  [IMPORTANCE_LEVELS.IMPORTANT]: 'Important',
  [IMPORTANCE_LEVELS.VERY_IMPORTANT]: 'Very Important',
};

export const STRENGTH_LABELS = {
  [STRENGTH_LEVELS.UNASSESSED]: 'Core / Unassessed',
  [STRENGTH_LEVELS.VERY_WEAK]: 'Very Weak',
  [STRENGTH_LEVELS.WEAK]: 'Weak',
  [STRENGTH_LEVELS.GOOD]: 'Good',
  [STRENGTH_LEVELS.STRONG]: 'Strong',
};

export const CONFIDENCE_LABELS = {
  [MASTERY_CONFIDENCE.UNVERIFIED]: 'Unverified',
  [MASTERY_CONFIDENCE.BUILDING]: 'Building',
  [MASTERY_CONFIDENCE.LONG_TERM_VERIFIED]: 'Long-Term Verified',
};

export const TEST_TYPE_LABELS = {
  topic: 'Topic Test',
  subject: 'Subject Test',
  mixed: 'Mixed Test',
  mock: 'Full Mock Test',
};
