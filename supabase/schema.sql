-- Adaptive 1-4-7 GATE Revision Planner
-- PostgreSQL / Supabase Schema, RLS Policies, and Atomic Transaction RPCs

create extension if not exists pgcrypto;

-- ============================================================================
-- UPDATED_AT TRIGGER HELPER
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  exam_name text not null default 'GATE',
  exam_date date,
  timezone text not null default 'Asia/Kolkata',
  daily_plan_limit integer check (daily_plan_limit is null or daily_plan_limit > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Automatically create a profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2. SUBJECTS
-- ============================================================================
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subjects_user on public.subjects(user_id, archived);

drop trigger if exists trg_subjects_updated_at on public.subjects;
create trigger trg_subjects_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. TOPICS
-- ============================================================================
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  learned_date date not null,
  importance text not null default 'normal'
    check (importance in ('normal', 'important', 'very_important')),
  notes text not null default '',
  current_strength text not null default 'unassessed'
    check (current_strength in ('unassessed', 'very_weak', 'weak', 'good', 'strong')),
  mastery_confidence text not null default 'unverified'
    check (mastery_confidence in ('unverified', 'building', 'long_term_verified')),
  core_cycle_completed boolean not null default false,
  previous_long_term_verified boolean not null default false,
  needs_refresh boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_topics_user_subject on public.topics(user_id, subject_id);
create index if not exists idx_topics_user_learned_date on public.topics(user_id, learned_date);

drop trigger if exists trg_topics_updated_at on public.topics;
create trigger trg_topics_updated_at
  before update on public.topics
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. REVISION TASKS
-- ============================================================================
create table if not exists public.revision_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  revision_type text not null
    check (revision_type in ('core', 'reinforcement', 'long_term')),
  core_stage integer
    check (core_stage is null or core_stage in (1, 2, 3)),
  target_core_stage integer
    check (target_core_stage is null or target_core_stage in (1, 2, 3)),
  scheduled_date date not null,
  status text not null default 'pending'
    check (status in ('pending', 'completed')),
  completed_date date,
  memory_rating text
    check (memory_rating is null or memory_rating in ('forgot', 'partly', 'remembered_well')),
  outcome text
    check (outcome is null or outcome in ('passed', 'needs_reinforcement')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_revision_tasks_user_status_date
  on public.revision_tasks(user_id, status, scheduled_date);
create index if not exists idx_revision_tasks_topic
  on public.revision_tasks(topic_id, scheduled_date);

-- Prevent duplicate pending revision tasks for the same topic
create unique index if not exists idx_unique_pending_revision_per_topic
  on public.revision_tasks(topic_id)
  where status = 'pending';

drop trigger if exists trg_revision_tasks_updated_at on public.revision_tasks;
create trigger trg_revision_tasks_updated_at
  before update on public.revision_tasks
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. TESTS
-- ============================================================================
create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  test_type text not null
    check (test_type in ('topic', 'subject', 'mixed', 'mock')),
  subject_id uuid references public.subjects(id) on delete set null,
  source text not null default 'user_created'
    check (source in ('user_created', 'app_suggested')),
  planned_date date not null,
  completed_date date,
  maximum_marks numeric(8,2) check (maximum_marks is null or maximum_marks > 0),
  obtained_marks numeric(8,2) check (
    obtained_marks is null or (
      obtained_marks >= 0 and (maximum_marks is null or obtained_marks <= maximum_marks)
    )
  ),
  percentage numeric(5,2) check (percentage is null or (percentage >= 0 and percentage <= 100)),
  total_questions integer check (total_questions is null or total_questions >= 0),
  correct integer check (correct is null or correct >= 0),
  wrong integer check (wrong is null or wrong >= 0),
  skipped integer check (skipped is null or skipped >= 0),
  status text not null default 'planned'
    check (status in ('planned', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tests_user_status_date
  on public.tests(user_id, status, planned_date);

drop trigger if exists trg_tests_updated_at on public.tests;
create trigger trg_tests_updated_at
  before update on public.tests
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 6. TEST TOPICS
-- ============================================================================
create table if not exists public.test_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  test_id uuid not null references public.tests(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  maximum_marks numeric(8,2) check (maximum_marks is null or maximum_marks > 0),
  obtained_marks numeric(8,2) check (
    obtained_marks is null or (
      obtained_marks >= 0 and (maximum_marks is null or obtained_marks <= maximum_marks)
    )
  ),
  percentage numeric(5,2) check (percentage is null or (percentage >= 0 and percentage <= 100)),
  total_questions integer check (total_questions is null or total_questions >= 0),
  correct integer check (correct is null or correct >= 0),
  wrong integer check (wrong is null or wrong >= 0),
  skipped integer check (skipped is null or skipped >= 0),
  resulting_strength text
    check (resulting_strength is null or resulting_strength in ('unassessed', 'very_weak', 'weak', 'good', 'strong')),
  resulting_confidence text
    check (resulting_confidence is null or resulting_confidence in ('unverified', 'building', 'long_term_verified')),
  created_at timestamptz not null default now(),
  unique (test_id, topic_id)
);

create index if not exists idx_test_topics_user_topic
  on public.test_topics(user_id, topic_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.revision_tasks enable row level security;
alter table public.tests enable row level security;
alter table public.test_topics enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- Subjects policies
drop policy if exists "subjects_select_own" on public.subjects;
create policy "subjects_select_own" on public.subjects
  for select using (auth.uid() = user_id);

drop policy if exists "subjects_insert_own" on public.subjects;
create policy "subjects_insert_own" on public.subjects
  for insert with check (auth.uid() = user_id);

drop policy if exists "subjects_update_own" on public.subjects;
create policy "subjects_update_own" on public.subjects
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "subjects_delete_own" on public.subjects;
create policy "subjects_delete_own" on public.subjects
  for delete using (auth.uid() = user_id);

-- Topics policies
drop policy if exists "topics_select_own" on public.topics;
create policy "topics_select_own" on public.topics
  for select using (auth.uid() = user_id);

drop policy if exists "topics_insert_own" on public.topics;
create policy "topics_insert_own" on public.topics
  for insert with check (auth.uid() = user_id);

drop policy if exists "topics_update_own" on public.topics;
create policy "topics_update_own" on public.topics
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "topics_delete_own" on public.topics;
create policy "topics_delete_own" on public.topics
  for delete using (auth.uid() = user_id);

-- Revision tasks policies
drop policy if exists "revision_tasks_select_own" on public.revision_tasks;
create policy "revision_tasks_select_own" on public.revision_tasks
  for select using (auth.uid() = user_id);

drop policy if exists "revision_tasks_insert_own" on public.revision_tasks;
create policy "revision_tasks_insert_own" on public.revision_tasks
  for insert with check (auth.uid() = user_id);

drop policy if exists "revision_tasks_update_own" on public.revision_tasks;
create policy "revision_tasks_update_own" on public.revision_tasks
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "revision_tasks_delete_own" on public.revision_tasks;
create policy "revision_tasks_delete_own" on public.revision_tasks
  for delete using (auth.uid() = user_id);

-- Tests policies
drop policy if exists "tests_select_own" on public.tests;
create policy "tests_select_own" on public.tests
  for select using (auth.uid() = user_id);

drop policy if exists "tests_insert_own" on public.tests;
create policy "tests_insert_own" on public.tests
  for insert with check (auth.uid() = user_id);

drop policy if exists "tests_update_own" on public.tests;
create policy "tests_update_own" on public.tests
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "tests_delete_own" on public.tests;
create policy "tests_delete_own" on public.tests
  for delete using (auth.uid() = user_id);

-- Test topics policies
drop policy if exists "test_topics_select_own" on public.test_topics;
create policy "test_topics_select_own" on public.test_topics
  for select using (auth.uid() = user_id);

drop policy if exists "test_topics_insert_own" on public.test_topics;
create policy "test_topics_insert_own" on public.test_topics
  for insert with check (auth.uid() = user_id);

drop policy if exists "test_topics_update_own" on public.test_topics;
create policy "test_topics_update_own" on public.test_topics
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "test_topics_delete_own" on public.test_topics;
create policy "test_topics_delete_own" on public.test_topics
  for delete using (auth.uid() = user_id);

-- ============================================================================
-- ATOMIC TRANSACTION RPCs (SECURITY INVOKER - RLS ENFORCED)
-- ============================================================================

-- 1. Create a topic and its initial R1 revision atomically
create or replace function public.create_topic_with_r1(
  p_subject_id uuid,
  p_name text,
  p_learned_date date,
  p_importance text,
  p_notes text,
  p_r1_date date
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_user_id uuid := auth.uid();
  v_topic public.topics;
  v_revision public.revision_tasks;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.topics (
    user_id, subject_id, name, learned_date, importance, notes
  ) values (
    v_user_id, p_subject_id, trim(p_name), p_learned_date, p_importance, coalesce(p_notes, '')
  )
  returning * into v_topic;

  if p_r1_date is not null then
    insert into public.revision_tasks (
      user_id, topic_id, revision_type, core_stage, scheduled_date, status
    ) values (
      v_user_id, v_topic.id, 'core', 1, p_r1_date, 'pending'
    )
    returning * into v_revision;
  end if;

  return jsonb_build_object(
    'topic', to_jsonb(v_topic),
    'revision', to_jsonb(v_revision)
  );
end;
$$;

-- Helper: cancel obsolete app-suggested planned topic tests for a single topic
create or replace function public.cancel_obsolete_suggested_topic_tests(
  p_topic_id uuid,
  p_exclude_test_id uuid default null
)
returns void
language plpgsql
security invoker
as $$
declare
  v_user_id uuid := auth.uid();
begin
  update public.tests t
  set status = 'cancelled'
  where t.user_id = v_user_id
    and t.source = 'app_suggested'
    and t.test_type = 'topic'
    and t.status = 'planned'
    and (p_exclude_test_id is null or t.id <> p_exclude_test_id)
    and exists (
      select 1 from public.test_topics tt
      where tt.test_id = t.id
        and tt.topic_id = p_topic_id
        and tt.user_id = v_user_id
    );
end;
$$;

-- 2. Complete a revision task and schedule next revision / first self-test atomically
create or replace function public.complete_revision_tx(
  p_task_id uuid,
  p_completed_date date,
  p_memory_rating text,
  p_outcome text,
  p_core_cycle_completed boolean,
  p_needs_refresh boolean,
  p_next_revision jsonb default null,
  p_next_test jsonb default null,
  p_shorten_test_to date default null
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_user_id uuid := auth.uid();
  v_task public.revision_tasks;
  v_topic public.topics;
  v_next_rev public.revision_tasks;
  v_next_test public.tests;
  v_planned_test_date date;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  update public.revision_tasks
  set status = 'completed',
      completed_date = p_completed_date,
      memory_rating = p_memory_rating,
      outcome = p_outcome
  where id = p_task_id
    and user_id = v_user_id
    and status = 'pending'
  returning * into v_task;

  if v_task.id is null then
    raise exception 'Pending revision task not found or already completed';
  end if;

  update public.topics
  set core_cycle_completed = p_core_cycle_completed,
      needs_refresh = p_needs_refresh
  where id = v_task.topic_id
    and user_id = v_user_id
  returning * into v_topic;

  if p_next_revision is not null then
    insert into public.revision_tasks (
      user_id, topic_id, revision_type, core_stage, target_core_stage, scheduled_date, status
    ) values (
      v_user_id,
      v_task.topic_id,
      p_next_revision->>'revision_type',
      (p_next_revision->>'core_stage')::integer,
      (p_next_revision->>'target_core_stage')::integer,
      (p_next_revision->>'scheduled_date')::date,
      'pending'
    )
    returning * into v_next_rev;
  end if;

  if p_next_test is not null then
    perform public.cancel_obsolete_suggested_topic_tests(v_task.topic_id, null);
    v_planned_test_date := (p_next_test->>'planned_date')::date;

    insert into public.tests (
      user_id, name, test_type, subject_id, source, planned_date, status
    ) values (
      v_user_id,
      p_next_test->>'name',
      'topic',
      v_topic.subject_id,
      'app_suggested',
      v_planned_test_date,
      'planned'
    )
    returning * into v_next_test;

    insert into public.test_topics (
      user_id, test_id, topic_id
    ) values (
      v_user_id, v_next_test.id, v_task.topic_id
    );
  elsif p_shorten_test_to is not null then
    -- Move any existing planned single-topic test for this topic closer if further away
    update public.tests t
    set planned_date = p_shorten_test_to
    where t.user_id = v_user_id
      and t.test_type = 'topic'
      and t.status = 'planned'
      and t.planned_date > p_shorten_test_to
      and exists (
        select 1 from public.test_topics tt
        where tt.test_id = t.id
          and tt.topic_id = v_task.topic_id
          and tt.user_id = v_user_id
      );
  end if;

  return jsonb_build_object(
    'completed_task', to_jsonb(v_task),
    'topic', to_jsonb(v_topic),
    'next_revision', to_jsonb(v_next_rev),
    'next_test', to_jsonb(v_next_test)
  );
end;
$$;

-- 3. Record test result and apply adaptive topic updates atomically
create or replace function public.record_test_result_tx(
  p_test_id uuid,
  p_test_payload jsonb,
  p_topic_results jsonb,
  p_topic_schedules jsonb
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_user_id uuid := auth.uid();
  v_test public.tests;
  v_item jsonb;
  v_sched jsonb;
  v_topic_id uuid;
  v_existing_pending_rev public.revision_tasks;
  v_new_test public.tests;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_test_id is not null then
    update public.tests
    set name = coalesce(p_test_payload->>'name', name),
        test_type = coalesce(p_test_payload->>'test_type', test_type),
        subject_id = (p_test_payload->>'subject_id')::uuid,
        planned_date = coalesce((p_test_payload->>'planned_date')::date, planned_date),
        completed_date = (p_test_payload->>'completed_date')::date,
        maximum_marks = (p_test_payload->>'maximum_marks')::numeric,
        obtained_marks = (p_test_payload->>'obtained_marks')::numeric,
        percentage = (p_test_payload->>'percentage')::numeric,
        total_questions = (p_test_payload->>'total_questions')::integer,
        correct = (p_test_payload->>'correct')::integer,
        wrong = (p_test_payload->>'wrong')::integer,
        skipped = (p_test_payload->>'skipped')::integer,
        status = 'completed'
    where id = p_test_id
      and user_id = v_user_id
    returning * into v_test;

    if v_test.id is null then
      raise exception 'Test not found';
    end if;
  else
    insert into public.tests (
      user_id, name, test_type, subject_id, source, planned_date, completed_date,
      maximum_marks, obtained_marks, percentage, total_questions, correct, wrong, skipped, status
    ) values (
      v_user_id,
      p_test_payload->>'name',
      p_test_payload->>'test_type',
      (p_test_payload->>'subject_id')::uuid,
      coalesce(p_test_payload->>'source', 'user_created'),
      (p_test_payload->>'planned_date')::date,
      (p_test_payload->>'completed_date')::date,
      (p_test_payload->>'maximum_marks')::numeric,
      (p_test_payload->>'obtained_marks')::numeric,
      (p_test_payload->>'percentage')::numeric,
      (p_test_payload->>'total_questions')::integer,
      (p_test_payload->>'correct')::integer,
      (p_test_payload->>'wrong')::integer,
      (p_test_payload->>'skipped')::integer,
      'completed'
    )
    returning * into v_test;
  end if;

  -- Upsert test_topics rows
  for v_item in select * from jsonb_array_elements(coalesce(p_topic_results, '[]'::jsonb))
  loop
    insert into public.test_topics (
      user_id, test_id, topic_id,
      maximum_marks, obtained_marks, percentage,
      total_questions, correct, wrong, skipped,
      resulting_strength, resulting_confidence
    ) values (
      v_user_id,
      v_test.id,
      (v_item->>'topic_id')::uuid,
      (v_item->>'maximum_marks')::numeric,
      (v_item->>'obtained_marks')::numeric,
      (v_item->>'percentage')::numeric,
      (v_item->>'total_questions')::integer,
      (v_item->>'correct')::integer,
      (v_item->>'wrong')::integer,
      (v_item->>'skipped')::integer,
      v_item->>'resulting_strength',
      v_item->>'resulting_confidence'
    )
    on conflict (test_id, topic_id) do update set
      maximum_marks = excluded.maximum_marks,
      obtained_marks = excluded.obtained_marks,
      percentage = excluded.percentage,
      total_questions = excluded.total_questions,
      correct = excluded.correct,
      wrong = excluded.wrong,
      skipped = excluded.skipped,
      resulting_strength = excluded.resulting_strength,
      resulting_confidence = excluded.resulting_confidence;
  end loop;

  -- Apply topic mastery & adaptive schedules only for topics with topic-level evidence
  for v_sched in select * from jsonb_array_elements(coalesce(p_topic_schedules, '[]'::jsonb))
  loop
    v_topic_id := (v_sched->>'topic_id')::uuid;

    update public.topics
    set current_strength = v_sched->>'current_strength',
        mastery_confidence = v_sched->>'mastery_confidence',
        previous_long_term_verified = (v_sched->>'previous_long_term_verified')::boolean,
        needs_refresh = (v_sched->>'needs_refresh')::boolean
    where id = v_topic_id
      and user_id = v_user_id;

    -- Cancel any obsolete app-suggested pending tests for this topic
    perform public.cancel_obsolete_suggested_topic_tests(v_topic_id, v_test.id);

    -- Schedule adaptive revision cleanly without duplicating pending revisions
    if (v_sched->>'next_revision_date') is not null then
      select * into v_existing_pending_rev
      from public.revision_tasks
      where topic_id = v_topic_id
        and user_id = v_user_id
        and status = 'pending'
      limit 1;

      if v_existing_pending_rev.id is null then
        insert into public.revision_tasks (
          user_id, topic_id, revision_type, scheduled_date, status
        ) values (
          v_user_id, v_topic_id, 'long_term', (v_sched->>'next_revision_date')::date, 'pending'
        );
      elsif v_existing_pending_rev.revision_type = 'long_term' then
        update public.revision_tasks
        set scheduled_date = (v_sched->>'next_revision_date')::date
        where id = v_existing_pending_rev.id;
      end if;
    end if;

    -- Schedule next adaptive app-suggested topic test
    if (v_sched->>'next_test_date') is not null then
      insert into public.tests (
        user_id, name, test_type, subject_id, source, planned_date, status
      ) values (
        v_user_id,
        v_sched->>'next_test_name',
        'topic',
        (v_sched->>'subject_id')::uuid,
        'app_suggested',
        (v_sched->>'next_test_date')::date,
        'planned'
      )
      returning * into v_new_test;

      insert into public.test_topics (
        user_id, test_id, topic_id
      ) values (
        v_user_id, v_new_test.id, v_topic_id
      );
    end if;
  end loop;

  return to_jsonb(v_test);
end;
$$;
