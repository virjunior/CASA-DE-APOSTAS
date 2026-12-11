import { cn } from "cn";

/** "AO VIVO 37'". O ponto pulsa só sem reduced-motion; o texto diz o estado, não só a cor. */
export function LiveBadge({
  minute,
  sport,
  className,
}: {
  minute: number | null;
  sport?: string;
  className?: string;
}) {
  // Minuto de jogo só faz sentido em esporte de relógio corrido.
  const showMinute = minute !== null && (sport === "futebol" || sport === undefined);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xs bg-down/15 px-1.5 py-0.5 text-xs font-semibold tracking-wide text-fg uppercase",
        className,
      )}
    >
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inline-flex size-full rounded-full bg-down opacity-75 motion-safe:animate-ping" />
        <span className="relative inline-flex size-2 rounded-full bg-down" />
      </span>
      Ao vivo
      {showMinute ? <span className="tabular font-mono">{Math.min(minute, 90)}&apos;</span> : null}
    </span>
  );
}
