/**
 * Gera src/app/theme-dark.css a partir de src/app/globals.css.
 * Rodar sempre que o globals.css mudar:  npm run theme:dark
 * (o teste src/lib/theme/build-dark-css.test.ts falha se o arquivo estiver desatualizado)
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDarkCss } from "../src/lib/theme/build-dark-css";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "src/app/globals.css");
const OUT = path.join(root, "src/app/theme-dark.css");

const { css, rules, decls } = buildDarkCss(readFileSync(SRC, "utf8"));
writeFileSync(OUT, css, "utf8");
console.log(JSON.stringify({ out: path.relative(root, OUT), rules, decls }));
