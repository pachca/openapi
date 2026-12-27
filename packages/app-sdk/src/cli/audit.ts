// `pachca-app audit`: отчёт о том, кто запускает функции приложения и к чему они ведут. JSON строится по проверке, страница по JSON.
import { check, SDK_VERSION } from '../build/index.js';
import { PROTOCOL } from '../protocol.js';
import { apiUrl, resolveApi } from './api.js';
import { auditPage } from './audit-page.js';
import { buildAudit } from './audit-report.js';
import { appName } from './commands.js';
import { onlineCheck, reasonText } from './contracts.js';
import { reportFile, writeReport } from './files.js';
import { CliError, colors, EXIT, type Io } from './io.js';
import { target } from './state.js';
import { plural } from './text.js';

export interface AuditOptions {
  mode: string;
  app?: string;
  profile?: string;
  json?: string;
  html?: string;
}

/** Отчёт пишется и с ошибками проверки: в нём они есть. Возвращает, прошла ли она. */
export async function audit(io: Io, { mode, app, profile, ...to }: AuditOptions): Promise<boolean> {
  const json = to.json === undefined ? undefined : reportFile(io.cwd, to.json, 'json', 'audit.json');
  const html = to.html === undefined ? undefined : reportFile(io.cwd, to.html, 'html', 'audit.html');
  const c = colors(io);
  const online = onlineCheck(io, () => resolveApi(io, { profile }), { mode, app });
  const warnings: string[] = [];
  const r = await check(io.cwd, { mode, loadContract: online.loadContract, loadLimits: online.loadLimits, details: true, log: (m) => void warnings.push(m) });
  if (!r.app) throw new CliError(`Отчёт не составлен, приложение не собирается:\n\n${r.problems.join('\n')}`, EXIT.check);
  await online.checkBots(r.app.functions, r.app.bots);
  const result = online.result();
  const { id, pending } = target(io.cwd, apiUrl(io), { mode, app });
  const report = buildAudit({
    app: { id: id && !pending ? id : null, name: appName(io.cwd), mode }, at: new Date(), sdk: SDK_VERSION, protocol: PROTOCOL,
    built: r.app, contracts: r.contracts!, flows: r.flows!, hidden: r.hidden!, limits: r.limits!, dynamic: r.dynamic!, problems: r.problems, warnings, online: result,
  });
  const text = `${JSON.stringify(report, null, 2)}\n`;
  if (json) writeReport(json, text);
  if (html) writeReport(html, auditPage(report));
  if (!json && !html) io.out(text);
  for (const file of [json, html]) if (file) io.err(`  ${c.green('✔')} ${'Отчёт'.padEnd(14)}${file}\n`);
  const steps = report.nodes.filter((n) => n.step !== null).length;
  io.err(`  ${c.dim('·')} ${plural(report.entries.length, 'точка входа', 'точки входа', 'точек входа')}, ${plural(report.nodes.length - steps, 'функция', 'функции', 'функций')}${steps ? `, ${plural(steps, 'шаг', 'шага', 'шагов')}` : ''}\n`);
  if (result.status !== 'full') io.err(`  ${c.cyan('!')} Проверка неполная:\n${result.reasons.map((x) => `    ${reasonText(x, r.limits)}\n`).join('')}`);
  const { problems } = report.check;
  if (problems.length) io.err(`  ${c.red('✖')} ${plural(problems.length, 'ошибка', 'ошибки', 'ошибок')} проверки, они есть в отчёте. Подробности: npx pachca-app check\n`);
  return report.check.ok;
}
