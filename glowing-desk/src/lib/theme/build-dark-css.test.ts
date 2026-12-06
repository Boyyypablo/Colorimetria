import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildDarkCss } from "./build-dark-css";

const APP = path.resolve(__dirname, "../../app");

describe("tema escuro gerado", () => {
  it("theme-dark.css está em dia com globals.css (rode: npm run theme:dark)", () => {
    const light = readFileSync(path.join(APP, "globals.css"), "utf8");
    const current = readFileSync(path.join(APP, "theme-dark.css"), "utf8");
    expect(buildDarkCss(light).css === current).toBe(true);
  });

  it("copia a família inteira e mantém @media", () => {
    const { css } = buildDarkCss(
      `.a { color: #1a1208; border: 1px solid #eadfce; padding: 4px }
       .a { border-width: 0 }
       @media (min-width: 1024px) { .b { background: #fffdf9; background-size: 10px } }`,
    );
    expect(css).toContain('[data-theme="dark"] .a');
    expect(css).toContain("border-width: 0");
    expect(css).toMatch(/@media \(min-width: 1024px\) \{\s*\[data-theme="dark"\] \.b/);
    expect(css).toContain("background-size: 10px");
    expect(css).not.toContain("padding");
  });
});
