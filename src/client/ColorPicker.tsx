import { AVATAR_COLORS } from "../shared/config";
import { Face } from "./Face";

interface Props {
  value: number;
  onChange: (color: number) => void;
}

export function ColorPicker({ value, onChange }: Props) {
  return (
    <fieldset className="looks">
      <legend>아바타</legend>
      {AVATAR_COLORS.map((color, i) => (
        <label key={color}>
          <input
            type="radio"
            name="color"
            aria-label={`아바타 ${i + 1}`}
            checked={value === i}
            onChange={() => onChange(i)}
          />
          <Face color={i} full />
        </label>
      ))}
    </fieldset>
  );
}
