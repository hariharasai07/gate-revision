import { supabase } from '../lib/supabase.js';
import { getBrowserTimezone } from '../lib/dates.js';

export async function fetchProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function ensureProfile(user) {
  const existing = await fetchProfile(user.id);
  if (existing) return existing;

  const { data, error } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      email: user.email || '',
      exam_name: 'GATE',
      timezone: getBrowserTimezone(),
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateProfile(userId, updates) {
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function exportUserData(userId) {
  const [profileRes, subjectsRes, topicsRes, revisionsRes, testsRes, testTopicsRes] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('subjects').select('*').eq('user_id', userId).order('name'),
      supabase.from('topics').select('*').eq('user_id', userId).order('learned_date', { ascending: false }),
      supabase.from('revision_tasks').select('*').eq('user_id', userId).order('scheduled_date'),
      supabase.from('tests').select('*').eq('user_id', userId).order('planned_date'),
      supabase.from('test_topics').select('*').eq('user_id', userId),
    ]);

  const firstError =
    profileRes.error ||
    subjectsRes.error ||
    topicsRes.error ||
    revisionsRes.error ||
    testsRes.error ||
    testTopicsRes.error;

  if (firstError) throw firstError;

  return {
    exported_at: new Date().toISOString(),
    profile: profileRes.data,
    subjects: subjectsRes.data || [],
    topics: topicsRes.data || [],
    revision_tasks: revisionsRes.data || [],
    tests: testsRes.data || [],
    test_topics: testTopicsRes.data || [],
  };
}
