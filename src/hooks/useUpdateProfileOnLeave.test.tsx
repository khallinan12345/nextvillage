import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useUpdateProfileOnLeave, IDLE_MS } from './useUpdateProfileOnLeave';

// The hook imports helpers from learnerProfile, which imports the Supabase and
// chat clients. Mock them so nothing touches a network.
vi.mock('../lib/supabaseClient', () => ({ supabase: {} }));
vi.mock('../lib/chatClient', () => ({ chatJSON: vi.fn() }));

const learner = (n: number) => [
  { role: 'assistant', content: 'Hello' },
  ...Array.from({ length: n }, (_, i) => ({ role: 'user', content: `message ${i}` })),
];

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useUpdateProfileOnLeave', () => {
  it('fires once after the learner has been quiet for the idle time', () => {
    const onLeave = vi.fn();
    renderHook(() => useUpdateProfileOnLeave({ enabled: true, messages: learner(3), onLeave }));
    vi.advanceTimersByTime(IDLE_MS - 1);
    expect(onLeave).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('restarts the clock each time the learner writes', () => {
    const onLeave = vi.fn();
    const { rerender } = renderHook(
      ({ n }) => useUpdateProfileOnLeave({ enabled: true, messages: learner(n), onLeave }),
      { initialProps: { n: 3 } },
    );
    vi.advanceTimersByTime(IDLE_MS - 1000);
    rerender({ n: 4 });
    vi.advanceTimersByTime(IDLE_MS - 1000);
    expect(onLeave).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('does nothing until the learner has written enough', () => {
    const onLeave = vi.fn();
    const { unmount } = renderHook(() => useUpdateProfileOnLeave({ enabled: true, messages: learner(2), onLeave }));
    vi.advanceTimersByTime(IDLE_MS * 3);
    setVisibility('hidden');
    unmount();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('does nothing when not enabled', () => {
    const onLeave = vi.fn();
    const { unmount } = renderHook(() => useUpdateProfileOnLeave({ enabled: false, messages: learner(5), onLeave }));
    vi.advanceTimersByTime(IDLE_MS * 2);
    setVisibility('hidden');
    unmount();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('fires when the tab is hidden, but not when it becomes visible', () => {
    const onLeave = vi.fn();
    renderHook(() => useUpdateProfileOnLeave({ enabled: true, messages: learner(4), onLeave }));
    setVisibility('visible');
    expect(onLeave).not.toHaveBeenCalled();
    setVisibility('hidden');
    expect(onLeave).toHaveBeenCalledTimes(1);
    setVisibility('visible');
  });

  it('fires when the page is closed', () => {
    const onLeave = vi.fn();
    renderHook(() => useUpdateProfileOnLeave({ enabled: true, messages: learner(4), onLeave }));
    window.dispatchEvent(new Event('pagehide'));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('fires when the learner navigates away inside the app', () => {
    const onLeave = vi.fn();
    const { unmount } = renderHook(() => useUpdateProfileOnLeave({ enabled: true, messages: learner(4), onLeave }));
    unmount();
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('uses the latest callback, not the one from the first render', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(
      ({ cb }) => useUpdateProfileOnLeave({ enabled: true, messages: learner(3), onLeave: cb }),
      { initialProps: { cb: first } },
    );
    rerender({ cb: second });
    vi.advanceTimersByTime(IDLE_MS);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('swallows an error from the callback', () => {
    const onLeave = vi.fn(() => { throw new Error('boom'); });
    renderHook(() => useUpdateProfileOnLeave({ enabled: true, messages: learner(3), onLeave }));
    expect(() => vi.advanceTimersByTime(IDLE_MS)).not.toThrow();
  });

  it('stops listening after unmount', () => {
    const onLeave = vi.fn();
    const { unmount } = renderHook(() => useUpdateProfileOnLeave({ enabled: true, messages: learner(3), onLeave }));
    unmount();
    onLeave.mockClear();
    setVisibility('hidden');
    window.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(IDLE_MS * 2);
    expect(onLeave).not.toHaveBeenCalled();
  });
});
