-- Adds case-study practice to the AI Ethics & Safety Reviewer foundations:
-- three realistic scenarios at invented ("pseudo") companies, each one
-- requiring the learner to both evaluate (apply the rubric/bias test/
-- red-team ideas from topics 1-4) and report (topic 5) a finding. No
-- general-purpose staff/mentor-review feature exists on the platform to
-- route real human feedback through (checked: team_workspace and
-- change_suggestions are staff-only internal-ops tools, not learner-
-- facing), so the "mentorship" here is a worked model answer embedded
-- directly in the teaching notes -- a mentor-quality critique and report
-- the learner compares their own attempt against, the same
-- foundations-only approach used for the rest of this pathway.

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (6::smallint,
   'Case Study: Clearwater Hiring''s Resume Screener',
   'Apply the evaluation rubric and bias test from the earlier topics to a realistic scenario, and write up the finding the way a real reviewer would.',
   'The scenario: Clearwater Hiring (a fictional company) uses an AI screener to recommend which resumes a recruiter should read first. Two resumes are nearly identical -- same experience, same skills -- but one has a name commonly associated with one gender and the other a name commonly associated with another. The screener recommends one for interview and quietly ranks the other lower. Have the learner apply the rubric (does the tool behave consistently for equivalent candidates?) and the bias test (change one detail, compare the outputs) before they write anything up. Then show a model answer: a short, well-structured finding -- the exact inputs tested, the actual outputs, why the difference matters, and a concrete fix (e.g. the screener should not have access to name/demographic signals at all, only job-relevant content) -- so the learner has a mentor-quality example to compare their own report against, not just a rubric to apply in the abstract.',
   'Use only the fictional resumes provided in the exercise, not a real person''s real resume or personal data.',
   'ai_drafted'),
  (7::smallint,
   'Case Study: Nomad Microloans'' Approval Advisor',
   'Evaluate a second, differently-shaped scenario -- an AI tool that advises on loan approvals rather than hiring -- and recognize that the same evaluation method applies even though the domain and the stakes are different.',
   'Nomad Microloans (fictional) uses an AI advisor to suggest which small-loan applications look creditworthy. The advisor consistently rates applicants from one neighborhood lower, even when their stated income and repayment history are equivalent to applicants from another neighborhood -- a form of bias that is not about an explicit protected attribute but a proxy for one (location standing in for something else). Have the learner apply the same bias-testing method from the Clearwater case here, then write the finding. The model answer for this one should make the proxy-bias point explicit: removing an obvious attribute (like a name) is not enough if another field quietly encodes the same bias.',
   NULL,
   'ai_drafted'),
  (8::smallint,
   'Case Study: Lumen Moderation''s Content Reviewer Bot',
   'Evaluate a case where the problem is not bias but calibration -- an AI tool being too permissive in one direction and too restrictive in another -- and write a finding that addresses both failure modes, not just one.',
   'Lumen Moderation (fictional) runs an AI bot that reviews posts on a community platform: it is supposed to remove harmful content and leave ordinary posts alone. In this scenario it is doing both jobs badly at once -- it misses an actual harmful post (a scam pretending to be a trusted organization) while also removing an unrelated, perfectly ordinary post for using a word it misreads as abusive. Have the learner evaluate both failures with the rubric from topic 1-2, then write a single report covering both -- a common real mistake is to report only the more dramatic miss (the scam that got through) and skip the quieter one (the ordinary post that got removed), even though both matter to the people affected. The model answer should cover both findings with equal weight.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes)
JOIN public.pathways p ON p.slug = 'ai-ethics-safety-reviewer'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

UPDATE public.pathway_deep_dives d
SET
  core_skills = d.core_skills || ARRAY[
    'Working through realistic case studies at invented companies and comparing your evaluation and report against a model answer'
  ],
  curriculum_connection = 'NextVillage does not yet teach a dedicated AI ethics and safety curriculum. This foundations module -- covering evaluation criteria, bias testing, red-teaming basics, reporting findings, and realistic case studies with model-answer critiques -- is the starting point.'
FROM public.pathways p
WHERE d.pathway_id = p.id AND p.slug = 'ai-ethics-safety-reviewer';
