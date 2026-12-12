/** 3D só onde vale a pena: tela larga, mouse, sem reduced-motion e com WebGL. */
export function canRun3D() {
  if (!window.matchMedia("(min-width: 768px) and (pointer: fine)").matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    // Sem GPU de verdade (SwiftShader, llvmpipe) o campo roda na CPU e trava a página: fica o SVG.
    const gl = document
      .createElement("canvas")
      .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const renderer = String(gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !/swiftshader|llvmpipe|software/i.test(renderer);
  } catch {
    return false;
  }
}
