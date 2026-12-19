interface StepProgressProps {
  currentStep: number;
  totalSteps: number;
  label?: string;
}

export function StepProgress({
  currentStep,
  totalSteps,
  label,
}: StepProgressProps) {
  return (
    <div
      className="step-progress"
      role="progressbar"
      aria-valuenow={currentStep}
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-label={label || `Adım ${currentStep} / ${totalSteps}`}
    >
      <div className="step-progress-meta">
        <span>{label || 'Hesap oluştur'}</span>
        <span>
          Adım {currentStep}/{totalSteps}
        </span>
      </div>
      <div
        className="step-progress-bars"
        style={{ gridTemplateColumns: `repeat(${totalSteps}, 1fr)` }}
      >
        {Array.from({ length: totalSteps }, (_, idx) => {
          const stepNumber = idx + 1;
          const modifier =
            stepNumber < currentStep
              ? 'step-progress-segment--done'
              : stepNumber === currentStep
                ? 'step-progress-segment--active'
                : '';
          return (
            <span
              key={stepNumber}
              className={`step-progress-segment ${modifier}`}
            />
          );
        })}
      </div>
    </div>
  );
}
