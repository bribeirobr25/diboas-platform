'use client';

/**
 * One number of a calculator, typed as text and read in the page's language (register 5.820, gate
 * TOOL-NUMBERS-1). The look stays the calculator's: it passes its own classes.
 */
import type { ReactNode } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import type { TypedNumber } from '@/lib/tools/useTypedNumber';
import styles from './ToolNumberField.module.css';

interface ToolNumberFieldProps {
  id: string;
  label: ReactNode;
  number: TypedNumber;
  /** `numeric` brings up a keyboard without a decimal sign. */
  inputMode?: 'decimal' | 'numeric';
  help?: ReactNode;
  /** The id of a text elsewhere that also explains this field. */
  describedBy?: string;
  /** Below the help, such as a warning. */
  children?: ReactNode;
  /** The message when the field cannot be used, if not the shared "enter an amount" one (a count, a missing value). */
  error?: ReactNode;
  classes: Readonly<Record<string, string>>;
}

export function ToolNumberField({
  id,
  label,
  number,
  inputMode = 'decimal',
  help,
  describedBy,
  children,
  classes,
  error,
}: ToolNumberFieldProps) {
  const intl = useTranslation();
  const explained = [
    number.isInvalid ? `${id}-error` : null,
    help ? `${id}-help` : null,
    describedBy,
  ].filter(Boolean);
  return (
    <div className={classes.field}>
      <label htmlFor={id} className={classes.label}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        {...number.field}
        aria-invalid={number.isInvalid || undefined}
        aria-describedby={explained.join(' ') || undefined}
        className={classes.numberInput}
      />
      {number.isInvalid ? (
        <span id={`${id}-error`} className={styles.error} role="alert">
          {error ?? intl.formatMessage({ id: 'tools-shared.inputs.amountInvalid' })}
        </span>
      ) : null}
      {help ? (
        <span id={`${id}-help`} className={classes.help}>
          {help}
        </span>
      ) : null}
      {children}
    </div>
  );
}

/** Results keep their place while a field says no usable number, but nobody sees or hears them. */
export function ToolResults({
  isWaiting,
  as: Element = 'div',
  children,
}: {
  isWaiting: boolean;
  as?: 'div' | 'span';
  children: ReactNode;
}) {
  return <Element className={isWaiting ? styles.waiting : styles.results}>{children}</Element>;
}
