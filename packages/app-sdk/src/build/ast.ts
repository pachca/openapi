/** Узел дерева исходника от разборщика Vite. */
export type Node = { type: string; start: number; end: number; [key: string]: any };

export const children = (n: Node): Node[] =>
  Object.entries(n).flatMap(([k, v]) =>
    k === 'parent' ? [] : Array.isArray(v) ? v.filter((x) => x && typeof x.type === 'string') : v && typeof v === 'object' && typeof v.type === 'string' ? [v] : []
  );

export function walk(n: Node, visit: (n: Node, parent: Node | null) => void, parent: Node | null = null) {
  visit(n, parent);
  for (const c of children(n)) walk(c, visit, n);
}

/** Снять `as const`, `satisfies`, `!` и скобки. */
export const bare = (n: Node | null | undefined): Node | null | undefined => {
  while (n && (n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression' || n.type === 'TSNonNullExpression' || n.type === 'ParenthesizedExpression'))
    n = n.expression;
  return n;
};

export function isLiteral(raw: Node | null | undefined): boolean {
  const n = bare(raw);
  if (!n) return false;
  switch (n.type) {
    case 'Literal':
      return true;
    case 'TemplateLiteral':
      return n.expressions.length === 0;
    case 'UnaryExpression':
      return n.operator === '-' && bare(n.argument)?.type === 'Literal';
    case 'ArrayExpression':
      return n.elements.every((e: Node | null) => e !== null && isLiteral(e));
    case 'ObjectExpression':
      return n.properties.every((p: Node) => p.type === 'Property' && !p.computed && p.kind === 'init' && !p.method && isLiteral(p.value));
    default:
      return false;
  }
}

export const keyName = (p: Node): string | undefined => (p.computed ? undefined : p.key.type === 'Identifier' ? p.key.name : p.key.type === 'Literal' ? String(p.key.value) : undefined);

/** Статическая цепочка `a.b.c` или `null`, если в ней есть вычисляемая часть. */
export function chain(n: Node): string[] | null {
  n = bare(n)!;
  if (n.type === 'Identifier') return [n.name];
  if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') {
    const head = chain(n.object);
    return head && [...head, n.property.name];
  }
  return null;
}
