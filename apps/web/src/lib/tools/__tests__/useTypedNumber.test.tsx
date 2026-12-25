/**
 * A number typed as text (docs #415, register 5.820).
 *
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupportedLocale } from '@diboas/i18n/config';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { parseAmountInput } from '@/lib/tools/amountInput';
import { useControlledAmount, useTypedNumber } from '../useTypedNumber';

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

  it('should explain only when a press has ended: the message moves what is pressed', () => {
    vi.useFakeTimers();
    render(<Field onLeave="explain" max={9000} />);
    const button = screen.getByRole('button');
    type('2.70');
    fireEvent.mouseDown(button);
    fireEvent.blur(field());
    expect(state()).toBe('2.70 · 12 true false');
    fireEvent.mouseUp(button);
    // The click comes now, before anything has moved.
    expect(state()).toBe('2.70 · 12 true false');
    act(() => void vi.runAllTimers());
    expect(state()).toBe('2.70 · 12 true true');
    vi.useRealTimers();
  });

  it('should not call the next number wrong when the press has set one with the slider', () => {
    vi.useFakeTimers();
    render(<Field onLeave="explain" max={9000} />);
    type('2.70');
    fireEvent.mouseDown(screen.getByRole('button'));
    fireEvent.blur(field());
    fireEvent.click(screen.getByRole('button'));
    fireEvent.mouseUp(screen.getByRole('button'));
    act(() => void vi.runAllTimers());
    type('2.70');
    expect(state()).toBe('2.70 · 7 true false');
    vi.useRealTimers();
  });

  it('should explain at once when the keyboard leads away, also after a press outside the window', () => {
    render(<Field onLeave="explain" max={9000} />);
    type('2.70');
    fireEvent.mouseDown(field());
    fireEvent.keyDown(field(), { key: 'Tab' });
    fireEvent.blur(field());
    expect(state()).toBe('2.70 · 12 true true');
  });
});

describe('useControlledAmount', () => {
  const read = (text: string, locale: SupportedLocale) => {
    const heard: number[] = [];
    function Amount() {
      const onValue = (value: number) => heard.push(value);
      const amount = useControlledAmount({ value: 1, min: 0, max: 1_000_000, locale, onValue });
      return <input aria-label="field" {...amount.field} />;
    }
    render(<Amount />);
    type(text);
    cleanup();
    return heard[0] ?? null;
  };

  it('should read an amount copied with its currency sign and its spaces', () => {
    for (const text of [
      '€ 2.700',
      '2.700 €',
      '2.700\u00a0€',
      '2 700',
      '2\u202f700',
      'R$ 2.700',
      '2700',
    ])
      expect(read(text, 'de'), text).toBe(2700);
    for (const text of ['$2,700', '$ 2 700', '2,700']) expect(read(text, 'en'), text).toBe(2700);
    expect(read('1 234 567,50', 'es')).toBe(1_000_000);
    expect(read('2 700,50 €', 'es')).toBe(2700.5);
  });

  it.each([
    ['en', '1234.5'],
    ['pt-BR', '1234,5'],
    ['es', '1234,5'],
    ['de', '1234,5'],
  ] as const)(
    'should show cents as the language writes them, and read them back: %s',
    (locale, shown) => {
      const onValue = vi.fn();
      function Amount() {
        const amount = useControlledAmount({ value: 1234.5, min: 0, max: 9000, locale, onValue });
        return <input aria-label="field" {...amount.field} />;
      }
      render(<Amount />);
      expect(screen.getByLabelText<HTMLInputElement>('field').value).toBe(shown);
      type(shown.replace(/5$/, '7'));
      expect(onValue).toHaveBeenLastCalledWith(1234.7);
    }
  );

  it('should guess no amount from what is not one', () => {
    for (const text of ['27 00', '2 7', '€', '$$5', '2.700 € 3', '-5', '5 %', '2,700'])
      expect(read(text, 'de'), text).toBe(null);
  });
});
