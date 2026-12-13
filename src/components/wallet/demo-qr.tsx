import { encode } from "uqr";

/**
 * QR do Pix fictício, em SVG. Sempre escuro sobre branco (o contraste que leitor de QR espera), nos dois temas.
 * O conteúdo é o copia-e-cola de mentira: um app de banco lê e não reconhece como Pix.
 */
export function DemoQr({ value, label }: { value: string; label: string }) {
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
      data-testid="pix-qr"
    >
      <path d={path} fill="#0B0B0C" />
    </svg>
  );
}
