/**
 * Tema escuro do painel gerado a partir do CSS claro.
 *
 * Para cada regra com cor, cria a mesma regra sob [data-theme="dark"] com as
 * cores convertidas (dark-color.ts). Sombras ficam como estão.
 */
import postcss, { type AtRule, type ChildNode, type Container, type Rule } from "postcss";
import { darkenCssValue } from "./dark-color";

const DARK = '[data-theme="dark"]';

const HEADER = `/* Gerado por scripts/build-dark-theme.ts a partir de globals.css — não editar à mão.
   Rodar: npm run theme:dark */
:root${DARK} {
  color-scheme: dark;
}
`;

const SKIP_PROPS = new Set(["box-shadow", "text-shadow", "filter", "backdrop-filter"]);
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;
/**
 * Famílias com cor: copiadas SEMPRE e por inteiro (inclusive border-width,
 * background-size…), mesmo sem cor fixa. Assim a cascata do escuro segue a
 * mesma ordem do claro e um atalho (border/background) copiado não vence uma
 * propriedade parcial declarada depois no claro.
 */
const COLOR_PROPS =
  /^(color|background(-[a-z-]+)?|border(-[a-z-]+)?|outline(-[a-z-]+)?|fill|stroke|caret-color|accent-color|text-decoration(-[a-z-]+)?|column-rule(-[a-z-]+)?)$/;

function darkSelector(sel: string): string {
  const s = sel.trim();
  if (s.startsWith(":root")) return `:root${DARK}${s.slice(":root".length)}`;
  if (/^html\b/.test(s)) return `html${DARK}${s.slice(4)}`;
  return `${DARK} ${s}`;
}

function insideKeyframes(node: ChildNode): boolean {
  let p = node.parent as Container | undefined;
  while (p) {
    if (p.type === "atrule" && /keyframes$/i.test((p as AtRule).name)) return true;
    p = p.parent as Container | undefined;
  }
  return false;
}

/** Recria a cadeia de @media/@supports ao redor da regra na saída. */
function wrapInParents(rule: Rule, original: Rule): ChildNode {
  let node: ChildNode = rule;
  let p = original.parent as Container | undefined;
  while (p && p.type === "atrule") {
    const at = p as AtRule;
    const clone = postcss.atRule({ name: at.name, params: at.params });
    clone.append(node);
    node = clone;
    p = at.parent as Container | undefined;
  }
  return node;
}

/** Gera o CSS do tema escuro a partir do CSS do tema claro. */
export function buildDarkCss(css: string): { css: string; rules: number; decls: number } {
  const input = postcss.parse(css);
  const out = postcss.root();
  let rules = 0;
  let decls = 0;

  input.walkRules((rule) => {
    if (insideKeyframes(rule)) return;
    const changed = postcss.rule({ selectors: rule.selectors.map(darkSelector) });
    rule.each((child) => {
      if (child.type !== "decl") return;
      if (SKIP_PROPS.has(child.prop)) return;
      const hasLiteral = COLOR_RE.test(child.value);
      if (child.prop.startsWith("--")) {
        if (!hasLiteral) return;
      } else if (!COLOR_PROPS.test(child.prop)) {
        return;
      }
      const value = hasLiteral ? darkenCssValue(child.value) : child.value;
      changed.append(postcss.decl({ prop: child.prop, value, important: child.important }));
      decls += 1;
    });
    if (changed.nodes.length === 0) return;
    out.append(wrapInParents(changed, rule));
    rules += 1;
  });

  return { css: `${HEADER}\n${out.toString()}\n`, rules, decls };
}
