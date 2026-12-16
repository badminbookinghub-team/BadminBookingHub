import { useId, useState } from 'react';
import { addDays, formatDate } from '../i18n/format';
import { vi } from '../i18n/vi';

/** "02/11/2026" → "2026-11-02", or null when it is not a real date. */
export function parseDate(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (m === null) return null;
  const iso = `${m[3] ?? ''}-${m[2] ?? ''}-${m[1] ?? ''}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}

/**
 * Date in DD/MM/YYYY whatever the browser locale (BR-36, SCR-08 row 1): a text field plus
 * previous / next day and "Hôm nay" buttons. Native date inputs follow the browser locale instead.
 */
export function DateField({
  label,
  value,
  today,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly today: string;
  readonly onChange: (isoDate: string) => void;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null);
  const text = draft !== null && draft.base === value ? draft.text : formatDate(value);
  const invalid = draft !== null && draft.base === value && parseDate(draft.text) === null;

  const commit = () => {
    if (draft === null) return;
    const iso = parseDate(draft.text);
    if (iso !== null) {
      setDraft(null);
      if (iso !== value) onChange(iso);
    }
  };

  return (
    <div className="field date-field">
      <label htmlFor={id}>{label}</label>
      <div className="date-row">
        <button
          type="button"
          className="button-secondary"
          aria-label={vi.date.previous}
          onClick={() => {
            setDraft(null);
            onChange(addDays(value, -1));
          }}
        >
          ‹
        </button>
        <input
          id={id}
          inputMode="numeric"
          placeholder="DD/MM/YYYY"
          value={text}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(e) => {
            setDraft({ base: value, text: e.target.value });
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
        />
        <button
          type="button"
          className="button-secondary"
          aria-label={vi.date.next}
          onClick={() => {
            setDraft(null);
            onChange(addDays(value, 1));
          }}
        >
          ›
        </button>
        <button
          type="button"
          className="button-ghost"
          disabled={value === today}
          onClick={() => {
            setDraft(null);
            onChange(today);
          }}
        >
          {vi.date.today}
        </button>
      </div>
      {invalid && (
        <p id={errorId} className="field-error">
          {vi.date.invalid}
        </p>
      )}
    </div>
  );
}
