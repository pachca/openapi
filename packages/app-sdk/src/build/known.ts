import { argsTooLarge, ruleNameProblem } from '../app.js';
import { cronProblem } from '../cron.js';
import { bytesText, jsonBytes, MAX_TIME, timeText, type Limits } from '../limits.js';
import { bare, chain, children, keyName, walk, type Node } from './ast.js';

/** Постоянные файла, значение которых видно из кода: `const DAY = 24 * 60 * 60 * 1000`. */
export type Consts = ReadonlyMap<string, Node>;

/** Имена, которые связывает образец: `a`, `{ a, b: c }`, `[a]`. */
export function boundNames(pattern: Node | null | undefined): string[] {
  if (!pattern) return [];
  if (pattern.type === 'Identifier') return [pattern.name];
  if (pattern.type === 'Property') return boundNames(pattern.value);
  if (pattern.type === 'AssignmentPattern') return boundNames(pattern.left);
  return children(pattern).filter((n) => !n.type.startsWith('TS')).flatMap(boundNames);
}

export const isFunction = (n: Node | null | undefined): boolean => n?.type === 'FunctionDeclaration' || n?.type === 'ArrowFunctionExpression' || n?.type === 'FunctionExpression';

/** `const` верхнего уровня. Имя, которое в файле занято ещё раз, не берётся: какое из них видно в месте чтения, разбор не решает. */
export function constsOf(program: Node): Consts {
  const declared = new Map<string, number>();
  const count = (names: string[]) => names.forEach((name) => declared.set(name, (declared.get(name) ?? 0) + 1));
  walk(program, (n) => {
    if (n.type === 'VariableDeclarator') count(boundNames(n.id));
    if (isFunction(n)) count([...(n.id ? [n.id.name] : []), ...(n.params as Node[]).flatMap(boundNames)]);
    if (n.type === 'CatchClause') count(boundNames(n.param));
  });
  const out = new Map<string, Node>();
  for (const s of program.body as Node[]) {
    const d = s.type === 'ExportNamedDeclaration' ? s.declaration : s;
    if (d?.type !== 'VariableDeclaration' || d.kind !== 'const') continue;
    for (const { id, init } of d.declarations as Node[]) if (id.type === 'Identifier' && init && declared.get(id.name) === 1) out.set(id.name, init);
  }
  return out;
}

const ARITHMETIC: Readonly<Record<string, (a: any, b: any) => unknown>> = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b, '**': (a, b) => a ** b,
};
const isPrimitive = (v: unknown) => typeof v === 'number' || typeof v === 'string';

/** Значение выражения, если оно известно до запуска: литералы, арифметика и постоянные файла. `null`: его вычислит код. */
export function known(raw: Node | null | undefined, consts: Consts, path: readonly string[] = []): { value: unknown } | null {
  const n = bare(raw);
  if (!n) return null;
  const all = (list: readonly (Node | null)[]) => {
    const out = list.map((e) => (e ? known(e, consts, path) : null));
    return out.every((x) => x !== null) ? (out as { value: unknown }[]).map((x) => x.value) : null;
  };
  switch (n.type) {
    case 'Literal':
      return n.bigint || n.regex ? null : { value: n.value };
    case 'Identifier': {
      if (n.name === 'undefined') return { value: undefined };
      const init = consts.get(n.name);
      return init && !path.includes(n.name) ? known(init, consts, [...path, n.name]) : null;
    }
    case 'TemplateLiteral': {
      const values = all(n.expressions);
      return values && values.every(isPrimitive) ? { value: n.quasis.map((q: Node, i: number) => `${q.value.cooked}${i < values.length ? String(values[i]) : ''}`).join('') } : null;
    }
    case 'UnaryExpression': {
      const x = known(n.argument, consts, path);
      return typeof x?.value === 'number' && (n.operator === '-' || n.operator === '+') ? { value: n.operator === '-' ? -x.value : x.value } : null;
    }
    case 'BinaryExpression': {
      const values = all([n.left, n.right]);
      const run = Object.hasOwn(ARITHMETIC, n.operator) ? ARITHMETIC[n.operator] : undefined;
      return values && run && values.every(isPrimitive) ? { value: run(values[0], values[1]) } : null;
    }
    case 'ArrayExpression': {
      const values = all(n.elements);
      return values && { value: values };
    }
    case 'ObjectExpression': {
      const entries: [string, unknown][] = [];
      for (const p of n.properties as Node[]) {
        const key = p.type === 'Property' && !p.method ? keyName(p) : undefined;
        const x = key === undefined ? null : known(p.value, consts, path);
        if (!x) return null;
        entries.push([key!, x.value]);
      }
      return { value: Object.fromEntries(entries) };
    }
    default:
      return null;
  }
}

/** Поле объекта, записанного прямо в вызове. */
const fieldOf = (o: Node | null | undefined, key: string): Node | undefined =>
  o?.type === 'ObjectExpression' ? (o.properties as Node[]).find((p) => p.type === 'Property' && keyName(p) === key)?.value : undefined;

const isTime = (v: unknown, from: number, to: number) => Number.isSafeInteger(v) && (v as number) >= from && (v as number) <= to;

/** Что известно о значениях одного вызова `ctx.schedules` или `ctx.job`: ошибки и осталось ли что-то платформе. */
interface CallCheck {
  problems: string[];
  /** Часть значений вычислит код, их проверит платформа. */
  dynamic: boolean;
}

/** Время и аргументы, которые уже известны: `ctx.schedules.create`, `ctx.schedules.update`, `ctx.job.next`, `ctx.job.call`. */
export function checkCall(method: string, args: readonly Node[], consts: Consts, limits: Limits): CallCheck {
  const problems: string[] = [];
  let dynamic = false;
  const check = (raw: Node | undefined, problem: (value: unknown) => string | null) => {
    if (!raw) return undefined;
    const x = known(raw, consts);
    if (!x) {
      dynamic = true;
      return undefined;
    }
    const text = x.value === undefined ? null : problem(x.value);
    if (text) problems.push(text);
    return x.value;
  };
  const size = (value: unknown) => {
    const bytes = jsonBytes(value);
    return bytes > limits.args_bytes ? argsTooLarge('аргументы', bytes, limits) : null;
  };
  if (method === 'next' || method === 'call') {
    if (method === 'call' && args[0] && chain(args[0])?.join('.') === 'http.fetch') {
      const request = bare(args[1]);
      if (request?.type !== 'ObjectExpression') dynamic = true;
      check(fieldOf(request, 'timeout'), (ms) => isTime(ms, 1, Number.MAX_SAFE_INTEGER) ? null : 'timeout: нужно целое число миллисекунд от 1');
      check(fieldOf(request, 'body'), (value) => {
        if (typeof value !== 'string') return null;
        const bytes = Buffer.byteLength(value);
        return bytes > limits.fetch_request_bytes ? `тело http.fetch: ${bytes} байт в UTF-8, а предел ${bytesText(limits.fetch_request_bytes)}` : null;
      });
    } else {
      check(args[1], size);
    }
    const options = bare(args[2]);
    if (options && options.type !== 'ObjectExpression') dynamic = true;
    check(fieldOf(options, 'delay'), (ms) =>
      !isTime(ms, 0, MAX_TIME)
        ? 'delay: нужно целое число миллисекунд от 0'
        : (ms as number) >= limits.job_timeout_ms
          ? `delay ${timeText(ms as number)} не меньше срока всего запуска, ${timeText(limits.job_timeout_ms)}: до работы дело не дойдёт. Долгое ожидание это расписание, ctx.schedules.create вне job`
          : null,
    );
    return { problems, dynamic };
  }
  const input = bare(args[method === 'update' ? 1 : 0]);
  const latest = MAX_TIME - Date.now();
  check(fieldOf(input, 'name'), (name) => (typeof name === 'string' ? ruleNameProblem(name) : null));
  check(fieldOf(input, 'delay'), (ms) => (isTime(ms, 0, latest) ? null : `delay: нужно целое число миллисекунд от 0 до ${latest}`));
  check(fieldOf(input, 'interval'), (ms) => (isTime(ms, 60_000, latest) ? null : `interval: нужно целое число миллисекунд от 60000 до ${latest}`));
  const at = check(fieldOf(input, 'at'), (ms) => (isTime(ms, 0, MAX_TIME) ? null : `at: нужен момент в миллисекундах от начала эпохи, целое число от 0 до ${MAX_TIME}`));
  check(fieldOf(input, 'expiresAt'), (ms) =>
    !isTime(ms, 0, MAX_TIME) ? `expiresAt: нужен момент в миллисекундах от начала эпохи, целое число от 0 до ${MAX_TIME}` : typeof at === 'number' && (ms as number) < at ? 'expiresAt раньше запуска (at)' : null,
  );
  check(fieldOf(input, 'cron'), (spec) => {
    const problem = typeof spec === 'string' ? cronProblem(spec) : 'нужна строка из пяти полей';
    return problem && `cron: ${problem}`;
  });
  check(fieldOf(input, 'args'), size);
  return { problems, dynamic };
}
