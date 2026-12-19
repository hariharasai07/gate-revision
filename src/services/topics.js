import { supabase } from '../lib/supabase.js';
import { createInitialRevision } from '../lib/scheduler.js';

export async function fetchTopics(userId) {
  const { data, error } = await supabase
    .from('topics')
    .select('*')
    .eq('user_id', userId)
    .order('learned_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function fetchTopicById(topicId) {
  const { data, error } = await supabase
    .from('topics')
    .select('*')
    .eq('id', topicId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Create a new topic and ONLY Revision 1 atomically via Postgres RPC.
 */
export async function createTopic({
  subjectId,
  name,
  learnedDate,
  importance,
  notes = '',
  examDate = null,
  today,
}) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Topic name is required');
  if (!subjectId) throw new Error('Subject is required');

  const initialRevision = createInitialRevision(learnedDate, examDate, today || learnedDate);

  const { data, error } = await supabase.rpc('create_topic_with_r1', {
    p_subject_id: subjectId,
    p_name: trimmed,
    p_learned_date: learnedDate,
    p_importance: importance,
    p_notes: notes,
    p_r1_date: initialRevision ? initialRevision.scheduled_date : null,
  });

  if (error) throw error;
  return data;
}

export async function updateTopic(topicId, updates) {
  const { data, error } = await supabase
    .from('topics')
    .update(updates)
    .eq('id', topicId)
    .select()
    .single();

  if (error) throw error;
  return data;
}
