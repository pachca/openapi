// Отчёт `ship --html`: список, который ждёт согласия, одной страницей для человека.
import type { AppEntry, AppEntryDiff, AppEntryRights, AppPermissionItem } from '../generated/pachca.js';
import { facts, mark, page, when } from './page.js';
import { affectedText, KIND_TEXT, queueText, rightsRows, type ConsumerImpact, type EntryMatch, type QueueImpact } from './report.js';
import { esc } from './text.js';

export interface ConsentPage {
  name: string;
  app: string;
  mode: string;
  /** Версий ещё нет: сравнивать не с чем, пометки «новая» у точек входа лишние. */
  first: boolean;
  at: Date;
  items: AppPermissionItem[];
  entries?: AppEntry[];
  diff?: AppEntryDiff[];
  migrations: string[];
  /** Ожидающие запуски, которым версия не подходит, и функции других приложений, которые она затронет. */
  queue: QueueImpact[];
  affected: ConsumerImpact[];
  /** `docs` функций из объявлений: в ответе Пачки описаний нет. */
  docs: Record<string, string | undefined>;
  command: string;
}

const list = (rows: string[]) => (rows.length ? `<ul>\n${rows.join('\n')}\n</ul>` : '<p class="hint">Без изменений.</p>');

const item = (i: AppPermissionItem) => {
  const badge = i.removed ? ` ${mark('gone', 'убрано')}` : i.new ? ` ${mark('new', 'новое')}` : '';
  const scope = i.scope && i.kind !== 'net' ? ` <code>${esc(i.scope)}</code>` : '';
  return `<li>${esc(i.text)}${scope}${badge}${i.kind === 'warn' ? ` ${mark('warn', 'обратите внимание')}` : ''}</li>`;
};

const rights = (r: AppEntryRights | undefined, { title, match }: { title?: string; match?: EntryMatch } = {}) => {
  const rows = facts(rightsRows(r, match).map(([label, value]) => [label, esc(value)]));
  return rows && `${title ? `<p class="part">${title}</p>` : ''}${rows}`;
};

export function consentPage(p: ConsentPage): string {
  const kinds = new Map(p.entries?.map((e) => [e.fn, e.kind]));
  const card = (fn: string, body: string, badge = '') => {
    const kind = kinds.get(fn);
    const docs = p.docs[fn];
    return `<li><h3><code>${esc(fn)}</code>${kind ? ` <span class="kind">${esc(KIND_TEXT[kind] ?? kind)}</span>` : ''}${badge && ` ${badge}`}</h3>${docs ? `<p>${esc(docs)}</p>` : ''}${body}</li>`;
  };
  const change = (d: AppEntryDiff) => {
    if (d.status === 'removed') return card(d.fn, '', mark('gone', 'убрана'));
    if (d.status === 'added') return card(d.fn, rights(d.added, { match: d.match }), p.first ? '' : mark('new', 'новая'));
    return card(d.fn, rights(undefined, { title: 'Теперь', match: d.match }) + rights(d.added, { title: 'Добавлено' }) + rights(d.removed, { title: 'Убрано' }), mark('new', 'изменена'));
  };
  const same = !p.first && !p.items.some((i) => i.new || i.removed);
  const all = p.first || !p.entries?.length ? '' : `
<details><summary>Все точки входа: ${p.entries.length}</summary>
${list(p.entries.map((e) => card(e.fn, rights(e.rights, { match: e.match }))))}
</details>`;
  const entries = p.diff && p.entries ? `
<section>
<h2>Точки входа</h2>
<p class="hint">Открытые функции, задания, вебхуки и обработчики событий: кто их запускает и к чему они обращаются вместе с функциями, которые вызывают.</p>
${list(p.diff.map(change))}${all}
</section>` : '';
  const impact = (title: string, hint: string, rows: string[]) => (rows.length ? `
<section>
<h2>${title}</h2>
<p class="hint">${hint}</p>
${list(rows.map((text) => `<li>${esc(text)}</li>`))}
</section>` : '');
  const queue = impact('Очередь', 'Эти запуски ещё не закончены или ждут своего срока, а новая версия к ним не подходит. Если до их начала прежние функции и аргументы не вернуть, они закончатся с ошибкой, а их расписания отменятся.', p.queue.map(queueText));
  const affected = impact('Потребители', 'Эти функции других приложений вызывают это приложение, и версия на них повлияет.', p.affected.map(affectedText));
  return page(`Согласие на права · ${p.name}`, `<header>
<p class="hint">Согласие на права приложения</p>
<h1>${esc(p.name)}</h1>
<p>Версия ещё не загружена. Она загрузится, когда человек согласится со списком ниже.</p>
${facts([['приложение', `<code>${esc(p.app)}</code>`], ['режим', p.mode === 'production' ? 'рабочее приложение' : `копия ${esc(p.mode)}`], ['составлен', when(p.at)]])}
</header>
<section>
<h2>Что приложение сможет</h2>
${same ? '<p class="hint">Права прежние, изменилось другое.</p>\n' : ''}${list(p.items.map(item))}
</section>${entries}
<section>
<h2>База</h2>
${list(p.migrations.map((m) => `<li>${esc(m)}</li>`))}
</section>${queue}${affected}
<section>
<h2>Как согласиться</h2>
<p>Ответьте согласием тому, кто прислал отчёт, или выполните команду в папке приложения:</p>
<pre>${esc(p.command)}</pre>
<p class="hint">Согласие действует только для приложения <code>${esc(p.app)}</code> и только на права из этого списка. У рабочего приложения и каждой его копии оно своё. Изменения базы и код команда второй раз не сверяет, поэтому до загрузки папку не меняют.</p>
</section>`);
}
