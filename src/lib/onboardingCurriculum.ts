// src/lib/onboardingCurriculum.ts
//
// The three-step "Your curriculum" model behind the Dashboard's OnboardingStepsCard: which steps
// exist, what each one says, and which Discovery day to send the learner to. Pure functions, no
// data fetching, so it is easy to test. See OnboardingStepsCard.tsx for how it is shown.

export const DISCOVERY_DAY_IDS = ['day-1', 'day-2', 'day-3', 'day-4', 'day-5'] as const;
export const CORE_CERT_TYPES = [
  'ai_learning_certification',
  'ai_ready_skills_certification',
  'vibe_coding_certification',
  'web_dev_certification',
  'full_stack_certification',
] as const;

interface Step {
  key: 'discovery' | 'core' | 'explore';
  done: boolean;
  title: string;
  meta: string;
  blurb: string;
  progress?: { done: number; total: number; label: string };
  ctaLabel: string;
  ctaPath: string;
}

/** The first Discovery day not yet ticked off, or null when all five are done. */
export function nextDiscoveryDay(completed: string[]): { id: string; number: number } | null {
  const idx = DISCOVERY_DAY_IDS.findIndex(id => !completed.includes(id));
  return idx === -1 ? null : { id: DISCOVERY_DAY_IDS[idx], number: idx + 1 };
}

export function buildSteps(input: {
  discoveryDays: string[];
  /** Core steps finished (0 to 5). AI Foundations and AI-Ready Skills finish by filling their grids. */
  stepsDone: number;
  hasShortlist: boolean;
  exploring: boolean;
}): Step[] {
  const { discoveryDays, stepsDone, hasShortlist, exploring } = input;
  const daysDone = DISCOVERY_DAY_IDS.filter(id => discoveryDays.includes(id)).length;
  const discoveryDone = daysDone >= DISCOVERY_DAY_IDS.length;
  const coreDone = stepsDone >= CORE_CERT_TYPES.length;
  const nextDay = nextDiscoveryDay(discoveryDays);

  return [
    {
      key: 'discovery',
      done: discoveryDone,
      title: 'AI Discovery',
      meta: '5 days',
      blurb:
        'Learn to give AI clear instructions by making things: a robot, a character, a story and a game. ' +
        'You will use Claude and the Creative AI tools.',
      progress: { done: daysDone, total: DISCOVERY_DAY_IDS.length, label: 'days done' },
      ctaLabel: discoveryDone
        ? 'Revisit AI Discovery'
        : daysDone === 0
          ? 'Start Day 1'
          : `Continue with Day ${nextDay?.number}`,
      ctaPath: discoveryDone || !nextDay || daysDone === 0
        ? '/tutorials/ai-discovery-camp'
        : `/tutorials/ai-discovery-camp?day=${nextDay.id}`,
    },
    {
      key: 'core',
      done: coreDone,
      title: 'Core Curriculum',
      meta: '5 steps',
      blurb:
        'Five steps: AI Foundations, AI-Ready Skills, Vibe Coding, Web Development and a Full-Stack project. ' +
        'Finish a step to open the next one.',
      progress: { done: stepsDone, total: CORE_CERT_TYPES.length, label: 'steps done' },
      ctaLabel: coreDone
        ? 'Revisit the Core Curriculum'
        : stepsDone === 0
          ? 'Start the Core Curriculum'
          : 'Continue the Core Curriculum',
      ctaPath: '/tutorials/seed-to-multiplier',
    },
    {
      key: 'explore',
      done: hasShortlist,
      title: 'Explore Your Path',
      meta: 'your direction',
      blurb:
        'Think about the work and life you want. Your own curriculum grows from here, and you decide where it goes.',
      ctaLabel: exploring ? 'Continue exploring' : 'Start exploring',
      ctaPath: '/pathways',
    },
  ];
}
