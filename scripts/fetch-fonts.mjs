// Baixa Clash Display e Satoshi direto do Fontshare (ITF Free Font License 2.0).
// A licença permite hospedar no próprio site, mas proíbe redistribuir os arquivos por repositório público,
// por isso os .woff2 ficam fora do git (D10) e são obtidos aqui, no postinstall, em cada máquina e no deploy.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "fonts");
const wanted = [
  { family: "clash-display", file: "ClashDisplay-Variable.woff2" },
  { family: "satoshi", file: "Satoshi-Variable.woff2" },
];

mkdirSync(outDir, { recursive: true });

for (const { family, file } of wanted) {
  const target = join(outDir, file);
  if (existsSync(target)) continue;
  const res = await fetch(`https://api.fontshare.com/v2/fonts/download/${family}`);
  if (!res.ok) throw new Error(`Fontshare respondeu ${res.status} para ${family}`);
  const entries = unzipSync(new Uint8Array(await res.arrayBuffer()), {
    filter: (f) => f.name.endsWith(`/WEB/fonts/${file}`),
  });
  const data = Object.values(entries)[0];
  if (!data) throw new Error(`${file} não veio no zip de ${family}`);
  writeFileSync(target, data);
  console.log(`fonte baixada: ${file} (${data.length} bytes)`);
}
