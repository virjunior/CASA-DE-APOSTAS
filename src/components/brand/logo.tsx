import { cn } from "cn";

/**
 * Marca Crava Bet: a linha da odd atravessa o círculo central do campo, sobe e desce no lance e crava no outro
 * lado. (O desenho nasceu como batimento, no tempo em que o projeto se chamava PULSO; ver D26.)
 */
export const PULSE_PATH = "M1 16H10L12.5 9.5L16 24L19.5 5.5L22 16H31";

export function LogoMark({
  className,
  title = "Crava Bet",
  animated = false,
}: {
  className?: string;
  title?: string | null;
  animated?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-8", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <circle cx="16" cy="16" r="11" className="opacity-45" />
      <path
        d={PULSE_PATH}
        pathLength={1}
        className={cn(animated && "animate-pulse-draw text-acid-ink [stroke-dasharray:1]")}
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-fg sm:gap-2", className)}>
      <LogoMark title={null} className="size-6 sm:size-7" />
      <span className="font-display text-xl leading-none font-semibold tracking-[0.02em] whitespace-nowrap">
        CRAVA<span className="hidden sm:inline"> BET</span>
      </span>
    </span>
  );
}
