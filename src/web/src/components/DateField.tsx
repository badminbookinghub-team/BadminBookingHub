import { useId, useState } from 'react';
import { addDays, formatDate } from '../i18n/format';
import { vi } from '../i18n/vi';
import { Icon } from './Icon';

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
  toolbar = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly today: string;
  readonly onChange: (isoDate: string) => void;
  /** Penpot SCR-08: arrows as icon buttons, the label for screen readers only, "Hôm nay" as the field's calendar icon. */
  readonly toolbar?: boolean;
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

  const todayButton = (
    <button
      type="button"
      className={toolbar ? 'date-today' : 'button-ghost'}
      title={toolbar ? vi.date.today : undefined}
      disabled={value === today}
      onClick={() => {
        setDraft(null);
        onChange(today);
      }}
    >
      {toolbar ? (
        <>
          <Icon name="calendar" size={20} />
          <span className="visually-hidden">{vi.date.today}</span>
        </>
      ) : (
        vi.date.today
      )}
    </button>
  );

  return (
    <div className={`field date-field${toolbar ? ' date-toolbar' : ''}`}>
      <label htmlFor={id} className={toolbar ? 'visually-hidden' : undefined}>
        {label}
      </label>
      <div className="date-row">
        <button
          type="button"
          className={toolbar ? 'icon-button' : 'button-secondary'}
          aria-label={vi.date.previous}
          onClick={() => {
            setDraft(null);
            onChange(addDays(value, -1));
          }}
        >
          {toolbar ? <Icon name="chevronLeft" /> : '‹'}
        </button>
        <div className="date-input">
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
          {toolbar && todayButton}
        </div>
        <button
          type="button"
          className={toolbar ? 'icon-button' : 'button-secondary'}
          aria-label={vi.date.next}
          onClick={() => {
            setDraft(null);
            onChange(addDays(value, 1));
          }}
        >
          {toolbar ? <Icon name="chevronRight" /> : '›'}
        </button>
        {!toolbar && todayButton}
      </div>
      {invalid && (
        <p id={errorId} className="field-error">
          {vi.date.invalid}
        </p>
      )}
    </div>
  );
}
