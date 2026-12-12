"use client";

/**
 * O gramado de partículas da landing (D08). Uma grade de pontos em perspectiva; as marcações do campo acendem no
 * acento. A cada ~1,1 s um batimento sai do círculo central; o mouse levanta os pontos por onde passa. No scroll a
 * câmera vai para a vista de cima e o campo some. Carregado sob demanda, só em tela grande, com mouse e sem
 * reduced-motion (ver landing-backdrop.tsx).
 */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

// Campo de 105 × 68 em unidades de cena (1 = 1 m), amostrado com folga.
const LEN = 105;
const WID = 68;
const COLS = 190;
const ROWS = 124;

/** Distância do ponto até a marcação mais próxima do campo (linhas laterais, meio, círculo, áreas). */
function lineDistance(x: number, y: number): number {
  const hx = LEN / 2;
  const hy = WID / 2;
  const d: number[] = [];
  // contorno
  if (Math.abs(y) <= hy) d.push(Math.abs(Math.abs(x) - hx));
  if (Math.abs(x) <= hx) d.push(Math.abs(Math.abs(y) - hy));
  // meio-campo e círculo central
  if (Math.abs(y) <= hy) d.push(Math.abs(x));
  d.push(Math.abs(Math.hypot(x, y) - 9.15));
  // grandes áreas (16,5 × 40,3) e pequenas (5,5 × 18,3)
  for (const [depth, half] of [
    [16.5, 20.15],
    [5.5, 9.15],
  ] as const) {
    const ax = Math.abs(x);
    if (Math.abs(y) <= half && ax >= hx - depth) d.push(Math.abs(ax - (hx - depth)));
    if (ax >= hx - depth && ax <= hx) d.push(Math.abs(Math.abs(y) - half));
  }
  return Math.min(...d);
}

const vertex = /* glsl */ `
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uMouseOn;
  uniform float uPixel;
  attribute float aLine;
  varying float vLine;
  varying float vLift;

  void main() {
    vec3 p = position;
    // Batimento: um anel que sai do centro a cada 1.1 s, com o perfil de um ECG (pico curto e alto).
    float r = length(p.xy);
    float beat = fract(uTime / 1.1);
    float front = beat * 70.0;
    float ring = exp(-pow((r - front) / 2.2, 2.0)) * (1.0 - beat);
    // Mouse: um morro suave por onde o ponteiro passa.
    float m = exp(-pow(length(p.xy - uMouse) / 7.0, 2.0)) * uMouseOn;
    float lift = ring * 2.4 + m * 3.2;
    p.z += lift;
    vLift = clamp(ring + m, 0.0, 1.0);
    vLine = aLine;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPixel * (1.6 + aLine * 1.6 + vLift * 2.4) * (60.0 / -mv.z);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uAccent;
  uniform float uFade;
  varying float vLine;
  varying float vLift;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    if (dot(c, c) > 0.25) discard;
    float a = mix(0.38, 1.0, max(vLine, vLift));
    vec3 col = mix(uBase, uAccent, max(vLine * 0.9, vLift));
    gl_FragColor = vec4(col, a * uFade);
  }
`;

const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function Field({ theme, scrollLinked }: { theme: string | undefined; scrollLinked: boolean }) {
  // Cores do tema atual (os tokens mudam com a classe .dark); lidas de novo quando o tema troca.
  const { base, accent } = useMemo(
    () => ({ base: cssVar("--crava-fg-muted"), accent: cssVar("--crava-accent-ink") }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme],
  );
  const material = useRef<THREE.ShaderMaterial>(null);
  const group = useRef<THREE.Group>(null);
  const { camera, size, gl } = useThree();
  const mouse = useRef(new THREE.Vector2(999, 999));
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);

  const geometry = useMemo(() => {
    const pos = new Float32Array(COLS * ROWS * 3);
    const line = new Float32Array(COLS * ROWS);
    const sx = (LEN + 12) / (COLS - 1);
    const sy = (WID + 12) / (ROWS - 1);
    let i = 0;
    for (let cx = 0; cx < COLS; cx++) {
      for (let cy = 0; cy < ROWS; cy++) {
        const x = -LEN / 2 - 6 + cx * sx;
        const y = -WID / 2 - 6 + cy * sy;
        pos.set([x, y, 0], i * 3);
        line[i] = Math.max(0, 1 - lineDistance(x, y) / 0.55);
        i++;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aLine", new THREE.BufferAttribute(line, 1));
    return g;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(999, 999) },
      uMouseOn: { value: 0 },
      uPixel: { value: 1 },
      uFade: { value: 0 },
      uBase: { value: new THREE.Color(base) },
      uAccent: { value: new THREE.Color(accent) },
    }),
    // as cores mudam pelo efeito abaixo, sem recriar o material
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame((state, delta) => {
    // Mexe nos uniforms pelo material (é ele que o three lê a cada quadro).
    const u = material.current?.uniforms as typeof uniforms | undefined;
    if (!u || !group.current) return;
    u.uTime.value += delta;
    u.uPixel.value = gl.getPixelRatio();
    u.uBase.value.set(base);
    u.uAccent.value.set(accent);
    // Scroll: de 0 (topo) a 1 (uma tela abaixo). Inclina até a vista de cima e apaga.
    // Fora da landing (faixa de destaques) o campo fica parado na inclinação inicial.
    const p = scrollLinked ? Math.min(1, window.scrollY / Math.max(1, size.height)) : 0;
    group.current.rotation.x = THREE.MathUtils.lerp(-1.02, -0.05, p);
    group.current.position.y = THREE.MathUtils.lerp(-1, 8, p);
    const fadeTarget = 1 - p * 0.85;
    u.uFade.value += (fadeTarget - u.uFade.value) * Math.min(1, delta * 3);
    // Ponteiro → ponto no plano do campo (no espaço do grupo).
    ray.setFromCamera(state.pointer, camera);
    const inv = group.current.matrixWorld.clone().invert();
    const local = ray.ray.clone().applyMatrix4(inv);
    if (local.intersectPlane(plane, hit)) mouse.current.set(hit.x, hit.y);
    u.uMouse.value.lerp(mouse.current, Math.min(1, delta * 6));
    const on = state.pointer.x !== 0 || state.pointer.y !== 0 ? 1 : 0;
    u.uMouseOn.value += (on - u.uMouseOn.value) * Math.min(1, delta * 4);
  });

  return (
    <group ref={group} rotation={[-1.02, 0, 0]} position={[0, -1, 0]}>
      <points geometry={geometry}>
        <shaderMaterial
          ref={material}
          vertexShader={vertex}
          fragmentShader={fragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
        />
      </points>
    </group>
  );
}

export default function PitchField({
  theme,
  paused,
  scrollLinked = true,
  cameraZ = 50,
}: {
  theme: string | undefined;
  /** Fora da tela: para de desenhar, sem perder o contexto WebGL. */
  paused: boolean;
  /** Landing: o scroll inclina e apaga o campo. Na faixa de destaques, não. */
  scrollLinked?: boolean;
  /** Distância da câmera: menor aproxima o campo (faixa baixa e larga). */
  cameraZ?: number;
}) {
  return (
    <Canvas
      frameloop={paused ? "never" : "always"}
      aria-hidden
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, cameraZ], fov: 50, near: 1, far: 300 }}
      gl={{ antialias: false, alpha: true, powerPreference: "low-power" }}
      eventSource={typeof document !== "undefined" ? document.body : undefined}
      eventPrefix="client"
    >
      <Field theme={theme} scrollLinked={scrollLinked} />
    </Canvas>
  );
}
