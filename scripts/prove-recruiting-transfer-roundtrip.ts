/** Run the recovered-pair proof. Historical unbound proof is preserved under docs. */
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const proofRoot = resolve(process.cwd(), "scripts/recruiting-transfer-proof");
if (!existsSync(resolve(proofRoot, "node_modules/tsx/dist/cli.mjs"))) {
  throw new Error("Install local proof dependencies: npm ci --ignore-scripts --prefix scripts/recruiting-transfer-proof");
}
const args = process.argv.slice(2);
if (!args.includes("--nil-root")) {
  throw new Error("Provide --nil-root <recovered NIL repository> and optional --out <evidence directory>. This proof uses disposable embedded PostgreSQL, never a hosted database.");
}
const child = spawn(process.execPath, [resolve(proofRoot, "run.mjs"), "--houze-root", process.cwd(), ...args], {
  stdio: "inherit",
});
child.on("error", (error) => { console.error(error.message); process.exitCode = 1; });
child.on("exit", (code) => { process.exitCode = code ?? 1; });
