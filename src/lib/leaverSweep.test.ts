import { describe, it, expect, vi } from 'vitest';
import { areaFor, assessLeaver, parseChatHistory, type LeaverProfileRow } from './leaverSweep';

const chat = (userTurns: number) => JSON.stringify(
  Array.from({ length: userTurns * 2 }, (_, i) =>
    i % 2 === 0
      ? { role: 'assistant', content: `Coach question ${i}` }
      : { role: 'user', content: `my answer number ${i} about solar panels` }));

const row = (over: Partial<LeaverProfileRow> = {}): LeaverProfileRow => ({
  communication_strategy: { preferred_tone: 'warm' },
  learning_strategy: { learning_style: 'concrete' },
  communication_level: 1,
  sessions_measured: 0,
  typical_reply_words: null,
  last_session_at: null,
  last_session_area: null,
  ...over,
});

const goodReply = (level = 2) => JSON.stringify({
  communication_strategy: { preferred_tone: 'warm and clear' },
  learning_strategy: { learning_style: 'concrete' },
  communication_level: level,
  last_session_summary: 'Worked on solar panel questions.',
  next_step: 'Describe one panel at home.',
  changes_made: 'Raised level.',
});

const cand = { user_id: 'u1', activity: 'math_skills', category_activity: 'Counting & Number Sense', ended_at: '2026-12-07T10:00:00Z' };
const deps = (reply = goodReply()) => ({
  scrub: vi.fn(async (m: any[]) => m.map((x) => ({ ...x, content: x.content.replace('solar', '[scrubbed]') }))),
  callModel: vi.fn(async () => reply),
  now: new Date('2026-12-07T12:00:00Z'),
});

describe('areaFor', () => {
  it('names the coaching pages and nothing else', () => {
    expect(areaFor('Climate Heroes Storybook', 'AI Learning')).toBe('AI Learning');
    expect(areaFor('Some title', 'Skills')).toBe('AI Ready Skills');
    expect(areaFor('english_skills', 'Oral Expression')).toBe('English Skills');
    expect(areaFor('math_skills', 'Counting')).toBe('Math Skills');
    expect(areaFor('science_skills', 'Observation')).toBe('Science Skills');
    expect(areaFor('ai_ambassadors', 'Community Impact')).toBe('AI Ambassadors');
    expect(areaFor('AI Proficiency Certification', 'Certification')).toBeNull();
    expect(areaFor('entrepreneurship_consultant', 'Community Impact')).toBeNull();
    expect(areaFor(null, null)).toBeNull();
  });
});

describe('parseChatHistory', () => {
  it('reads the stored JSON array and drops malformed entries', () => {
    const m = parseChatHistory(JSON.stringify([{ role: 'user', content: 'hi' }, { role: 'user' }, null, { role: 'assistant', content: 'yo', extra: 1 }]));
    expect(m).toEqual([{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }]);
  });
  it('treats anything that is not a JSON array as no chat', () => {
    expect(parseChatHistory(null)).toEqual([]);
    expect(parseChatHistory('')).toEqual([]);
    expect(parseChatHistory('{"a":1}')).toEqual([]);
    expect(parseChatHistory('[not json')).toEqual([]);
  });
});

describe('assessLeaver', () => {
  it('builds a measured profile update stamped with when the session ended', async () => {
    const d = deps();
    const r = await assessLeaver(cand, chat(4), row(), d);
    expect(r.status).toBe('updated');
    if (r.status !== 'updated') return;
    expect(r.area).toBe('Math Skills');
    expect(r.patch.level_source).toBe('measured');
    expect(r.patch.last_session_at).toBe('2026-12-07T10:00:00.000Z');
    expect(r.patch.level_measured_at).toBe('2026-12-07T12:00:00.000Z');
    expect(r.patch.sessions_measured).toBe(1);
    expect(r.patch.last_session_summary).toBe('Worked on solar panel questions.');
    expect(r.levelBefore).toBe(1);
    expect(r.levelAfter).toBe(2);
  });

  it('sends the model only scrubbed learner messages', async () => {
    const d = deps();
    await assessLeaver(cand, chat(3), row(), d);
    expect(d.scrub).toHaveBeenCalledTimes(1);
    const sent = d.scrub.mock.calls[0][0] as { role: string }[];
    expect(sent.every((m) => m.role === 'user')).toBe(true);
    const prompt = (d.callModel.mock.calls[0] as unknown as [string])[0];
    expect(prompt).toContain('[scrubbed]');
    expect(prompt).not.toContain('solar');
    expect(prompt).not.toContain('Coach question');
  });

  it('keeps the level within one step of where it was, whatever the model says', async () => {
    const r = await assessLeaver(cand, chat(3), row({ communication_level: 1 }), deps(goodReply(3)));
    expect(r.status === 'updated' && r.levelAfter).toBe(2);
  });

  it('does not count the same sitting twice', async () => {
    const r = await assessLeaver(cand, chat(3), row({ sessions_measured: 4, last_session_at: '2026-12-07T09:45:00Z', last_session_area: 'Math Skills' }), deps());
    expect(r.status === 'updated' && r.patch.sessions_measured).toBe(4);
  });

  it('skips a session with fewer than three learner messages without calling the model', async () => {
    const d = deps();
    const r = await assessLeaver(cand, chat(2), row(), d);
    expect(r).toEqual({ status: 'skipped', reason: 'too_few_messages' });
    expect(d.callModel).not.toHaveBeenCalled();
    expect(d.scrub).not.toHaveBeenCalled();
  });

  it('skips pages it does not cover, and learners with no profile', async () => {
    const d = deps();
    expect(await assessLeaver({ ...cand, activity: 'AI Proficiency Certification', category_activity: 'Certification' }, chat(5), row(), d))
      .toEqual({ status: 'skipped', reason: 'not_a_coaching_page' });
    expect(await assessLeaver(cand, chat(5), null, d)).toEqual({ status: 'skipped', reason: 'no_profile' });
    expect(await assessLeaver(cand, chat(5), row({ communication_strategy: null, learning_strategy: null }), d))
      .toEqual({ status: 'skipped', reason: 'no_profile' });
    expect(d.callModel).not.toHaveBeenCalled();
  });

  it('never overwrites a good profile with a bad model reply', async () => {
    const r = await assessLeaver(cand, chat(3), row(), deps('Sorry, I cannot do that.'));
    expect(r).toEqual({ status: 'skipped', reason: 'bad_model_reply' });
    const r2 = await assessLeaver(cand, chat(3), row(), deps(JSON.stringify({ communication_level: 2 })));
    expect(r2).toEqual({ status: 'skipped', reason: 'bad_model_reply' });
  });

  it('passes a model failure up so the run can report it and try again next time', async () => {
    const d = { ...deps(), callModel: vi.fn(async () => { throw new Error('overloaded'); }) };
    await expect(assessLeaver(cand, chat(3), row(), d)).rejects.toThrow('overloaded');
  });
});
