import { useId, useRef, useState, type ReactNode } from 'react';
import { LIMITS } from '../model/plan';

/** Labelled control row. The hint and any error are read out with the field. */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: (a: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, ...(note ? { 'aria-describedby': `${id}-n` } : {}), ...(error ? { 'aria-invalid': true as const } : {}) })}
      {note && <p id={`${id}-n`} className={error ? 'note err' : 'note'} role={error ? 'alert' : undefined}>{note}</p>}
    </div>
  );
}

const shown = (n: number) => String(Math.round(n * 1e4) / 1e4);

/** Text state for a number: commits only valid values, and goes back to the last good one on blur. */
function useNumber(value: number, onChange: (n: number) => void, [min, max]: readonly [number, number], integer: boolean) {
  const [draft, setDraft] = useState<string | null>(null);
  const read = (t: string): { n: number; error: string | null } => {
    const n = Number(t.replace(',', '.'));
    if (!t.trim() || Number.isNaN(n)) return { n, error: 'Enter a number.' };
    if (n < min || n > max) return { n, error: n < min ? `Must be at least ${min}.` : `Must be ${max.toLocaleString('en-US')} or less.` };
    if (integer && !Number.isInteger(n)) return { n, error: 'Use a whole number.' };
    return { n, error: null };
  };
  return {
    error: draft === null ? null : read(draft).error,
    props: {
      value: draft ?? shown(value),
      inputMode: 'decimal' as const,
      autoComplete: 'off',
      onChange: (e: { target: { value: string } }) => {
        setDraft(e.target.value);
        const r = read(e.target.value);
        if (!r.error) onChange(r.n);
      },
      onBlur: () => setDraft(null),
    },
  };
}

interface NumProps { label: string; value: number; onChange: (n: number) => void; limits: readonly [number, number]; integer?: boolean; before?: string; after?: string; hint?: string }

export function NumField({ label, value, onChange, limits, integer = false, before, after, hint }: NumProps) {
  const { error, props } = useNumber(value, onChange, limits, integer);
  return (
    <Field label={label} hint={hint} error={error}>
      {(a) => (
        <span className="affix">
          {before && <span aria-hidden="true">{before}</span>}
          <input {...a} {...props} />
          {after && <span aria-hidden="true">{after}</span>}
        </span>
      )}
    </Field>
  );
}

/** Compact number box for table cells and sentences; the label is for screen readers. */
export function NumBox({ label, value, onChange, limits, integer = false }: Omit<NumProps, 'before' | 'after' | 'hint'>) {
  const { error, props } = useNumber(value, onChange, limits, integer);
  return <input className="box" aria-label={label} aria-invalid={error ? true : undefined} title={error ?? undefined} {...props} />;
}

const UNITS = { s: 1, min: 60, h: 3600 } as const;
type Unit = keyof typeof UNITS;

export function DurationField({ label, value, onChange, hint, limits = LIMITS.cycleSec }: { label: string; value: number; onChange: (sec: number) => void; hint?: string; limits?: readonly [number, number] }) {
  const [unit, setUnit] = useState<Unit>(value >= 7200 ? 'h' : value >= 60 ? 'min' : 's');
  const k = UNITS[unit];
  const { error, props } = useNumber(value / k, (n) => onChange(n * k), [limits[0] / k, limits[1] / k], false);
  return (
    <Field label={label} hint={hint} error={error}>
      {(a) => (
        <span className="affix">
          <input {...a} {...props} />
          <select aria-label={`${label}: unit`} value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            <option value="s">sec</option>
            <option value="min">min</option>
            <option value="h">hours</option>
          </select>
        </span>
      )}
    </Field>
  );
}

/** Text that may not be empty: an empty box keeps the old name. */
export function useName(value: string, onChange: (s: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    maxLength: 80,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      if (e.target.value.trim()) onChange(e.target.value);
    },
    onBlur: () => setDraft(null),
  };
}
export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (s: string) => void }) {
  const props = useName(value, onChange);
  return <Field label={label}>{(a) => <input {...a} {...props} />}</Field>;
}

export function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [min, max] = LIMITS.machines;
  return (
    <span className="stepper">
      <button type="button" aria-label={`One fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <NumBox label={label} value={value} onChange={onChange} limits={LIMITS.machines} integer />
      <button type="button" aria-label={`One more: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}

/** Native dialog: focus trap, Esc and focus return come from the browser. */
export function useConfirm() {
  const ref = useRef<HTMLDialogElement>(null);
  const [ask, setAsk] = useState<{ title: string; body: string; action: string; run: () => void } | null>(null);
  const open = (a: NonNullable<typeof ask>) => {
    setAsk(a);
    ref.current?.showModal();
  };
  const dialog = (
    <dialog ref={ref} aria-labelledby="ask-title">
      <form method="dialog">
        <h2 id="ask-title">{ask?.title}</h2>
        <p>{ask?.body}</p>
        <div className="actions">
          <button className="btn">Cancel</button>
          <button className="btn danger" onClick={() => ask?.run()}>{ask?.action}</button>
        </div>
      </form>
    </dialog>
  );
  return { open, dialog };
}
