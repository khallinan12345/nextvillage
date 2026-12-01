-- Cybersecurity pathway: adds breadth (network security, cryptography,
-- phishing/social-engineering, incident response) around the existing
-- Security & Safety lab, which stays the pathway's hands-on core -- the lab
-- is genuinely about detecting insecurities (secrets, auth, injection, RLS,
-- supply-chain, repo hardening). The new content fills the surrounding
-- foundational topics a cybersecurity pathway needs but a training lab
-- isn't the right tool to teach, via the generic trade-curriculum engine
-- (foundations-only, no new interactive tool -- deep new labs for
-- crypto/network/incident-response would be real build cost for a narrow
-- slice of learners; the existing lab already covers "detection").

-- 1. Wire the existing "AI Cybersecurity Specialist" pathway into the
-- generic /trades/:slug engine.
UPDATE public.pathways
SET slug = 'cybersecurity', curriculum_status = 'foundation_exists',
    curriculum_note = 'Security & Safety trainer covers hands-on detection; paired with foundations on networks, cryptography, phishing, and incident response.'
WHERE name = 'AI Cybersecurity Specialist';

-- 2. Foundational topics (ai_drafted) at /trades/cybersecurity.
INSERT INTO public.trade_curriculum_topics
  (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, v.status
FROM (VALUES
  (1::smallint,
   'Detecting Insecure Systems and Code',
   'Recognize the handful of mistakes behind most real-world breaches: exposed secrets, weak authentication, untrusted input (XSS/SQL injection), missing access controls, and risky dependencies.',
   'This is the heart of the job -- a cybersecurity specialist spends most of their time finding these mistakes before an attacker does, not inventing new attacks. Walk through each category with a real (if simple) example. Then send learners to practice it for real: the Security & Safety lab plants exactly these mistakes in a sample repo for learners to find and fix.',
   'Only practice these techniques against the sandboxed lab repo or systems you own or are explicitly authorized to test -- never against a real site, app, or network without permission.',
   'ai_drafted'),
  (2::smallint,
   'Network and Cloud Security Basics',
   'Explain, at a working level, how firewalls, VPNs, HTTPS/TLS, and the principle of least privilege keep a network and its cloud services from being an easy target.',
   'Keep this conceptual: what a firewall decides to block and why, why a plain HTTP login page is dangerous, what "least privilege" means in practice (a support account should not be able to delete the database). Relate it back to RLS from the Security & Safety lab as a cloud-native example of least privilege.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Cryptography Fundamentals',
   'Understand the difference between encryption (reversible, protects data in transit/at rest) and hashing (one-way, protects passwords), and why nobody should write their own crypto.',
   'Use the Security & Safety lab''s password-hashing material as the concrete anchor, then widen out: what TLS is actually doing when a browser shows a lock icon, why "we encrypted the password" is the wrong phrase, and why every real system uses a well-reviewed library instead of a homemade algorithm.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Phishing and Social Engineering Awareness',
   'Recognize common phishing, pretexting, and business-email-compromise patterns, and understand why attackers target people, not just code.',
   'Walk through 2-3 real-looking phishing email examples and what gives them away (urgency, a mismatched sender domain, a request to bypass normal process). Make the point explicit: the best-written code in the world does not stop someone from being tricked into handing over a password.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Incident Response Basics',
   'Walk through the basic lifecycle of responding to a suspected security incident: contain it, assess what happened, notify the right people, document it, and fix the root cause.',
   'Use a simple scenario (a leaked API key, like the lab''s own "When a Secret Leaks" exercise) and walk through what happens next in a real team: rotate the credential, check what it was used for, tell whoever needs to know, write it down so it does not happen the same way twice.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'cybersecurity'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

-- 3. Make room for a new plan step 3 (foundations, before the hands-on
-- lab) by shifting the existing certification/practice steps down. Done in
-- descending order so no two rows share a step_number mid-migration.
UPDATE public.pathway_plan_steps SET step_number = 6
WHERE pathway_id = (SELECT id FROM public.pathways WHERE slug = 'cybersecurity') AND step_number = 5;

UPDATE public.pathway_plan_steps SET step_number = 5
WHERE pathway_id = (SELECT id FROM public.pathways WHERE slug = 'cybersecurity') AND step_number = 4;

UPDATE public.pathway_plan_steps SET step_number = 4
WHERE pathway_id = (SELECT id FROM public.pathways WHERE slug = 'cybersecurity') AND step_number = 3;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, 3::smallint, 'Learn the fundamentals around the job',
  'Work through networks, cryptography, phishing, and incident response -- the context a cybersecurity specialist needs beyond spotting bugs.',
  '/trades/cybersecurity', 'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'cybersecurity'
ON CONFLICT (pathway_id, step_number) DO NOTHING;

-- 4. Deep-dive: broaden core_skills and point learners at the foundations
-- page first, then the hands-on lab (set by the plan steps above).
UPDATE public.pathway_deep_dives d
SET
  core_skills = d.core_skills || ARRAY[
    'Understanding network and cloud security basics',
    'Applying cryptography fundamentals (encryption vs. hashing)',
    'Recognizing phishing and social-engineering attacks',
    'Following the basic incident-response lifecycle'
  ],
  curriculum_connection = 'NextVillage pairs the hands-on Security & Safety lab -- where learners find and fix planted security mistakes -- with foundational lessons on networks, cryptography, phishing, and incident response. Still not a full specialist curriculum, but a fuller one than the lab alone.',
  next_step_label = 'Start with Cybersecurity Foundations',
  next_step_path = '/trades/cybersecurity',
  status = 'ai_drafted'
FROM public.pathways p
WHERE d.pathway_id = p.id AND p.slug = 'cybersecurity';
