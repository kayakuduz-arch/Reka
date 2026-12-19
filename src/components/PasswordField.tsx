import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes } from 'react';
import { evaluatePasswordStrength } from '../auth/validators';

interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  value: string;
  error?: string | null;
  hint?: string;
  showStrength?: boolean;
}

export function PasswordField({
  label,
  value,
  error,
  hint,
  showStrength = false,
  id,
  className = '',
  ...rest
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const inputId = id || generatedId;
  const feedbackId = `${inputId}-feedback`;

  const strength = showStrength && value.length > 0 ? evaluatePasswordStrength(value) : null;

  return (
    <div className="field-group">
      <div className="field-label-row">
        <label htmlFor={inputId} className="field-label">
          {label}
        </label>
      </div>

      <div className="field-input-wrap">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          value={value}
          className={`field-input field-input--with-suffix ${
            error ? 'field-input--error' : ''
          } ${className}`.trim()}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? feedbackId : undefined}
          {...rest}
        />
        <button
          type="button"
          className="field-suffix-btn"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Şifreyi gizle' : 'Şifreyi göster'}
          aria-pressed={visible}
        >
          {visible ? (
            <EyeOff size={18} aria-hidden="true" />
          ) : (
            <Eye size={18} aria-hidden="true" />
          )}
        </button>
      </div>

      {strength && (
        <div
          className="password-strength"
          aria-live="polite"
          aria-label={`Şifre gücü: ${strength.label}`}
        >
          <div className="password-strength-bars">
            {[1, 2, 3, 4].map((index) => (
              <span
                key={index}
                className={`password-strength-bar ${
                  index <= strength.score
                    ? `password-strength-bar--${strength.level}`
                    : ''
                }`}
              />
            ))}
          </div>
          <div className="password-strength-row">
            <span className="password-strength-label">Güç: {strength.label}</span>
            <span className="password-strength-tip">{strength.tip}</span>
          </div>
        </div>
      )}

      {error ? (
        <p id={feedbackId} className="field-error" role="alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={feedbackId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
