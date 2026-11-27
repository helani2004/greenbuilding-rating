import {useId} from 'react';

type Props = {
  value: string | number;
  max: number;
  disabled?: boolean;
  compact?: boolean;
  onChange: (value: string) => void;
};

export default function PointsInput({
  value,
  max,
  disabled,
  compact = false,
  onChange,
}: Props) {
  const id = useId();
  const number = value === '' ? 0 : Number(value);

  function step(delta: number) {
    const current = Number.isFinite(number) ? number : 0;

    onChange(
      String(Math.max(0, Math.min(max, current + delta)))
    );
  }

  return (
    <div
      className={
        compact
          ? 'points-control points-control--compact'
          : 'points-control'
      }
    >
      <label htmlFor={id}>
        {compact ? 'Points contested' : 'Points to claim'}
      </label>

      <div className="points-stepper">
        <input
          id={id}
          type="number"
          min={0}
          max={max}
          step={1}
          disabled={disabled}
          value={value}
          aria-describedby={id + '-limit'}
          onChange={event => onChange(event.target.value)}
        />

        <div className="points-arrows">
          <button
            type="button"
            disabled={disabled || number >= max}
            aria-label="Increase points"
            onClick={() => step(1)}
          >
            ▲
          </button>

          <button
            type="button"
            disabled={disabled || number <= 0}
            aria-label="Decrease points"
            onClick={() => step(-1)}
          >
            ▼
          </button>
        </div>
      </div>

      {compact && (
        <span className="points-maximum">/ {max}</span>
      )}

      <small
        id={id + '-limit'}
        className={compact ? 'points-limit-hidden' : undefined}
      >
        0–{max} points · whole numbers only
      </small>
    </div>
  );
}
