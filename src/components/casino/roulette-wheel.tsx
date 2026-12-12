import { pocketColor, WHEEL_ORDER } from "@/server/domain/casino/roulette";

const SEG = 360 / WHEEL_ORDER.length;
/** Cores fixas da roda (não seguem o tema): número branco passa 4,5:1 nas três. */
/** Duas casas bastam no SVG e evitam erro de hidratação: Node e navegador divergem no último dígito do seno. */
const r2 = (v: number) => Math.round(v * 100) / 100;

const FILL = { red: "#B42318", black: "#151517", green: "#0A6B3A" } as const;

/** Ângulo (graus) que leva a casa `pocket` até o ponteiro, no topo. */
export function wheelAngle(pocket: number): number {
  return -WHEEL_ORDER.indexOf(pocket as (typeof WHEEL_ORDER)[number]) * SEG;
}

function arc(i: number, r: number, inner: number) {
  const a0 = ((i - 0.5) * SEG - 90) * (Math.PI / 180);
  const a1 = ((i + 0.5) * SEG - 90) * (Math.PI / 180);
  const p = (rad: number, rr: number) =>
    `${r2(100 + rr * Math.cos(rad))} ${r2(100 + rr * Math.sin(rad))}`;
  return `M ${p(a0, inner)} L ${p(a0, r)} A ${r} ${r} 0 0 1 ${p(a1, r)} L ${p(a1, inner)} A ${inner} ${inner} 0 0 0 ${p(a0, inner)} Z`;
}

/**
 * Roda europeia em SVG. Decorativa (o resultado sai em texto ao lado): gira até `rotation` em 3 s, e sem
 * animação quando a pessoa pede menos movimento.
 */
export function RouletteWheel({ rotation, spinning }: { rotation: number; spinning: boolean }) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-64" aria-hidden>
      <svg viewBox="0 0 200 200" className="size-full">
        <g
          style={{ transform: `rotate(${rotation}deg)`, transformOrigin: "100px 100px" }}
          className={
            spinning
              ? "transition-transform duration-3000 ease-out motion-reduce:transition-none"
              : undefined
          }
        >
          <circle cx="100" cy="100" r="99" fill="#0B0B0C" />
          {WHEEL_ORDER.map((n, i) => {
            const mid = (i * SEG - 90) * (Math.PI / 180);
            return (
              <g key={n}>
                <path
                  d={arc(i, 96, 62)}
                  fill={FILL[pocketColor(n)]}
                  stroke="#0B0B0C"
                  strokeWidth="0.6"
                />
                <text
                  x={r2(100 + 84 * Math.cos(mid))}
                  y={r2(100 + 84 * Math.sin(mid))}
                  fill="#F2F1EC"
                  fontSize="8"
                  fontWeight="600"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${r2(i * SEG)} ${r2(100 + 84 * Math.cos(mid))} ${r2(100 + 84 * Math.sin(mid))})`}
                >
                  {n}
                </text>
              </g>
            );
          })}
          <circle cx="100" cy="100" r="62" fill="#1E1E21" />
          <circle cx="100" cy="100" r="18" fill="#C6FF3D" />
        </g>
        {/* Ponteiro fixo no topo. */}
        <path d="M 92 0 L 108 0 L 100 14 Z" fill="#C6FF3D" stroke="#0B0B0C" strokeWidth="1.5" />
      </svg>
    </div>
  );
}
