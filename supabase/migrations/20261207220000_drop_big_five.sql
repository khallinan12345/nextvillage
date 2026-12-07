-- Remove the Big Five personality scores from the learner profile.
--
-- Nothing reads them: no page, function or view. 160 of 185 rows held the same default values written
-- when a profile was created, and the rest were one-off guesses from an old model run. The shared learner
-- profile (communication level, reply length, interests, last session) replaces them, and the AI-written
-- communication and learning strategies stay. Personality scores about children that nothing uses are a
-- privacy liability with no benefit, so they are deleted rather than kept.
--
-- Also removes assessment_model / assessment_version on THIS table (they only labelled the Big Five run;
-- level_source now says whether a level is a seed or measured). The monthly assessment tables have their
-- own columns of the same name and are untouched.
--
-- No policy, index, constraint, view or function depends on these columns (checked before writing this).

ALTER TABLE public.user_personality_baseline
  DROP COLUMN IF EXISTS openness_score,
  DROP COLUMN IF EXISTS conscientiousness_score,
  DROP COLUMN IF EXISTS extraversion_score,
  DROP COLUMN IF EXISTS agreeableness_score,
  DROP COLUMN IF EXISTS neuroticism_score,
  DROP COLUMN IF EXISTS openness_evidence,
  DROP COLUMN IF EXISTS conscientiousness_evidence,
  DROP COLUMN IF EXISTS extraversion_evidence,
  DROP COLUMN IF EXISTS agreeableness_evidence,
  DROP COLUMN IF EXISTS neuroticism_evidence,
  DROP COLUMN IF EXISTS assessment_model,
  DROP COLUMN IF EXISTS assessment_version;
