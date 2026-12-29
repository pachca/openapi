import { join, relative, sep } from 'node:path';
import { API, SignatureKind, SymbolFlags, TypeFlags, type Checker, type Type } from 'typescript/unstable/sync';
import {
  isCallExpression, isIdentifier, isObjectLiteralExpression, isPropertyAssignment,
  isMethodDeclaration, isShorthandPropertyAssignment,
  isAssignmentOperator, isAwaitExpression, isBinaryExpression, isExpressionStatement, isVoidExpression, isVariableDeclaration, type Identifier, type Expression, type Node,
} from 'typescript/unstable/ast';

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

export function exportedErrors(dir: string, entries: string[]) {
  const errors: Record<string, string[]> = {};
  const api = new API({ cwd: dir });
  try {
    const config = join(dir, '_generated/tsconfig.server.json');
    const snapshot = api.updateSnapshot({ openProjects: [config] });
    const project = snapshot.getProject(config)!;
    for (const fn of entries) {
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
      if (codes.size) errors[fn] = [...codes].sort();
    }
    return errors;
  } finally {
    api.close();
  }
}

/** `awaited`: значение дождались, и массив `Result` это исходы `Promise.all`. Другой массив бывает итогом `sort` или `splice`, его отбросить можно. */
function resultType(checker: Checker, type: Type | undefined, awaited: boolean): boolean {
  if (!type) return false;
  if (type.isUnionType()) return type.getTypes()?.some((t) => resultType(checker, t, awaited)) ?? false;
  if (!type.isTypeReference()) return false;
  const name = type.getSymbol()?.name;
  if (name === 'Promise' || name === 'PromiseLike') return resultType(checker, checker.getTypeArguments(type)[0], true);
  if (awaited && (name === 'Array' || type.getTarget().isTupleType())) return checker.getTypeArguments(type).some((t) => resultType(checker, t, false));
  return name === 'Ok' || name === 'Err' || name === 'ResultAsync';
}

/** Есть ли среди исходов обработчика что-то кроме `Result` и перехода задания. `any` пропускаем: он бывает следствием другой ошибки типов. */
function plainOutcome(checker: Checker, type: Type | undefined): boolean {
  if (!type || type.flags & (TypeFlags.Any | TypeFlags.Never)) return false;
  if (type.isUnionType()) return type.getTypes()?.some((t) => plainOutcome(checker, t)) ?? false;
  const name = type.getSymbol()?.name;
  if (type.isTypeReference() && (name === 'Promise' || name === 'PromiseLike')) return plainOutcome(checker, checker.getTypeArguments(type)[0]);
  return !['Ok', 'Err', 'ResultAsync', 'JobNext', 'JobCall'].includes(name ?? '');
}

/** Обработчики, которые вернули не `Result`: tsc называет строку объявления, а у шага задания ещё и чужую причину. */
export function plainResults(dir: string): string[] {
  const api = new API({ cwd: dir });
  try {
    const config = join(dir, '_generated/tsconfig.server.json');
    const { checker, program } = api.updateSnapshot({ openProjects: [config] }).getProject(config)!;
    const problems: string[] = [];
    for (const file of program.getSourceFileNames()) {
      const path = relative(dir, file).split(sep).join('/');
      const source = path.startsWith('server/') ? program.getSourceFile(file) : undefined;
      if (!source) continue;
      const visit = (n: Node) => {
        if (isObjectLiteralExpression(n)) {
          const field = (name: string) => n.properties.filter(isPropertyAssignment).find((p) => isIdentifier(p.name) && p.name.text === name);
          const handler = field('docs') && field('handler');
          const type = handler && checker.getTypeAtLocation(handler.initializer);
          if (handler && type && checker.getSignaturesOfType(type, SignatureKind.Call).some((sig) => plainOutcome(checker, checker.getReturnTypeOfSignature(sig)))) {
            const { line } = source.getLineAndCharacterOfPosition(handler.getStart(source));
            problems.push(`${path}:${line + 1}: обработчик не во всех случаях возвращает Result: верните ok(значение) или err({ code, message }), без значения ok()`);
          }
        }
        n.forEachChild(visit);
      };
      source.forEachChild(visit);
    }
    return problems;
  } finally {
    api.close();
  }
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
        // Присвоенное читают через саму переменную: `sent = await send()` в цикле или по веткам
        const assigned = isExpressionStatement(n) && isBinaryExpression(n.expression) && isAssignmentOperator(n.expression.operatorToken.kind);
        if (isExpressionStatement(n) && !isVoidExpression(n.expression) && !assigned) candidates.push({ node: n.expression });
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
        if (!resultType(checker, types[i], isAwaitExpression(node))) return;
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
