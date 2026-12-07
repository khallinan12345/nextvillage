-- Phase 1 of the learner-personalization plan: one shared learner record.
--
-- user_personality_baseline already holds each learner's communication level
-- and tone/pace strategy. Two things are missing:
--
--   1. Nothing tells a measured level from the default we seed on first login.
--      Most profiles sit at level 1 only because 'v0.0-seed' sets it, so the
--      coach cannot tell "not measured yet" from "measured at 1".
--   2. Nothing remembers how a learner typically writes, what the last session
--      covered, or what to do next.
--
-- These columns add both. Access is unchanged: the existing row policies on
-- this table (own row; leaders in the same organization can read) already
-- cover new columns, and no new grants are made.

alter table public.user_personality_baseline
  add column if not exists level_source text not null default 'seed'
    check (level_source in ('seed', 'measured')),
  add column if not exists level_measured_at timestamptz,
  add column if not exists sessions_measured integer not null default 0,
  add column if not exists typical_reply_words numeric(6,1),
  add column if not exists last_session_summary text,
  add column if not exists last_session_area text,
  add column if not exists last_session_at timestamptz,
  add column if not exists next_step text;

-- Existing rows: a profile that has been updated since it was created was
-- measured by the update step; one that never changed still holds the seed.
update public.user_personality_baseline
   set level_source = 'measured',
       level_measured_at = updated_at
 where updated_at > created_at + interval '1 minute'
   and level_source = 'seed';

comment on column public.user_personality_baseline.level_source is
  'seed = default given on first login, never measured; measured = the shared update step has assessed this learner at least once.';
comment on column public.user_personality_baseline.typical_reply_words is
  'Running average of words per learner message, from sessions the update step has seen. Short replies are often hard English or a shared device, not boredom.';
