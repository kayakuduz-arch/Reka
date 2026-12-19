import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { AlertBanner } from './AlertBanner';
import { StepProgress } from './StepProgress';

interface AuthShellProps {
  children: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  backDisabled?: boolean;
  step?: {
    current: number;
    total: number;
    label?: string;
  };
}

export function AuthShell({
  children,
  onBack,
  backLabel = 'Geri dön',
  backDisabled = false,
  step,
}: AuthShellProps) {
  return (
    <main className="auth-viewport">
      <section className="auth-card">
        {(onBack || step) && (
          <div className="auth-topbar">
            {onBack ? (
              <button
                type="button"
                className="icon-back-btn"
                onClick={onBack}
                disabled={backDisabled}
                aria-label={backLabel}
              >
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
            ) : null}
            {step ? (
              <StepProgress
                currentStep={step.current}
                totalSteps={step.total}
                label={step.label}
              />
            ) : null}
          </div>
        )}

        {!isSupabaseConfigured && (
          <AlertBanner variant="warning">
            <strong>Supabase ortam değişkenleri eksik:</strong> Gerçek kayıt ve giriş
            işlemleri için proje kökünde <code>.env</code> dosyasına{' '}
            <code>VITE_SUPABASE_URL</code> ve <code>VITE_SUPABASE_ANON_KEY</code>{' '}
            değerlerini ekleyin.
          </AlertBanner>
        )}

        {children}
      </section>
    </main>
  );
}
