import { supabase } from '../lib/supabase.js';
import { completeRevision } from '../lib/scheduler.js';

export async function fetchRevisionTasks(userId) {
  const { data, error } = await supabase
    .from('revision_tasks')
    .select('*')
    .eq('user_id', userId)
    .order('scheduled_date', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function fetchRevisionTaskById(taskId) {
  const { data, error } = await supabase
    .from('revision_tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function submitRevisionCompletion({
  task,
  topic,
  memoryRating,
  actualCompletionDate,
  examDate = null,
  existingPlannedTestDate = null,
}) {
  const plan = completeRevision({
    task,
    topic,
    memoryRating,
    actualCompletionDate,
    examDate,
    existingPlannedTestDate,
  });

  const { data, error } = await supabase.rpc('complete_revision_tx', {
    p_task_id: task.id,
    p_completed_date: actualCompletionDate,
    p_memory_rating: memoryRating,
    p_outcome: plan.outcome,
    p_core_cycle_completed: plan.coreCycleCompleted,
    p_needs_refresh: plan.needsRefresh,
    p_next_revision: plan.nextRevision,
    p_next_test: plan.nextTest,
    p_shorten_test_to: plan.shortenTestTo,
  });

  if (error) throw error;
  return { ...data, plan };
}
