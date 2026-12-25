import { cn } from "@/lib/cn";

/** "Step 2 of 3" with three bars, as in the design. */
export function StepProgress({ step, optional }: { step: 1 | 2 | 3; optional?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs font-medium text-fg-secondary">
        <span>Step {step} of 3</span>
        {optional ? <span>Optional</span> : null}
      </div>
      <div
        className="grid grid-cols-3 gap-1"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={3}
        aria-label={`Step ${step} of 3`}
      >
        {[1, 2, 3].map((bar) => (
          <div
            key={bar}
            className={cn("h-1 rounded-full", bar <= step ? "bg-primary" : "bg-primary-tint")}
          />
        ))}
      </div>
    </div>
  );
}
