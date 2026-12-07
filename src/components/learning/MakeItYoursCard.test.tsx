import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MakeItYoursCard from './MakeItYoursCard';
import { buildPrompt } from '../../lib/makeItYours';

describe('MakeItYoursCard', () => {
  it('names the interest and hands the prompt back when picked', () => {
    const prompt = buildPrompt('music', 'creativity')!;
    const onPick = vi.fn();
    render(<MakeItYoursCard prompt={prompt} onPick={onPick} />);
    expect(screen.getByText('Make it yours: your favorite musician')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Make it mine' }));
    expect(onPick).toHaveBeenCalledWith(prompt);
  });
});
