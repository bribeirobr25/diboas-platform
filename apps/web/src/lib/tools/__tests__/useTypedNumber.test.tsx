/**
 * A number typed as text (docs #415, register 5.820).
 *
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { parseAmountInput } from '@/lib/tools/amountInput';
import { useTypedNumber } from '../useTypedNumber';

function Field({ onLeave, max = 40 }: { onLeave: 'explain' | 'restore'; max?: number }) {
  const [value, setValue] = useState(12);
  const number = useTypedNumber({
    value: Math.min(value, max),
    min: 1,
    max,
    read: (text) => parseAmountInput(text, 'de'),
    format: (n) => String(n).replace('.', ','),
    onValue: setValue,
    onLeave,
  });
  return (
    <>
      <input aria-label="field" {...number.field} />
      <button onClick={() => number.set(7)}>slider</button>
      <output>{`${Math.min(value, max)} ${number.isWaiting} ${number.isInvalid}`}</output>
    </>
  );
}
const field = () => screen.getByLabelText<HTMLInputElement>('field');
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
/** What the field shows · the number behind it, "still typing", "say it is wrong". */
const state = () => `${field().value} · ${screen.getByRole('status').textContent}`;

afterEach(cleanup);

describe('useTypedNumber', () => {
  it('should keep the text as typed and give the number it stands for', () => {
    render(<Field onLeave="explain" max={9000} />);
    for (const [text, number] of [
      ['1.500', 1500],
      ['2,5', 2.5],
      ['1.500,50', 1500.5],
    ]) {
      type(text as string);
      expect(state()).toBe(`${text} · ${number} false false`);
    }
  });

  it('should wait on the way to a number, and explain only after the reader has left', () => {
    render(<Field onLeave="explain" max={9000} />);
    type('2.70');
    expect(state()).toBe('2.70 · 12 true false');
    fireEvent.blur(field());
    expect(state()).toBe('2.70 · 12 true true');
    type('2.700');
    expect(state()).toBe('2.700 · 2700 false false');
    // The next half-typed number is no mistake again until the field is left.
    fireEvent.blur(field());
    type('2.7001');
    expect(state()).toBe('2.7001 · 2700 true false');
  });

  it('should let a reader empty the field and type anew', () => {
    render(<Field onLeave="restore" />);
    type('');
    expect(state()).toBe(' · 12 true false');
    type('5');
    expect(state()).toBe('5 · 5 false false');
    type('');
    fireEvent.blur(field());
    expect(state()).toBe('5 · 5 false false');
  });

  it('should show the limit when the number is past it, and wait below the lowest', () => {
    render(<Field onLeave="restore" />);
    type('41');
    expect(state()).toBe('40 · 40 false false');
    type('0');
    expect(state()).toBe('0 · 40 true false');
  });

  it('should follow a number changed elsewhere, also in the middle of typing', () => {
    const { rerender } = render(<Field onLeave="explain" />);
    type('x');
    fireEvent.blur(field());
    fireEvent.click(screen.getByText('slider'));
    expect(state()).toBe('7 · 7 false false');
    type('30');
    rerender(<Field onLeave="explain" max={16} />);
    expect(state()).toBe('16 · 16 false false');
  });
});
