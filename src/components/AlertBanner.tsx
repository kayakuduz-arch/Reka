import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';

interface AlertBannerProps {
  variant?: 'error' | 'success' | 'info' | 'warning';
  children: ReactNode;
}

export function AlertBanner({ variant = 'info', children }: AlertBannerProps) {
  const Icon =
    variant === 'error'
      ? AlertCircle
      : variant === 'success'
        ? CheckCircle2
        : variant === 'warning'
          ? AlertTriangle
          : Info;

  return (
    <div
      className={`alert-banner alert-banner--${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
    >
      <Icon size={18} className="alert-banner-icon" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
