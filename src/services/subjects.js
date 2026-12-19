import { supabase } from '../lib/supabase.js';

export async function fetchSubjects(userId, { includeArchived = true } = {}) {
  let query = supabase
    .from('subjects')
    .select('*')
    .eq('user_id', userId)
    .order('archived', { ascending: true })
    .order('name', { ascending: true });

  if (!includeArchived) {
    query = query.eq('archived', false);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function createSubject(userId, name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Subject name is required');

  const { data, error } = await supabase
    .from('subjects')
    .insert({ user_id: userId, name: trimmed, archived: false })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function renameSubject(subjectId, name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Subject name is required');

  const { data, error } = await supabase
    .from('subjects')
    .update({ name: trimmed })
    .eq('id', subjectId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function setSubjectArchived(subjectId, archived) {
  const { data, error } = await supabase
    .from('subjects')
    .update({ archived: Boolean(archived) })
    .eq('id', subjectId)
    .select()
    .single();

  if (error) throw error;
  return data;
}
