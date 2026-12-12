/**
 * Paleta Crava Bet — fonte única da verdade das cores.
 * O globals.css repete estes valores como --crava-*; o teste palette.test.ts garante que os dois batem
 * e que todo par de contraste abaixo passa AA nos dois temas.
 */
export const palette = {
  dark: {
    bg: "#0B0B0C",
    surface: "#151517",
    "surface-2": "#1E1E21",
    line: "#2A2A2E", // divisória decorativa (sem exigência de contraste)
    "line-strong": "#74747A", // borda que identifica controle (campo, odd): ≥ 3:1
    fg: "#F2F1EC",
    "fg-muted": "#9C9B95",
    accent: "#C6FF3D", // preenchimento
    "on-accent": "#0B0B0C",
    "accent-ink": "#C6FF3D", // acento como texto, ícone e anel de foco
    primary: "#C6FF3D",
    "on-primary": "#0B0B0C",
    up: "#3DFF9A",
    down: "#FF4D3D",
  },
  light: {
    bg: "#F2F1EC",
    surface: "#FAFAF7",
    "surface-2": "#E6E5DF",
    line: "#D9D8D1",
    "line-strong": "#7A7973",
    fg: "#0B0B0C",
    "fg-muted": "#5C5B56",
    accent: "#C6FF3D",
    "on-accent": "#0B0B0C",
    "accent-ink": "#3E5C00",
    primary: "#0B0B0C", // verde-ácido some no fundo claro (1,04:1): o botão inverte
    "on-primary": "#C6FF3D",
    up: "#0A6B3A",
    down: "#B42318",
  },
} as const;

export type ThemeName = keyof typeof palette;
export type ColorToken = keyof (typeof palette)["dark"];

const surfaces = ["bg", "surface", "surface-2"] as const;
const onSurfaces = (fg: ColorToken, min: number) => surfaces.map((bg) => ({ fg, bg, min }));

/** Pares que precisam passar: texto 4,5:1; borda de controle e foco 3:1. */
export const contrastPairs: { fg: ColorToken; bg: ColorToken; min: number }[] = [
  ...onSurfaces("fg", 4.5),
  ...onSurfaces("fg-muted", 4.5),
  ...onSurfaces("accent-ink", 4.5),
  ...onSurfaces("up", 4.5),
  ...onSurfaces("down", 4.5),
  ...onSurfaces("line-strong", 3),
  { fg: "on-primary", bg: "primary", min: 4.5 },
  { fg: "on-accent", bg: "accent", min: 4.5 },
];
