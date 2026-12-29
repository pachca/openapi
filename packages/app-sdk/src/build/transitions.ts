// Переходы задания, как они видны в коде: куда ведут `ctx.job.next` и `ctx.job.call`, вернул ли их обработчик, доходит ли
// задание до каждого шага и до итога. Неверная запись это ошибка, а вывод о путях совет: код решает во время работы.

import { handlersOf, stepPlace, type BuiltFunctions } from '../app.js';
import type { Problem } from '../problems.js';
import { bare, chain, keyName, walk, type Node } from './ast.js';
import { boundNames, isFunction, known, type Consts } from './known.js';

/** Один `ctx.job.next(…)` или `ctx.job.call(…)`. Выбор из двух целей (`done ? "save" : "wait"`) это два перехода. */
export interface Transition {
  kind: 'next' | 'call';
  /** Имя шага, своё задание `модуль.функция` или чужое `приложение.модуль.функция`. `null`: из кода цель не видна. */
  to: string | null;
  /** Файл и строка. */
  at: string;
  /** `returned` обработчик вернул его, `field` вложенное задание в поле аргументов шага, `lost` не вернул никто, `unknown` из кода не видно. */
  use: 'returned' | 'field' | 'lost' | 'unknown';
  /** Поле аргументов шага, в которое придёт итог вложенного задания. */
  field?: string;
}

/** Переходы одного обработчика: входа или шага. */
export interface Flow {
  transitions: Transition[];
  /** Может вернуть итог сам или итогом вложенного задания. Если этого не видно из кода, считается, что может. */
  finishes: boolean;
  /** Переходы, записанные так, что платформа их отклонит. */
  problems: string[];
}

export interface FlowEnv {
  /** Имя первого параметра обработчика, если он есть. */
  ctx: string | undefined;
  at: (n: Node) => string;
  consts: Consts;
  /** Другие приложения из `apps.ts`: имя в файле и имя привязки. */
  apps: ReadonlyMap<string, string>;
}

/** Где значение лежит внутри объекта: ключи от внешнего к внутреннему, `[]` у массива. */
interface Path {
  keys: readonly string[];
  /** Объект, в поле которого значение положили первым. */
  object?: unknown;
}
type Fate = { use: 'returned' | 'lost' | 'unknown' } | { use: 'field'; field: string; object: unknown; next: Node } | { use: 'misplaced'; where: string };

/** Имя, объявленное внутри обработчика. */
interface Binding {
  declared: number;
  /** Значение приходит из параметра или разбора объекта. */
  opaque: boolean;
  values: Node[];
  reads: Node[];
  fn?: Node;
}

const RETURN_CALL = 'Вложенное задание возвращают само (return ctx.job.call(…)) или прямо в поле аргументов ctx.job.next';

export function handlerFlow(handler: Node, env: FlowEnv): Flow {
  const parents = new Map<Node, Node>();
  const bindings = new Map<string, Binding>();
  const jobCalls: { node: Node; kind: 'next' | 'call' }[] = [];
  const returns: { owner: Node; value: Node | null }[] = [];
  const binding = (name: string) => {
    const known = bindings.get(name) ?? { declared: 0, opaque: false, values: [], reads: [] };
    bindings.set(name, known);
    return known;
  };
  const declare = (pattern: Node, value?: Node | null) => {
    if (pattern.type === 'Identifier') {
      const b = binding(pattern.name);
      b.declared++;
      if (value) b.values.push(value);
      return;
    }
    for (const name of boundNames(pattern)) Object.assign(binding(name), { declared: binding(name).declared + 1, opaque: true });
  };
  const jobMethod = (n: Node): 'next' | 'call' | null => {
    const path = n.type === 'CallExpression' && env.ctx !== undefined ? chain(n.callee) : null;
    return path?.length === 3 && path[0] === env.ctx && path[1] === 'job' && (path[2] === 'next' || path[2] === 'call') ? path[2] : null;
  };
  const ownerOf = (n: Node): Node => {
    let up = parents.get(n);
    while (up && !isFunction(up)) up = parents.get(up);
    return up ?? handler;
  };

  walk(handler, (n, parent) => {
    if (parent) parents.set(n, parent);
    if (n.type === 'VariableDeclarator') declare(n.id, n.init);
    if (n.type === 'CatchClause' && n.param) declare(n.param, null);
    if (isFunction(n)) {
      if (n !== handler) for (const p of n.params as Node[]) for (const name of boundNames(p)) Object.assign(binding(name), { declared: binding(name).declared + 1, opaque: true });
      if (n.type === 'FunctionDeclaration' && n.id) Object.assign(binding(n.id.name), { declared: binding(n.id.name).declared + 1, fn: n });
      if (n.type === 'ArrowFunctionExpression' && n.body.type !== 'BlockStatement') returns.push({ owner: n, value: n.body });
    }
    if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier') binding(n.left.name).values.push(n.right);
    if (n.type === 'ReturnStatement') returns.push({ owner: ownerOf(n), value: n.argument });
    if (n.type === 'Identifier' && parent && isRead(n, parent)) binding(n.name).reads.push(n);
    const kind = jobMethod(n);
    if (kind) jobCalls.push({ node: n, kind });
  });
  for (const b of bindings.values()) if (b.values.length === 1 && isFunction(bare(b.values[0]))) b.fn = bare(b.values[0])!;
  const local = (name: string) => {
    const b = bindings.get(name);
    return b?.declared === 1 && !b.opaque ? b : undefined;
  };

  /** Что стало со значением `n`: вверх по дереву до того, кто его забрал. `seen`: имена, по чтениям которых уже идём. */
  const fates = (n: Node, path: Path, seen: ReadonlySet<string>): Fate[] => {
    const p = parents.get(n);
    if (!p) return [{ use: 'unknown' }];
    const reads = (name: string, at: Path): Fate[] => {
      const b = local(name);
      if (!b) return [{ use: 'unknown' }];
      if (seen.has(name)) return [];
      const found = b.reads.flatMap((r) => fates(r, at, new Set([...seen, name])));
      return found.length ? found : [{ use: 'lost' }];
    };
    /** Значение вернула функция `f`: сам обработчик или вложенная в него. */
    const returned = (f: Node): Fate[] => {
      if (f === handler) return path.keys.length ? [{ use: 'misplaced', where: 'внутри итога' }] : [{ use: 'returned' }];
      let [outer, up] = [f, parents.get(f)!];
      while (up.type === 'ParenthesizedExpression') [outer, up] = [up, parents.get(up)!];
      // Функция вызвана на месте, `(async () => { … })()`, или продолжает обещание, `.then(() => ctx.job.next(…))`
      if (up.type === 'CallExpression' && (up.callee === outer || (up.callee.type === 'MemberExpression' && ['then', 'catch'].includes(up.callee.property.name)))) return fates(up, path, seen);
      const name = f.type === 'FunctionDeclaration' ? f.id?.name : up.type === 'VariableDeclarator' ? up.id.name : undefined;
      const b = name === undefined ? undefined : local(name);
      if (!b || b.fn !== f) return [{ use: 'unknown' }];
      if (seen.has(name)) return [];
      const calls = b.reads.flatMap((r): Fate[] => {
        const call = parents.get(r);
        return call?.type === 'CallExpression' && call.callee === r ? fates(call, path, new Set([...seen, name])) : [{ use: 'unknown' }];
      });
      return calls.length ? calls : [{ use: 'lost' }];
    };
    switch (p.type) {
      case 'ParenthesizedExpression':
      case 'TSAsExpression':
      case 'TSSatisfiesExpression':
      case 'TSNonNullExpression':
      case 'AwaitExpression':
      case 'LogicalExpression':
        return fates(p, path, seen);
      case 'ConditionalExpression':
        return p.test === n ? [{ use: 'unknown' }] : fates(p, path, seen);
      case 'SequenceExpression':
        return p.expressions.at(-1) === n ? fates(p, path, seen) : [{ use: 'lost' }];
      case 'ExpressionStatement':
        return [{ use: 'lost' }];
      case 'UnaryExpression':
        return [{ use: p.operator === 'void' ? 'lost' : 'unknown' }];
      case 'ReturnStatement':
        return returned(ownerOf(p));
      case 'ArrowFunctionExpression':
        return p.body === n ? returned(p) : [{ use: 'unknown' }];
      case 'VariableDeclarator':
        return p.id.type === 'Identifier' ? reads(p.id.name, path) : [{ use: 'unknown' }];
      case 'AssignmentExpression': {
        if (p.left.type === 'Identifier') return reads(p.left.name, path);
        const to = p.left.type === 'MemberExpression' && !p.left.computed && p.left.object.type === 'Identifier' ? p.left : null;
        return to ? reads(to.object.name, { keys: [to.property.name, ...path.keys], object: path.object ?? to.object.name }) : [{ use: 'unknown' }];
      }
      case 'Property': {
        const key = keyName(p);
        const object = parents.get(p)!;
        return key === undefined || p.value !== n ? [{ use: 'unknown' }] : fates(object, { keys: [key, ...path.keys], object: path.object ?? object }, seen);
      }
      case 'ArrayExpression':
        return fates(p, { keys: ['[]', ...path.keys], object: path.object ?? p }, seen);
      case 'SpreadElement':
        return path.keys.length && parents.get(p)!.type === 'ObjectExpression' ? fates(parents.get(p)!, path, seen) : [{ use: 'unknown' }];
      case 'MemberExpression': {
        const [first, ...rest] = path.keys;
        if (p.object !== n || p.computed || first === undefined || first === '[]') return [{ use: 'unknown' }];
        return p.property.name === first ? fates(p, { ...path, keys: rest }, seen) : [];
      }
      case 'CallExpression': {
        const index = (p.arguments as Node[]).indexOf(n);
        const method = jobMethod(p);
        if (index === 1 && method === 'call') return [{ use: 'misplaced', where: 'в аргументах ctx.job.call' }];
        if (index === 1 && method === 'next') {
          const [field, ...deeper] = path.keys;
          if (field === undefined) return [{ use: 'misplaced', where: 'на месте всех аргументов ctx.job.next' }];
          return field === '[]' || deeper.length ? [{ use: 'misplaced', where: 'внутри массива или вложенного объекта' }] : [{ use: 'field', field, object: path.object, next: p }];
        }
        return index === 0 && chain(p.callee)?.join('.') === 'Promise.resolve' ? fates(p, path, seen) : [{ use: 'unknown' }];
      }
      default:
        return [{ use: 'unknown' }];
    }
  };

  const problems: string[] = [];
  const transitions: Transition[] = [];
  const nested = new Map<unknown, Map<string, Node>>();
  for (const { node, kind } of jobCalls) {
    const found = fates(node, { keys: [] }, new Set());
    const has = (use: Fate['use']) => found.find((f) => f.use === use);
    const field = has('field') as Extract<Fate, { use: 'field' }> | undefined;
    const misplaced = has('misplaced') as Extract<Fate, { use: 'misplaced' }> | undefined;
    const refused = misplaced ?? (field && kind === 'next' ? { where: `в поле ${field.field} аргументов` } : undefined);
    if (refused) {
      problems.push(
        kind === 'next'
          ? `${env.at(node)}: ctx.job.next стоит ${refused.where}: переход возвращают сам, return ctx.job.next("шаг", …)`
          : `${env.at(node)}: ctx.job.call стоит ${refused.where}. ${RETURN_CALL}`,
      );
    } else if (field) {
      const fields = nested.get(field.object) ?? new Map<string, Node>();
      nested.set(field.object, fields.set(field.field, field.next));
    }
    const use = refused ? 'unknown' : has('returned') ? 'returned' : field ? 'field' : has('unknown') ? 'unknown' : 'lost';
    for (const to of kind === 'next' ? stepNames(node.arguments[0], env) : jobNames(node.arguments[0], env))
      transitions.push({ kind, to, at: env.at(node), use, ...(use === 'field' ? { field: field!.field } : {}) });
  }
  for (const fields of nested.values())
    if (fields.size > 1)
      problems.push(`${env.at([...fields.values()][0]!)}: вложенных заданий в аргументах ctx.job.next ${fields.size} (${[...fields.keys()].join(', ')}), а можно одно. Остальные вызовите в следующих шагах`);

  /** Может ли значение быть итогом задания, а не переходом к шагу. */
  const ends = (raw: Node | null | undefined, seen: ReadonlySet<Node>): boolean => {
    const n = bare(raw);
    if (!n) return true;
    if (seen.has(n)) return false;
    const inside = new Set([...seen, n]);
    switch (n.type) {
      case 'AwaitExpression':
        return ends(n.argument, inside);
      case 'ConditionalExpression':
        return ends(n.consequent, inside) || ends(n.alternate, inside);
      case 'LogicalExpression':
        return ends(n.left, inside) || ends(n.right, inside);
      case 'SequenceExpression':
        return ends(n.expressions.at(-1), inside);
      case 'Identifier': {
        const values = local(n.name)?.values;
        return values?.length ? values.some((x) => ends(x, inside)) : true;
      }
      case 'CallExpression': {
        const callee = bare(n.callee);
        const fn = isFunction(callee) ? callee : callee?.type === 'Identifier' ? local(callee.name)?.fn : undefined;
        if (fn) return finishesIn(fn, inside);
        return chain(n.callee)?.join('.') === 'Promise.resolve' ? ends(n.arguments[0], inside) : jobMethod(n) !== 'next';
      }
      default:
        return true;
    }
  };
  const finishesIn = (fn: Node, seen: ReadonlySet<Node>): boolean =>
    (fn.body.type === 'BlockStatement' && falls(fn.body)) || returns.some((r) => r.owner === fn && ends(r.value, seen));
  return { transitions, finishes: finishesIn(handler, new Set()), problems };
}

/** Чтение имени, а не ключ, свойство, объявление, тип или цель присваивания. */
function isRead(n: Node, parent: Node): boolean {
  if (parent.type === 'MemberExpression') return parent.object === n || parent.computed;
  if (parent.type === 'Property') return parent.value === n || parent.computed;
  if (parent.type === 'VariableDeclarator') return parent.init === n;
  if (parent.type === 'AssignmentExpression') return parent.right === n;
  if (isFunction(parent)) return parent.body === n;
  if (parent.type.startsWith('TS')) return parent.expression === n;
  return parent.type !== 'CatchClause' && parent.type !== 'LabeledStatement' && parent.type !== 'BreakStatement' && parent.type !== 'ContinueStatement';
}

/** Доходит ли выполнение до конца оператора, то есть до следующего за ним. */
function falls(n: Node): boolean {
  switch (n.type) {
    case 'ReturnStatement':
    case 'ThrowStatement':
      return false;
    case 'BlockStatement':
      return (n.body as Node[]).every(falls);
    case 'IfStatement':
      return !n.alternate || falls(n.consequent) || falls(n.alternate);
    case 'TryStatement':
      return (!n.finalizer || falls(n.finalizer)) && (falls(n.block) || (!!n.handler && falls(n.handler.body)));
    case 'SwitchStatement': {
      const cases = n.cases as Node[];
      return !cases.some((c) => !c.test) || breaks(n) || (cases.at(-1)!.consequent as Node[]).every(falls);
    }
    case 'WhileStatement':
    case 'DoWhileStatement':
      return !(n.test.type === 'Literal' && n.test.value === true) || breaks(n);
    case 'ForStatement':
      return !!n.test || breaks(n);
    default:
      return true;
  }
}
function breaks(n: Node): boolean {
  let found = false;
  walk(n, (x) => void (found ||= x.type === 'BreakStatement'));
  return found;
}

/** Имена шагов в первом аргументе `ctx.job.next`. */
function stepNames(raw: Node | undefined, env: FlowEnv): (string | null)[] {
  const n = bare(raw);
  if (n?.type === 'ConditionalExpression') return [...stepNames(n.consequent, env), ...stepNames(n.alternate, env)];
  const value = known(n, env.consts)?.value;
  return [typeof value === 'string' ? value : null];
}

/** Задания в первом аргументе `ctx.job.call`: свои `internal.reports.collect` и чужие `ctx.apps(analystApp).user.analysis.run`. */
function jobNames(raw: Node | undefined, env: FlowEnv): (string | null)[] {
  let n = bare(raw);
  if (n?.type === 'ConditionalExpression') return [...jobNames(n.consequent, env), ...jobNames(n.alternate, env)];
  if (n?.type === 'Literal') return [typeof n.value === 'string' ? n.value : null];
  const path: string[] = [];
  for (; n?.type === 'MemberExpression' && !n.computed; n = bare(n.object)) path.unshift(n.property.name);
  if (n?.type === 'Identifier' && n.name === 'http' && path.length === 1 && path[0] === 'fetch') return ['http.fetch'];
  if (path.at(-1) === 'saveFile' || path.at(-1) === 'uploadFile') return ['pachca.' + path.at(-1)];
  if (n?.type === 'Identifier' && path.length === 2) return [path.join('.')];
  const app = n?.type === 'CallExpression' && n.arguments[0]?.type === 'Identifier' ? env.apps.get(n.arguments[0].name) : undefined;
  return [app !== undefined && path.length === 3 ? [app, ...path.slice(1)].join('.') : null];
}

/** Что `check` говорит о переходах: ошибки записи и советы о путях. */
export interface TransitionReport {
  problems: Problem[];
  warnings: Problem[];
}

/**
 * Переходы всех заданий. `hidden`: где обработчик отдал `ctx` функции, тип которой не прочитать. Пока часть переходов не видна,
 * недостижимых шагов и циклов без итога разбор не называет: они могут быть в невидимой части.
 */
export function transitionReport(flows: ReadonlyMap<string, Flow>, functions: BuiltFunctions, hidden: (at: string) => string | undefined): TransitionReport {
  const report: TransitionReport = { problems: [], warnings: [] };
  for (const [fn, f] of Object.entries(functions)) if (f.kind === 'job') jobReport(fn, Object.keys(f.steps ?? {}), handlersOf(fn, f).map((h) => h.at), flows, hidden, report);
  return report;
}

function jobReport(fn: string, steps: readonly string[], handlers: readonly string[], flows: ReadonlyMap<string, Flow>, hidden: (at: string) => string | undefined, { problems, warnings }: TransitionReport): void {
  const own = handlers.flatMap((at) => (flows.has(at) ? [[at, flows.get(at)!] as const] : []));
  if (own.length !== handlers.length) {
    if (steps.length) warnings.push({ place: { at: fn }, text: [`${fn}: переходы задания из кода не видны. Объявите его прямо в файле server/: export const задание = job({ … })`] });
    return;
  }
  const lost = new Set<string>();
  for (const [at, flow] of own) {
    for (const text of flow.problems) problems.push({ text: [text] });
    if (hidden(at) && steps.length) warnings.push({ text: [`${hidden(at)}: ${at}: ctx передан функции без типа Ctx<…>: переходов в ней не видно, пути задания проверены не полностью`] });
    for (const t of flow.transitions) {
      const say = (text: string) => void warnings.push({ text: [`${t.at}: ${at}: ${text}`] });
      if (t.kind === 'next' && t.to !== null && !steps.includes(t.to)) {
        problems.push({ text: [`${t.at}: ${at}: шага ${t.to} нет: ${steps.length ? `у задания есть ${steps.join(', ')}` : 'у задания нет steps'}`] });
      } else if (t.use === 'lost') {
        if (t.kind === 'next' && t.to !== null) lost.add(t.to);
        say(
          t.kind === 'next'
            ? `переход к шагу ${t.to ?? ''} не возвращён, и его не будет. Напишите return ctx.job.next(${t.to === null ? '…' : `"${t.to}", …`})`.replace('шагу  ', 'шагу ')
            : `вложенное задание ${t.to ?? ''} не возвращено, и оно не запустится. ${RETURN_CALL}`.replace('задание  ', 'задание '),
        );
      } else if (t.to === null) {
        say(t.kind === 'next' ? 'имя шага в ctx.job.next вычисляется, проверить переход нельзя. Пишите имя строкой' : 'задание в ctx.job.call не видно из кода, проверить вызов нельзя. Пишите ссылку internal.модуль.задание');
      } else if (t.use === 'unknown' && !flow.problems.some((p) => p.startsWith(`${t.at}: `))) {
        say(`${t.kind === 'next' ? `переход к шагу ${t.to}` : `вложенное задание ${t.to}`} уходит в другой код, и вернётся ли он, не видно. Возвращайте его из обработчика`);
      }
    }
  }
  if (!steps.length) return;

  const nameOf = (at: string) => (at === fn ? 'вход' : at.slice(stepPlace(fn, '').length));
  /** Куда ведёт обработчик: шаг и место перехода. */
  const next = new Map(own.map(([at, { transitions }]) => [at, transitions.flatMap((t) => (t.kind === 'next' && t.use !== 'lost' && t.to !== null && steps.includes(t.to) ? [{ to: stepPlace(fn, t.to), at: t.at }] : []))]));
  const open = new Set(own.filter(([at, { transitions }]) => !!hidden(at) || transitions.some((t) => t.kind === 'next' && t.to === null && t.use !== 'lost')).map(([at]) => at));
  const reached = new Set([fn]);
  for (const at of reached) for (const { to } of next.get(at)!) reached.add(to);
  if (![...reached].some((at) => open.has(at))) {
    for (const step of steps) {
      const at = stepPlace(fn, step);
      if (reached.has(at) || lost.has(step)) continue;
      const from = own.flatMap(([other]) => (other !== at && next.get(other)!.some(({ to }) => to === at) ? [nameOf(other)] : []));
      const why = from.length ? `на него переходит только ${from.join(', ')}, а туда задание не попадает` : 'на него нет перехода';
      warnings.push({ place: { at }, text: [`${fn}: шаг ${step} недостижим от входа: ${why}. Верните ctx.job.next("${step}", …) или уберите шаг из steps`] });
    }
  }
  // Откуда можно дойти до итога: обратный обход от обработчиков, которые его возвращают
  const finishing = new Set(own.filter(([at, flow]) => flow.finishes || open.has(at)).map(([at]) => at));
  for (let grown = true; grown; ) {
    grown = false;
    for (const [at] of own) if (!finishing.has(at) && next.get(at)!.some(({ to }) => finishing.has(to))) grown = !!finishing.add(at);
  }
  const looped = new Set<string>();
  for (const at of reached) {
    if (finishing.has(at) || looped.has(at)) continue;
    const loop = loopThrough(next, at);
    if (!loop) continue;
    for (const { from } of loop) looped.add(from);
    warnings.push({
      place: { at },
      text: [`${fn}: цикл шагов без выхода: ${loop.map(({ from, at: where }) => `${nameOf(from)} (${where})`).join(' → ')} → ${nameOf(at)}. Итог здесь никто не возвращает, и задание остановит только общий срок. Верните итог, когда работа закончена`],
    });
  }
}

/** Кратчайший цикл переходов через `start`. */
function loopThrough(next: ReadonlyMap<string, readonly { to: string; at: string }[]>, start: string): { from: string; at: string }[] | null {
  const queue: { node: string; path: { from: string; at: string }[] }[] = [{ node: start, path: [] }];
  const seen = new Set<string>();
  for (let item = queue.shift(); item; item = queue.shift()) {
    for (const { to, at } of next.get(item.node) ?? []) {
      const path = [...item.path, { from: item.node, at }];
      if (to === start) return path;
      if (seen.has(to)) continue;
      seen.add(to);
      queue.push({ node: to, path });
    }
  }
  return null;
}
