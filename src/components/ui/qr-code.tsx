import { encode } from "uqr";

/**
 * QR em SVG, desenhado com o `uqr` (D46). Sempre escuro sobre branco (o contraste que leitor de QR espera), nos dois
 * temas. Usado no Pix fictício e no cadastro do app autenticador (D47).
 */
export function QrCode({
  value,
  label,
  testId,
}: {
  value: string;
  label: string;
  testId?: string;
}) {
  const { data, size } = encode(value, { ecc: "M", border: 2 });
  let path = "";
  data.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) path += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      className="size-44 shrink-0 rounded-sm bg-white"
      shapeRendering="crispEdges"
      data-testid={testId}
    >
      <path d={path} fill="#0B0B0C" />
    </svg>
  );
}
