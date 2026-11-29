-- AI-drafted deep-dive and learning-plan content for the remaining 16
-- "foundation_exists" pathways (every one that doesn't already have this
-- content). Grounded in real existing routes; where NextVillage doesn't
-- teach a close match yet, the deep dive says so honestly, same as the
-- Community AI Trainer content. Pending Kevin's review before publish, same
-- ai_drafted -> published gate as the rest of this content.

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  -- AI-Assisted Data / Research Analyst
  ('AI-Assisted Data / Research Analyst', 1::smallint, 'Learn what AI can and cannot do', 'Work through the AI Proficiency module: what AI is good at, where it makes mistakes, and how to check its answers.', '/learning/ai'),
  ('AI-Assisted Data / Research Analyst', 2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  ('AI-Assisted Data / Research Analyst', 3::smallint, 'Practice applying AI to a real question', 'Work through AI Workflow / Prompt Design practice, using a real local question as your example.', '/tech-skills/ai-workflow-development'),
  ('AI-Assisted Data / Research Analyst', 4::smallint, 'Earn your certification', 'Show what you have learned and earn the AI Ready Skills certification.', '/certifications/ai-ready-skills'),
  ('AI-Assisted Data / Research Analyst', 5::smallint, 'Practice explaining your findings', 'Practice presenting what you found to a peer in Together Learning.', '/playground/together'),

  -- AI-Assisted Software / App Developer
  ('AI-Assisted Software / App Developer', 1::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  ('AI-Assisted Software / App Developer', 2::smallint, 'Build your first project with AI help', 'Work through Vibe Coding, building something real with AI as your coding partner.', '/tech-skills/vibe-coding'),
  ('AI-Assisted Software / App Developer', 3::smallint, 'Learn real web development', 'Work through the Web Development module.', '/tech-skills/web-development'),
  ('AI-Assisted Software / App Developer', 4::smallint, 'Go full-stack', 'Work through Full-Stack Development to build and connect a complete app.', '/tech-skills/full-stack-development'),
  ('AI-Assisted Software / App Developer', 5::smallint, 'Earn your certification', 'Show what you have learned and earn the Full-Stack certification.', '/certifications/full-stack-certification'),
  ('AI-Assisted Software / App Developer', 6::smallint, 'Share what you built', 'Show your project to a peer in Together Learning.', '/playground/together'),

  -- AI Cybersecurity Specialist
  ('AI Cybersecurity Specialist', 1::smallint, 'Learn what AI can and cannot do', 'Work through the AI Proficiency module.', '/learning/ai'),
  ('AI Cybersecurity Specialist', 2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  ('AI Cybersecurity Specialist', 3::smallint, 'Learn to keep systems and data safe', 'Work through the Security & Safety module — the closest foundation NextVillage teaches today for this role.', '/tech-skills/security-safety'),
  ('AI Cybersecurity Specialist', 4::smallint, 'Earn your certification', 'Show what you have learned and earn the Security & Safety certification.', '/certifications/security-safety'),
  ('AI Cybersecurity Specialist', 5::smallint, 'Practice explaining a risk to someone', 'Practice explaining a digital safety risk in plain language in Together Learning.', '/playground/together'),

  -- AI Data Curator / Annotator
  ('AI Data Curator / Annotator', 1::smallint, 'Learn what AI can and cannot do', 'Work through the AI Proficiency module — judging where AI gets things wrong is most of this job.', '/learning/ai'),
  ('AI Data Curator / Annotator', 2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  ('AI Data Curator / Annotator', 3::smallint, 'Earn your certification', 'Show what you have learned and earn the AI Ready Skills certification.', '/certifications/ai-ready-skills'),
  ('AI Data Curator / Annotator', 4::smallint, 'Practice explaining a data problem', 'Practice explaining why an AI answer was wrong, clearly, in Together Learning.', '/playground/together'),

  -- AI Workflow / Prompt Designer
  ('AI Workflow / Prompt Designer', 1::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  ('AI Workflow / Prompt Designer', 2::smallint, 'Practice designing AI workflows', 'Work through AI Workflow / Prompt Design practice.', '/tech-skills/ai-workflow-development'),
  ('AI Workflow / Prompt Designer', 3::smallint, 'Ground it in business value', 'Work through AI for Business, so your workflows actually solve a real problem.', '/tech-skills/ai-for-business'),
  ('AI Workflow / Prompt Designer', 4::smallint, 'Earn your certification', 'Show what you have learned and earn the AI Workflow Design certification.', '/certifications/ai-workflow-dev'),
  ('AI Workflow / Prompt Designer', 5::smallint, 'Practice explaining a workflow to someone', 'Practice walking a non-technical business owner through what you built, in Together Learning.', '/playground/together'),

  -- Bookkeeper / Accountant
  ('Bookkeeper / Accountant', 1::smallint, 'Learn the money fundamentals', 'Work through the Financial Literacy module.', '/learning/financial-literacy'),
  ('Bookkeeper / Accountant', 2::smallint, 'Build AI-tool fluency', 'Work through the AI Ready Skills module, for the AI-assisted bookkeeping tools this role uses.', '/learning/skills'),
  ('Bookkeeper / Accountant', 3::smallint, 'Earn your certification', 'Show what you have learned and earn the Financial Literacy certification.', '/certifications/financial-literacy'),
  ('Bookkeeper / Accountant', 4::smallint, 'Practice explaining numbers simply', 'Practice explaining a set of numbers to a business owner in Together Learning.', '/playground/together'),

  -- Cooperative / Credit Union Manager
  ('Cooperative / Credit Union Manager', 1::smallint, 'Learn the money fundamentals', 'Work through the Financial Literacy module.', '/learning/financial-literacy'),
  ('Cooperative / Credit Union Manager', 2::smallint, 'Build AI-tool fluency', 'Work through the AI Ready Skills module, for the AI-assisted credit and risk tools this role uses.', '/learning/skills'),
  ('Cooperative / Credit Union Manager', 3::smallint, 'Earn your certification', 'Show what you have learned and earn the Financial Literacy certification.', '/certifications/financial-literacy'),
  ('Cooperative / Credit Union Manager', 4::smallint, 'Practice explaining a decision to a group', 'Practice explaining a financial decision fairly to a group in Together Learning.', '/playground/together'),

  -- Savings-Group / Microfinance Organizer
  ('Savings-Group / Microfinance Organizer', 1::smallint, 'Learn the money fundamentals', 'Work through the Financial Literacy module.', '/learning/financial-literacy'),
  ('Savings-Group / Microfinance Organizer', 2::smallint, 'Build AI-tool fluency', 'Work through the AI Ready Skills module, for the tracking and risk-flagging tools this role uses.', '/learning/skills'),
  ('Savings-Group / Microfinance Organizer', 3::smallint, 'Earn your certification', 'Show what you have learned and earn the Financial Literacy certification.', '/certifications/financial-literacy'),
  ('Savings-Group / Microfinance Organizer', 4::smallint, 'Practice organizing a savings plan', 'Practice explaining a savings plan clearly to a group in Together Learning.', '/playground/together'),

  -- Local Journalist / Community Media Producer
  ('Local Journalist / Community Media Producer', 1::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module, for AI-assisted research, transcription, and drafting.', '/learning/skills'),
  ('Local Journalist / Community Media Producer', 2::smallint, 'Practice creating real content', 'Work through AI Content Creation, checking every AI draft before it is published.', '/tech-skills/ai-content-creation'),
  ('Local Journalist / Community Media Producer', 3::smallint, 'Earn your certification', 'Show what you have learned and earn the AI Content Creation certification.', '/certifications/ai-content-creation'),
  ('Local Journalist / Community Media Producer', 4::smallint, 'Share a story with someone', 'Practice sharing a real story with a peer in Together Learning.', '/playground/together'),

  -- Translator / Local-Language Content Creator
  ('Translator / Local-Language Content Creator', 1::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module, for AI translation drafting and where it gets local meaning wrong.', '/learning/skills'),
  ('Translator / Local-Language Content Creator', 2::smallint, 'Practice creating real content', 'Work through AI Content Creation, correcting AI drafts in your own local language.', '/tech-skills/ai-content-creation'),
  ('Translator / Local-Language Content Creator', 3::smallint, 'Earn your certification', 'Show what you have learned and earn the AI Content Creation certification.', '/certifications/ai-content-creation'),
  ('Translator / Local-Language Content Creator', 4::smallint, 'Practice translating something real', 'Practice translating something real for a peer in Together Learning.', '/playground/together'),

  -- Writer / Storyteller
  ('Writer / Storyteller', 1::smallint, 'Build your English foundation', 'Work through the English Skills module.', '/english-skills'),
  ('Writer / Storyteller', 2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module, for drafting and editing with AI as an assistant.', '/learning/skills'),
  ('Writer / Storyteller', 3::smallint, 'Practice creating real content', 'Work through AI Content Creation, rewriting AI drafts in your own voice.', '/tech-skills/ai-content-creation'),
  ('Writer / Storyteller', 4::smallint, 'Earn your certification', 'Show what you have learned and earn the AI Content Creation certification.', '/certifications/ai-content-creation'),
  ('Writer / Storyteller', 5::smallint, 'Share your story with someone', 'Practice sharing a finished piece with a peer in Together Learning.', '/playground/together'),

  -- Adult Literacy / Life Skills Facilitator
  ('Adult Literacy / Life Skills Facilitator', 1::smallint, 'Build your own English foundation', 'Work through the English Skills module.', '/english-skills'),
  ('Adult Literacy / Life Skills Facilitator', 2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module, for the reading-level-adaptive materials this role uses.', '/learning/skills'),
  ('Adult Literacy / Life Skills Facilitator', 3::smallint, 'Practice teaching someone', 'Practice teaching patiently, at an adult learner''s own pace, in Together Learning.', '/playground/together'),

  -- Peacebuilding / Conflict Resolution Worker
  ('Peacebuilding / Conflict Resolution Worker', 1::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module, understanding AI as one input, never a decision-maker.', '/learning/skills'),
  ('Peacebuilding / Conflict Resolution Worker', 2::smallint, 'Learn to use AI safely and responsibly', 'Work through the Security & Safety module.', '/tech-skills/security-safety'),
  ('Peacebuilding / Conflict Resolution Worker', 3::smallint, 'Practice a real conversation', 'Practice leading a calm, structured conversation with a peer in Together Learning.', '/playground/together'),

  -- Peer Mental Health Support Worker
  ('Peer Mental Health Support Worker', 1::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module, understanding AI as a training aid, never a stand-in for human judgment.', '/learning/skills'),
  ('Peer Mental Health Support Worker', 2::smallint, 'Learn to use AI safely and responsibly', 'Work through the Security & Safety module.', '/tech-skills/security-safety'),
  ('Peer Mental Health Support Worker', 3::smallint, 'Practice a real supportive conversation', 'Practice a difficult conversation with a peer in Together Learning before having it for real.', '/playground/together'),

  -- Agribusiness Entrepreneur
  ('Agribusiness Entrepreneur', 1::smallint, 'Learn the money fundamentals', 'Work through the Financial Literacy module.', '/learning/financial-literacy'),
  ('Agribusiness Entrepreneur', 2::smallint, 'Build AI-tool fluency', 'Work through the AI Ready Skills module, for the AI price and demand forecasting tools this role uses.', '/learning/skills'),
  ('Agribusiness Entrepreneur', 3::smallint, 'Earn your certification', 'Show what you have learned and earn the Financial Literacy certification.', '/certifications/financial-literacy'),
  ('Agribusiness Entrepreneur', 4::smallint, 'Practice pitching your business idea', 'Practice pitching your business idea to a peer in Together Learning.', '/playground/together'),

  -- Food Storage / Distribution Worker
  ('Food Storage / Distribution Worker', 1::smallint, 'Build AI-tool fluency', 'Work through the AI Ready Skills module, for the AI demand-forecasting tools this role uses.', '/learning/skills'),
  ('Food Storage / Distribution Worker', 2::smallint, 'Learn the money fundamentals', 'Work through the Financial Literacy module, for the business side of distribution.', '/learning/financial-literacy'),
  ('Food Storage / Distribution Worker', 3::smallint, 'Practice explaining a distribution plan', 'Practice explaining a plan to reduce waste to a peer in Together Learning.', '/playground/together')
) AS v(name, step_number, title, description, next_step_path)
JOIN public.pathways p ON p.name = v.name
ON CONFLICT (pathway_id, step_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT p.id, v.day_in_the_work, v.core_skills, v.curriculum_connection, v.next_step_label, v.next_step_path, 'ai_drafted'
FROM (VALUES
  ('AI-Assisted Data / Research Analyst',
   'An AI-assisted analyst spends the day turning real local questions into answers: pulling together information, using AI tools to spot patterns, and checking the AI''s work before sharing it with decision-makers.',
   ARRAY['Asking AI tools clear, useful questions', 'Spotting where AI gets things wrong', 'Organizing information so others can use it', 'Explaining findings in plain language'],
   'NextVillage teaches the foundation for this through AI Proficiency and AI Ready Skills, then you practice applying AI to real workflows in AI Workflow / Prompt Design practice.',
   'Start with AI Proficiency', '/learning/ai'),

  ('AI-Assisted Software / App Developer',
   'An AI-assisted developer spends the day building real tools - websites, small apps, simple games - working alongside AI as a coding partner, testing what it builds, and fixing what the AI gets wrong.',
   ARRAY['Working with AI as a coding partner', 'Testing and fixing real code', 'Building a website or app from scratch', 'Explaining what you built to someone else'],
   'NextVillage teaches the foundation for this through AI Ready Skills, then real building practice through Vibe Coding, Web Development, and Full-Stack Development.',
   'Start with AI Ready Skills', '/learning/skills'),

  ('AI Cybersecurity Specialist',
   'An AI cybersecurity specialist spends the day protecting local systems and data: watching for suspicious activity, helping people avoid scams, and using AI-powered tools to catch threats earlier.',
   ARRAY['Spotting common digital threats and scams', 'Using AI tools to help detect risk', 'Protecting personal and business information', 'Teaching others to stay safe online'],
   'NextVillage does not yet teach a full cybersecurity specialist curriculum. The closest foundation it teaches today is the Security & Safety module, alongside AI Proficiency and AI Ready Skills.',
   'Start with Security & Safety', '/tech-skills/security-safety'),

  ('AI Data Curator / Annotator',
   'An AI data curator spends the day reviewing and labeling the examples that teach AI models - correcting mistakes, flagging bad data, and helping make AI more accurate for everyone who uses it.',
   ARRAY['Judging whether an AI answer is right or wrong', 'Careful, consistent attention to detail', 'Understanding how AI models learn from data', 'Explaining a data problem clearly'],
   'NextVillage does not yet teach a dedicated data-annotation curriculum. The closest foundation it teaches today is AI Proficiency and AI Ready Skills - understanding how AI works and where it gets things wrong is most of this job.',
   'Start with AI Proficiency', '/learning/ai'),

  ('AI Workflow / Prompt Designer',
   'An AI workflow designer spends the day making AI tools actually usable for someone else: building clear prompts and workflows a shopkeeper or teacher can use without having to become a technical expert themselves.',
   ARRAY['Designing clear, reliable prompts', 'Building a repeatable AI workflow', 'Testing with a real, non-technical user', 'Explaining an AI tool in plain language'],
   'NextVillage teaches the foundation for this through AI Ready Skills, then real workflow-design practice, grounded in business value through AI for Business.',
   'Start with AI Ready Skills', '/learning/skills'),

  ('Bookkeeper / Accountant',
   'A bookkeeper spends the day keeping a business''s money organized and honest: recording transactions, reconciling accounts, and using AI tools to catch errors before they become real problems.',
   ARRAY['Recording and organizing transactions accurately', 'Using AI tools to help reconcile accounts', 'Spotting errors and unusual activity', 'Explaining numbers to a business owner simply'],
   'NextVillage teaches the foundation for this through the Financial Literacy module, alongside AI Ready Skills for the AI-assisted bookkeeping tools the role uses.',
   'Start with Financial Literacy', '/learning/financial-literacy'),

  ('Cooperative / Credit Union Manager',
   'A cooperative manager spends the day looking after money that belongs to a whole group: approving loans fairly, using AI tools to flag risk, and making sure every member can trust how shared funds are managed.',
   ARRAY['Managing shared financial resources fairly', 'Using AI tools to support credit and risk decisions', 'Clear recordkeeping and reporting', 'Explaining financial decisions to a group'],
   'NextVillage teaches the foundation for this through the Financial Literacy module, alongside AI Ready Skills for the AI-assisted risk and fraud tools the role uses.',
   'Start with Financial Literacy', '/learning/financial-literacy'),

  ('Savings-Group / Microfinance Organizer',
   'A savings-group organizer spends the day helping neighbors build financial resilience together: tracking contributions, using AI tools to flag risk early, and keeping the group''s trust in how funds are handled.',
   ARRAY['Tracking group contributions accurately', 'Using AI tools to flag risk early', 'Organizing and leading a group meeting', 'Explaining a savings plan clearly'],
   'NextVillage teaches the foundation for this through the Financial Literacy module, alongside AI Ready Skills for the tracking and risk-flagging tools the role uses.',
   'Start with Financial Literacy', '/learning/financial-literacy'),

  ('Local Journalist / Community Media Producer',
   'A community media producer spends the day keeping people informed: researching a story, using AI to help transcribe and draft, then checking every fact before anyone else reads or hears it.',
   ARRAY['Researching a story thoroughly', 'Using AI for transcription and drafting, then checking it', 'Writing clearly for your community', 'Producing content people actually read or watch'],
   'NextVillage teaches the foundation for this through AI Ready Skills, then real content-creation practice.',
   'Start with AI Ready Skills', '/learning/skills'),

  ('Translator / Local-Language Content Creator',
   'A translator spends the day making information usable in a local language: starting from an AI translation draft, then fixing the places AI gets local meaning wrong, so the result actually makes sense to real readers.',
   ARRAY['Judging where an AI translation gets local meaning wrong', 'Writing naturally in a local language', 'Fact-checking translated content', 'Explaining a corrected translation to others'],
   'NextVillage teaches the foundation for this through AI Ready Skills, then real content-creation practice.',
   'Start with AI Ready Skills', '/learning/skills'),

  ('Writer / Storyteller',
   'A writer spends the day shaping real stories: drafting with AI as an assistant, then rewriting in their own voice so the history and culture they are preserving actually sounds like their community.',
   ARRAY['Drafting and editing with AI as an assistant', 'Writing in your own clear voice', 'Preserving real local history and culture', 'Sharing a finished piece with others'],
   'NextVillage teaches the foundation for this through English Skills and AI Ready Skills, then real content-creation practice.',
   'Start with English Skills', '/english-skills'),

  ('Adult Literacy / Life Skills Facilitator',
   'An adult literacy facilitator spends the day helping adults build skills they missed earlier in life - reading, writing, everyday life skills - using AI tools to adapt material to each learner''s own level.',
   ARRAY['Teaching patiently, at an adult learner''s own pace', 'Using AI tools to adapt material to someone''s reading level', 'Building confidence in someone who feels behind', 'Explaining things in plain, encouraging language'],
   'NextVillage does not yet teach a dedicated adult-literacy curriculum. The closest foundation it teaches today is English Skills and AI Ready Skills - then you practice teaching in Together Learning.',
   'Start with English Skills', '/english-skills'),

  ('Peacebuilding / Conflict Resolution Worker',
   'A peacebuilding worker spends the day helping a community talk through real tension before it turns destructive - listening carefully, staying neutral, and using AI only as one input alongside their own judgment, never as the decision-maker.',
   ARRAY['Listening carefully and staying neutral', 'Reading AI pattern-monitoring as one input, not a verdict', 'Leading a calm, structured conversation', 'Helping two sides find common ground'],
   'NextVillage does not yet teach a dedicated peacebuilding curriculum. The closest foundation it teaches today is AI Ready Skills and Security & Safety - then you practice real conversation in Together Learning.',
   'Start with AI Ready Skills', '/learning/skills'),

  ('Peer Mental Health Support Worker',
   'A peer mental health support worker spends the day offering real support where professional care is scarce - listening, encouraging, and knowing their limits - practicing difficult conversations with an AI role-play partner before ever having them for real.',
   ARRAY['Listening without judgment', 'Knowing when to encourage someone toward professional help', 'Practicing hard conversations safely before having them for real', 'Keeping AI as a training aid only, never a stand-in for human judgment'],
   'NextVillage does not yet teach a dedicated mental-health curriculum. The closest foundation it teaches today is AI Ready Skills and Security & Safety - then you practice real conversation in Together Learning.',
   'Start with AI Ready Skills', '/learning/skills'),

  ('Agribusiness Entrepreneur',
   'An agribusiness entrepreneur spends the day turning local produce into a real business: using AI tools to forecast prices and demand, managing the money carefully, and building something that creates jobs for others too.',
   ARRAY['Using AI tools to forecast prices and demand', 'Managing business money carefully', 'Processing or selling a local product', 'Pitching a business idea clearly'],
   'NextVillage teaches the foundation for this through the Financial Literacy module, alongside AI Ready Skills for the AI forecasting tools the role uses.',
   'Start with Financial Literacy', '/learning/financial-literacy'),

  ('Food Storage / Distribution Worker',
   'A food storage and distribution worker spends the day keeping food moving efficiently from farm to family - using AI demand forecasts to cut spoilage and waste, and organizing storage and delivery so less goes to waste.',
   ARRAY['Using AI demand forecasts to plan storage', 'Organizing efficient storage and distribution', 'Reducing waste and spoilage', 'Explaining a distribution plan to others'],
   'NextVillage teaches the foundation for this through AI Ready Skills, alongside the Financial Literacy module for the business side of distribution.',
   'Start with AI Ready Skills', '/learning/skills')
) AS v(name, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path)
JOIN public.pathways p ON p.name = v.name
ON CONFLICT (pathway_id) DO NOTHING;
