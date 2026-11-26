import {useId} from 'react';

type Props = {
  value: string | number;
  max: number;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export default function PointsInput({value, max, disabled, onChange}: Props) {
  const id = useId();
  const number = value === '' ? 0 : Number(value);
  const step = (delta: number) => {
    const current = Number.isFinite(number) ? number : 0;
    onChange(String(Math.max(0, Math.min(max, current + delta))));
  };

  return <div className="points-control">
    <label htmlFor={id}>Points to claim</label>
    <div className="points-stepper">
      <input id={id} type="number" min={0} max={max} step={1}
        disabled={disabled} value={value}
        aria-describedby={id + '-limit'}
        onChange={event => onChange(event.target.value)} />
      <div className="points-arrows">
        <button type="button" disabled={disabled || number >= max}
          aria-label="Increase points" onClick={() => step(1)}>▲</button>
        <button type="button" disabled={disabled || number <= 0}
          aria-label="Decrease points" onClick={() => step(-1)}>▼</button>
      </div>
    </div>
    <small id={id + '-limit'}>0–{max} points · whole numbers only</small>
  </div>;
}
