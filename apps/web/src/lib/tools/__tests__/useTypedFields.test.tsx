/**
 * The two number fields the calculators share (register 5.820): what a person types is what counts.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useTypedAmount, useTypedCount } from '../useTypedFields';

function Fields() {
  const amount = useTypedAmount(1000, 1_000_000, 'en');
  const years = useTypedCount(10, { min: 1, max: 40 });
  return (
    <>
      <input aria-label="amount" {...amount.inputProps('amount')} />
      <output>{`${amount.value} ${amount.isOpen ? 'open' : 'clear'}`}</output>
      <p>{amount.isInvalid ? 'invalid' : 'fine'}</p>
      <input aria-label="years" {...years.inputProps('years')} />
      <b>{`${years.value} ${years.isOpen ? 'open' : 'clear'}`}</b>
    </>
  );
}

function show() {
  const { container } = render(<Fields />);
  const read = (tag: string) => container.querySelector(tag)!.textContent;
  const type = (name: string, value: string) =>
    fireEvent.change(screen.getByLabelText(name), { target: { value } });
  const leave = (name: string) => fireEvent.blur(screen.getByLabelText(name));
  const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
  return { read, type, leave, field };
}

afterEach(cleanup);

describe('useTypedAmount', () => {
  it('should judge an amount only when the field is left, also on a second visit', () => {
    const { read, type, leave } = show();
    type('amount', '2,700');
    leave('amount');
    // One key back on the way to another number is no mistake yet.
    type('amount', '2,70');
    expect(read('output')).toBe('2700 open');
    expect(read('p')).toBe('fine');
    leave('amount');
    expect(read('p')).toBe('invalid');
    // The message stays while it is still true, and goes with the first clear amount.
    type('amount', '2,7');
    expect(read('p')).toBe('invalid');
    type('amount', '2,750');
    expect(read('p')).toBe('fine');
    expect(read('output')).toBe('2750 clear');
  });

  it('should show the ceiling for any larger amount, typed or pasted', () => {
    const { read, type, field } = show();
    for (const large of ['1000001', '12345678901', '12,345,678,901']) {
      type('amount', '1');
      type('amount', large);
      expect(field('amount').value).toBe('1000000');
      expect(read('output')).toBe('1000000 clear');
    }
  });
});

describe('useTypedCount', () => {
  it.each(['2.5', '2,5', '', '.', '0', '-1', '1a', '4 years'])(
    'should never read "%s" as another number, and go back to the last one',
    (typed) => {
      const { read, type, leave, field } = show();
      type('years', typed);
      expect(field('years').value).toBe(typed);
      expect(read('b')).toBe('10 open');
      leave('years');
      expect(field('years').value).toBe('10');
      expect(read('b')).toBe('10 clear');
    }
  );

  it('should take a number between the bounds, and show the highest for a larger one', () => {
    const { read, type, field } = show();
    type('years', '12');
    expect(read('b')).toBe('12 clear');
    for (const large of ['41', '100']) {
      type('years', large);
      expect(field('years').value).toBe('40');
      expect(read('b')).toBe('40 clear');
    }
  });
});

describe('both fields', () => {
  it('should ask a phone for its number keys, and the browser for no old entries', () => {
    const { field } = show();
    expect(field('amount').inputMode).toBe('decimal');
    expect(field('years').inputMode).toBe('numeric');
    for (const name of ['amount', 'years']) {
      expect(field(name).type).toBe('text');
      expect(field(name).autocomplete).toBe('off');
    }
  });
});
