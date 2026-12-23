import { useId, useState } from "react";
import { EyeIcon, EyeOffIcon } from "./icons";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  disabled?: boolean;
  hint?: string;
  /** The words the button says, in the reader's language. */
  showLabel?: string;
  hideLabel?: string;
};

/** A password field that can be read back before it is sent.
 *
 *  The eye is a real button with a pressed state, so a screen reader hears
 *  "show password, pressed" rather than an unlabelled glyph, and the field
 *  keeps the text the person typed when it switches between the two types.
 */
export default function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  disabled,
  hint,
  showLabel = "إظهار كلمة المرور",
  hideLabel = "إخفاء كلمة المرور",
}: Props) {
  const [shown, setShown] = useState(false);
  const id = useId();

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="pw-field">
        <input
          id={id}
          className="input"
          type={shown ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          dir="ltr"
        />
        <button
          type="button"
          className="pw-eye"
          aria-pressed={shown}
          aria-label={shown ? hideLabel : showLabel}
          title={shown ? hideLabel : showLabel}
          onClick={() => setShown((current) => !current)}
          disabled={disabled}
        >
          {shown ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}
