import {useId} from 'react';

type Props = {
  value: string | number;
  max: number;
  disabled?: boolean;
  compact?: boolean;
  onChange: (value: string) => void;
  onCommit?: () => void;
  dirty?: boolean;
  saving?: boolean;
};

export default function PointsInput({
  value,
  max,
  disabled,
  compact = false,
  onChange,
  onCommit,
  dirty = false,
  saving = false,
}: Props) {
  const id = useId();
  const number = value === '' ? 0 : Number(value);

  function step(delta: number) {
    const current = Number.isFinite(number)
      ? number
      : 0;

    onChange(
      String(Math.max(0, Math.min(max, current + delta)))
    );
  }

  return (
    <div
      className={
        'claim-control' +
        (compact ? ' claim-control--compact' : '')
      }
    >
      <label htmlFor={id}>Points contested</label>

      <div className="claim-stepper">
        <button
          type="button"
          aria-label="Decrease points"
          disabled={disabled || number <= 0}
          onClick={() => step(-1)}
        >
          −
        </button>

        <input
          id={id}
          type="number"
          min={0}
          max={max}
          step={1}
          value={value}
          disabled={disabled}
          aria-describedby={id + '-limit'}
          onChange={event =>
            onChange(event.target.value)
          }
        />

        <button
          type="button"
          aria-label="Increase points"
          disabled={disabled || number >= max}
          onClick={() => step(1)}
        >
          +
        </button>
      </div>

      <span className="claim-maximum">/ {max}</span>

      {onCommit && (
        <button
          type="button"
          className={
            'claim-commit' +
            (dirty ? ' is-pending' : '')
          }
          disabled={disabled || !dirty || saving}
          onClick={onCommit}
          title={
            saving
              ? 'Saving points'
              : dirty
                ? 'Save points'
                : 'Points saved'
          }
          aria-label={
            saving
              ? 'Saving points'
              : dirty
                ? 'Save points'
                : 'Points saved'
          }
        >
          {saving ? '…' : (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="m5 12 4 4L19 6"/>
            </svg>
          )}
        </button>
      )}

      <small
        className="points-limit-hidden"
        id={id + '-limit'}
      >
        Whole numbers from 0 to {max}.
        {dirty ? ' Unsaved points.' : ''}
      </small>
    </div>
  );
}
