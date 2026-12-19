import {
  LONG_TERM_MASTERY_RULES,
  MASTERY_CONFIDENCE,
  SCORE_THRESHOLDS,
  STRENGTH_LEVELS,
} from './constants.js';
import { diffDays } from './dates.js';

/**
 * Classify a percentage score (0-100) into a strength tier.
 */
export function classifyTestScore(percentage) {
  const score = Number(percentage);
  if (Number.isNaN(score)) {
    throw new Error('Invalid test percentage');
  }
  if (score >= SCORE_THRESHOLDS.STRONG_MIN) {
    return STRENGTH_LEVELS.STRONG;
  }
  if (score >= SCORE_THRESHOLDS.GOOD_MIN) {
    return STRENGTH_LEVELS.GOOD;
  }
  if (score >= SCORE_THRESHOLDS.WEAK_MIN) {
    return STRENGTH_LEVELS.WEAK;
  }
  return STRENGTH_LEVELS.VERY_WEAK;
}

/**
 * Compute percentage cleanly from obtained and maximum marks.
 */
export function computeTestPercentage(obtainedMarks, maximumMarks) {
  const max = Number(maximumMarks);
  const obtained = Number(obtainedMarks);
  if (!Number.isFinite(max) || max <= 0) {
    throw new Error('Maximum marks must be greater than 0');
  }
  if (!Number.isFinite(obtained) || obtained < 0 || obtained > max) {
    throw new Error('Obtained marks must be between 0 and maximum marks');
  }
  return Number(((obtained / max) * 100).toFixed(2));
}

/**
 * Evaluate Current Strength and Mastery Confidence from chronological topic-level test evidence.
 *
 * Rules:
 * - One 90% test => Strong, Unverified (NEVER permanently mastered).
 * - Long-Term Verified requires >= 3 strong tests separated by meaningful time
 *   (>= MIN_DAYS_BETWEEN_STRONG_TESTS between qualifying tests) and >= 30 days
 *   from first to latest qualifying strong test.
 * - If previously Long-Term Verified and latest score is Weak/Very Weak:
 *   preserve previousLongTermVerified = true, mark needsRefresh = true,
 *   set currentStrength = weak/very_weak. Downgrade confidence if repeated poor tests follow;
 *   restore Strong + Long-Term Verified if next test returns to Strong.
 *
 * @param {Array<{ date: string, percentage: number }>} topicEvidenceList
 * @param {{ previousLongTermVerified?: boolean }} options
 */
export function calculateMastery(topicEvidenceList, options = {}) {
  if (!topicEvidenceList || topicEvidenceList.length === 0) {
    return {
      currentStrength: STRENGTH_LEVELS.UNASSESSED,
      masteryConfidence: MASTERY_CONFIDENCE.UNVERIFIED,
      previousLongTermVerified: Boolean(options.previousLongTermVerified),
      needsRefresh: false,
    };
  }

  const sorted = [...topicEvidenceList].sort((a, b) => a.date.localeCompare(b.date));

  let qualifyingChain = [];
  let everLongTermVerified = Boolean(options.previousLongTermVerified);
  let consecutivePoorAfterVerified = 0;
  let consecutivePoor = 0;
  let isCurrentlyVerified = false;

  for (const entry of sorted) {
    const tier = classifyTestScore(entry.percentage);

    if (tier === STRENGTH_LEVELS.STRONG) {
      consecutivePoor = 0;
      consecutivePoorAfterVerified = 0;

      if (qualifyingChain.length === 0) {
        qualifyingChain = [entry.date];
      } else {
        const lastDate = qualifyingChain[qualifyingChain.length - 1];
        if (diffDays(entry.date, lastDate) >= LONG_TERM_MASTERY_RULES.MIN_DAYS_BETWEEN_STRONG_TESTS) {
          qualifyingChain.push(entry.date);
        }
      }

      if (qualifyingChain.length >= LONG_TERM_MASTERY_RULES.MIN_STRONG_TESTS) {
        const span = diffDays(
          qualifyingChain[qualifyingChain.length - 1],
          qualifyingChain[0]
        );
        if (span >= LONG_TERM_MASTERY_RULES.MIN_SPAN_DAYS) {
          isCurrentlyVerified = true;
          everLongTermVerified = true;
        }
      }
    } else if (tier === STRENGTH_LEVELS.GOOD) {
      consecutivePoor = 0;
      // A "Good" score pauses poor streak without erasing prior verification.
    } else {
      // Weak or Very Weak
      consecutivePoor += 1;
      if (isCurrentlyVerified) {
        consecutivePoorAfterVerified += 1;
        if (consecutivePoorAfterVerified >= 2) {
          // Repeated poor performance downgrades confidence
          isCurrentlyVerified = false;
          qualifyingChain = [];
        }
      } else if (consecutivePoor >= 2) {
        qualifyingChain = [];
      }
    }
  }

  const latest = sorted[sorted.length - 1];
  const latestStrength = classifyTestScore(latest.percentage);
  const isPoorLatest =
    latestStrength === STRENGTH_LEVELS.WEAK ||
    latestStrength === STRENGTH_LEVELS.VERY_WEAK;

  let masteryConfidence = MASTERY_CONFIDENCE.UNVERIFIED;
  if (isCurrentlyVerified) {
    masteryConfidence = MASTERY_CONFIDENCE.LONG_TERM_VERIFIED;
  } else if (qualifyingChain.length >= 2) {
    masteryConfidence = MASTERY_CONFIDENCE.BUILDING;
  } else if (everLongTermVerified && !isPoorLatest) {
    masteryConfidence = MASTERY_CONFIDENCE.BUILDING;
  }

  return {
    currentStrength: latestStrength,
    masteryConfidence,
    previousLongTermVerified: everLongTermVerified,
    needsRefresh: isPoorLatest && (everLongTermVerified || qualifyingChain.length >= 2),
  };
}
