// src/components/learning/MakeItYoursCard.tsx
//
// A card that sits among the ready-made activities on AI Learning and AI Ready Skills and
// invites the learner to build their own activity around something they care about. See
// src/lib/makeItYours.ts for why. Clicking it hands the prompt to the page, which opens its
// existing Create Your Own form already filled in.

import React from 'react';
import { Sparkles } from 'lucide-react';
import type { MakeItYoursPrompt } from '../../lib/makeItYours';

interface Props {
  prompt: MakeItYoursPrompt;
  onPick: (prompt: MakeItYoursPrompt) => void;
}

const MakeItYoursCard: React.FC<Props> = ({ prompt, onPick }) => (
  <div
    data-testid={`make-it-yours-${prompt.id}`}
    className="flex items-center gap-4 p-6 bg-amber-50/60 border-l-4 border-l-amber-400"
  >
    <span className="text-3xl flex-shrink-0" aria-hidden="true">{prompt.emoji}</span>
    <div className="flex-1 min-w-0">
      <h4 className="text-lg font-medium text-ink flex flex-wrap items-center gap-2">
        {prompt.headline}
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-100 border border-amber-200 rounded-full px-2 py-0.5">
          <Sparkles size={12} /> Your own
        </span>
      </h4>
      <p className="text-base text-muted mt-1">{prompt.blurb}</p>
    </div>
    <button
      type="button"
      onClick={() => onPick(prompt)}
      className="flex-shrink-0 rounded-lg bg-amber-500 text-white text-sm font-semibold px-4 py-2 hover:bg-amber-600 transition-colors"
    >
      Make it mine
    </button>
  </div>
);

export default MakeItYoursCard;
