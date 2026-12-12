import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { arch, platform } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

/**
 * Postgres local de verdade (D31), com os binários do pacote `embedded-postgres`: sem Docker, sem instalador.
 *   up     cria o cluster em `.pgdata/` na primeira vez, sobe o servidor em segundo plano e cria os bancos
 *   down   desliga
 *   status diz se está rodando
 * O `start()` da biblioteca derruba o banco quando o script termina; por isso subir e descer é com o `pg_ctl`
 * que vem junto, e da biblioteca só se usa o `initialise()` (initdb com senha) e o cliente para criar os bancos.
 * Usuário e senha só valem nesta máquina, e a porta só escuta em localhost.
 */
const PORT = 54320;
const USER = "postgres";
const PASSWORD = "postgres";
const DATABASES = ["crava", "crava_shadow"];
const dataDir = path.resolve(".pgdata");
const logFile = path.join(dataDir, "server.log");

async function binaries(): Promise<{ pg_ctl: string }> {
  // O pacote dos binários é dependência do embedded-postgres, não do projeto: resolve a partir dele.
  const req = createRequire(createRequire(import.meta.url).resolve("embedded-postgres"));
  const os = platform() === "win32" ? "windows" : platform();
  return import(pathToFileURL(req.resolve(`@embedded-postgres/${os}-${arch()}`)).href);
}

/**
 * `detach`: no `start`, o servidor herda a saída do pg_ctl; com pipe ou inherit o Node espera essa saída fechar e
 * trava para sempre (Windows). A saída do servidor vai para o `-l server.log`.
 */
const STDIO = { quiet: "pipe", inherit: "inherit", detach: "ignore" } as const;

function pgCtl(bin: string, args: string[], mode: keyof typeof STDIO = "inherit") {
  return execFileSync(bin, args, { stdio: STDIO[mode] });
}

function isRunning(bin: string) {
  try {
    pgCtl(bin, ["status", "-D", dataDir], "quiet");
    return true;
  } catch {
    return false; // código 3: não está rodando
  }
}

async function up() {
  const { pg_ctl } = await binaries();
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    port: PORT,
    user: USER,
    password: PASSWORD,
    persistent: true,
    // Sem isto o initdb pega a codificação do Windows (WIN1252), e o seed quebra no "−" das linhas de handicap.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
    console.log(`[db] criando o cluster em ${dataDir}`);
    await pg.initialise();
  }
  if (isRunning(pg_ctl)) {
    console.log(`[db] já está rodando na porta ${PORT}`);
  } else {
    mkdirSync(dataDir, { recursive: true });
    pgCtl(
      pg_ctl,
      [
        "start",
        "-D",
        dataDir,
        "-l",
        logFile,
        "-w",
        "-o",
        `-p ${PORT} -c listen_addresses=localhost`,
      ],
      "detach",
    );
    console.log(`[db] servidor no ar na porta ${PORT}`);
  }
  const client = pg.getPgClient();
  await client.connect();
  try {
    for (const name of DATABASES) {
      const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [
        name,
      ]);
      if (!rowCount) {
        await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
        console.log(`[db] banco ${name} criado`);
      }
    }
  } finally {
    await client.end();
  }
  console.log(`[db] pronto: postgres://${USER}:${PASSWORD}@localhost:${PORT}/${DATABASES[0]}`);
}

async function down() {
  const { pg_ctl } = await binaries();
  if (!isRunning(pg_ctl)) return console.log("[db] já está parado");
  pgCtl(pg_ctl, ["stop", "-D", dataDir, "-m", "fast", "-w"]);
}

async function status() {
  const { pg_ctl } = await binaries();
  console.log(isRunning(pg_ctl) ? `[db] rodando na porta ${PORT}` : "[db] parado");
}

const cmd = process.argv[2];
if (cmd === "up") await up();
else if (cmd === "down") await down();
else if (cmd === "status") await status();
else throw new Error("uso: db.mts up | down | status");
