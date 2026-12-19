import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  successMessage?: string | null;
  hint?: string;
  prefix?: string;
  suffix?: ReactNode;
  valid?: boolean;
}

export function TextField({
  label,
  error,
  successMessage,
  hint,
  prefix,
  suffix,
  valid = false,
  id,
  className = '',
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const feedbackId = `${inputId}-feedback`;

  const inputClasses = [
    'field-input',
    prefix ? 'field-input--with-prefix' : '',
    suffix ? 'field-input--with-suffix' : '',
    error ? 'field-input--error' : valid ? 'field-input--valid' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="field-group">
      <div className="field-label-row">
        <label htmlFor={inputId} className="field-label">
          {label}
        </label>
      </div>

      <div className="field-input-wrap">
        {prefix && (
          <span className="field-prefix" aria-hidden="true">
            {prefix}
          </span>
        )}
        <input
          id={inputId}
          className={inputClasses}
          aria-invalid={Boolean(error)}
          aria-describedby={error || successMessage || hint ? feedbackId : undefined}
          {...rest}
        />
        {suffix && <span className="field-suffix-icon">{suffix}</span>}
      </div>

      {error ? (
        <p id={feedbackId} className="field-error" role="alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : successMessage ? (
        <p id={feedbackId} className="field-success" role="status">
          <CheckCircle2 size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>{successMessage}</span>
        </p>
      ) : hint ? (
        <p id={feedbackId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
