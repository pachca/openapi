import { join, relative, sep } from 'node:path';
import { API, SignatureKind, SymbolFlags, type Checker, type Type } from 'typescript/unstable/sync';
import {
  isCallExpression, isIdentifier, isObjectLiteralExpression, isPropertyAssignment,
  isMethodDeclaration, isShorthandPropertyAssignment,
  isExpressionStatement, isVoidExpression, isVariableDeclaration, type Identifier, type Expression, type Node,
} from 'typescript/unstable/ast';
import type { BuiltFunction } from '../app.js';

/** Берём только тип ошибки, покидающей обработчик. Перехваченный err в теле или в хелпере в контракт не попадает. */
function errorCodes(checker: Checker, handler: Node, codes: Set<string>) {
  const type = checker.getTypeAtLocation(handler);
  if (!type) return;
  const property = (t: Type, name: string) => {
    const symbol = checker.getPropertyOfType(t, name);
    return symbol && checker.getTypeOfSymbol(symbol);
  };
  const each = (t: Type | undefined, visit: (x: Type) => void) => {
    if (!t) return;
    if (t.isUnionType()) t.getTypes()?.forEach((part) => each(part, visit));
    else visit(t);
  };
  const add = (e?: Type) => each(e, (error) => each(property(error, 'code'), (c) => {
    if (c.isStringLiteralType() && !c.value.startsWith('platform_')) codes.add(c.value);
  }));
  const outcome = (t: Type) => {
    if (t.isTypeReference()) {
      const name = t.getSymbol()?.name;
      if (name === 'Promise' || name === 'PromiseLike') return each(checker.getTypeArguments(t)[0], outcome);
      if (name === 'ResultAsync') return add(checker.getTypeArguments(t)[1]);
    }
    add(property(t, 'error'));
  };
  for (const sig of checker.getSignaturesOfType(type, SignatureKind.Call)) each(checker.getReturnTypeOfSignature(sig), outcome);
}

export function inferErrors(dir: string, functions: Record<string, BuiltFunction>) {
  const entries = Object.entries(functions).filter(([, f]) => f.callers?.api);
  if (!entries.length) return;
  const api = new API({ cwd: dir });
  try {
    const config = join(dir, '_generated/tsconfig.server.json');
    const snapshot = api.updateSnapshot({ openProjects: [config] });
    const project = snapshot.getProject(config)!;
    for (const [fn, f] of entries) {
      const [module, name] = fn.split('.');
      const source = project.program.getSourceFile(join(dir, 'server', module + '.ts'));
      const codes = new Set<string>();
      const collect = (obj: Expression) => {
        if (!isObjectLiteralExpression(obj)) return;
        for (const p of obj.properties) {
          if (isMethodDeclaration(p) || isShorthandPropertyAssignment(p)) {
            if (isIdentifier(p.name) && p.name.text === 'handler') errorCodes(project.checker, p.name, codes);
            continue;
          }
          if (!isPropertyAssignment(p) || !isIdentifier(p.name)) continue;
          if (p.name.text === 'handler') errorCodes(project.checker, p.initializer, codes);
          if (p.name.text === 'steps' && isObjectLiteralExpression(p.initializer)) {
            for (const step of p.initializer.properties) if (isPropertyAssignment(step)) collect(step.initializer);
          }
        }
      };
      if (!source) continue;
      const owner = project.checker.getSymbolAtLocation(source);
      const exported = owner && project.checker.getMemberInModuleExports(owner, name!);
      if (!exported) continue;
      const symbol = exported.flags & SymbolFlags.Alias ? project.checker.getAliasedSymbol(exported) : exported;
      const declaration = symbol.valueDeclaration?.resolve();
      if (!declaration || !isVariableDeclaration(declaration)) continue;
      const init = declaration.initializer;
      if (init && isCallExpression(init) && init.arguments[0]) collect(init.arguments[0]);
      if (codes.size) f.errors = [...codes].sort();
    }
  } finally {
    api.close();
  }
}

function resultType(checker: Checker, type: Type | undefined): boolean {
  if (!type) return false;
  if (type.isUnionType()) return type.getTypes()?.some((t) => resultType(checker, t)) ?? false;
  if (!type.isTypeReference()) return false;
  const name = type.getSymbol()?.name;
  if (name === 'Promise' || name === 'PromiseLike') return resultType(checker, checker.getTypeArguments(type)[0]);
  return name === 'Ok' || name === 'Err' || name === 'ResultAsync';
}

/** Проверяем только сам факт чтения. После первой передачи значения дальнейший выбор ветки остаётся за автором. */
export function unusedResults(dir: string): string[] {
  const api = new API({ cwd: dir });
  try {
    const config = join(dir, '_generated/tsconfig.json');
    const project = api.updateSnapshot({ openProjects: [config] }).getProject(config)!;
    const { checker, program } = project;
    const problems: string[] = [];
    for (const file of program.getSourceFileNames()) {
      const path = relative(dir, file).split(sep).join('/');
      if (/^(\.\.\/|_generated\/|dist\/)|(^|\/)node_modules\/|\.d\.[cm]?ts$/.test(path)) continue;
      const source = program.getSourceFile(file);
      if (!source) continue;
      const candidates: { node: Node; name?: Identifier }[] = [];
      const visit = (n: Node) => {
        if (isExpressionStatement(n) && !isVoidExpression(n.expression)) candidates.push({ node: n.expression });
        if (isVoidExpression(n)) candidates.push({ node: n.expression });
        if (isVariableDeclaration(n) && n.initializer && isIdentifier(n.name) && n.parent.parent.parent !== source) {
          candidates.push({ node: n.initializer, name: n.name });
        }
        n.forEachChild(visit);
      };
      source.forEachChild(visit);
      if (!candidates.length) continue;
      const types = checker.getTypeAtLocation(candidates.map(({ node }) => node));
      candidates.forEach(({ node, name }, i) => {
        if (!resultType(checker, types[i])) return;
        if (name) {
          const symbol = checker.getSymbolAtLocation(name);
          if (!symbol || checker.getReferencesToSymbolInFile(file, symbol).length > 1) return;
        }
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        problems.push(`${path}:${line + 1}: ${name ? 'результат в ' + name.text + ' не прочитан' : 'результат отброшен'}. Обработайте Result или верните его вызывающему`);
      });
    }
    return problems;
  } finally {
    api.close();
  }
}
