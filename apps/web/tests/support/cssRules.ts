/**
 * A small CSS walker for asserting on index.css: it records every rule with the
 * chain of selectors / at-rules above it and the declarations inside it.
 * It understands comments, quoted strings and nesting, which is all index.css uses.
 */
export type Declarations = Readonly<Record<string, string>>;

export interface CssRule {
  readonly path: readonly string[];
  readonly declarations: Declarations;
}

function addDeclaration(raw: string, into: Record<string, string>): void {
  const colon = raw.indexOf(':');
  if (colon <= 0) {
    return;
  }
  const property = raw.slice(0, colon).trim();
  if (!/^-{0,2}[a-zA-Z][\w-]*$/.test(property)) {
    return;
  }
  into[property] = raw
    .slice(colon + 1)
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCssRules(css: string): CssRule[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: CssRule[] = [];

  const walk = (start: number, path: readonly string[]): number => {
    const declarations: Record<string, string> = {};
    let buffer = '';
    let i = start;
    while (i < source.length) {
      const ch = source.charAt(i);
      if (ch === '"' || ch === "'") {
        const end = source.indexOf(ch, i + 1);
        const stop = end === -1 ? source.length : end + 1;
        buffer += source.slice(i, stop);
        i = stop;
        continue;
      }
      if (ch === '{') {
        const header = buffer.replace(/\s+/g, ' ').trim();
        buffer = '';
        i = walk(i + 1, [...path, header]);
        continue;
      }
      if (ch === '}') {
        addDeclaration(buffer, declarations);
        rules.push({ path, declarations });
        return i + 1;
      }
      if (ch === ';') {
        addDeclaration(buffer, declarations);
        buffer = '';
        i += 1;
        continue;
      }
      buffer += ch;
      i += 1;
    }
    addDeclaration(buffer, declarations);
    rules.push({ path, declarations });
    return i;
  };

  walk(0, []);
  return rules;
}

/** Merges the declarations of every rule whose path matches, in source order. */
export function declarationsWhere(
  rules: readonly CssRule[],
  match: (path: readonly string[]) => boolean,
): Declarations {
  const merged: Record<string, string> = {};
  for (const rule of rules) {
    if (match(rule.path)) {
      Object.assign(merged, rule.declarations);
    }
  }
  return merged;
}

export function lastSelector(path: readonly string[]): string {
  return path[path.length - 1] ?? '';
}
