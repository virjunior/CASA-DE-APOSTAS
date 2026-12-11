import type { ReactNode } from "react";
import { cn } from "cn";

/** Estado vazio com um pouco de personalidade (referência Arc), sem esconder o que fazer em seguida. */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-md border border-dashed border-line-strong bg-field-grid px-6 py-12 text-center",
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 64 24" className="h-6 w-16 text-fg-muted">
        <path
          d="M0 12h20l4-8 6 16 4-8h30"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <p className="font-display text-xl font-semibold">{title}</p>
      {children ? <div className="max-w-sm text-fg-muted">{children}</div> : null}
      {action}
    </div>
  );
}
