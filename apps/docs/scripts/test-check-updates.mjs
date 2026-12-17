// Entries of the updates feed → what scripts/check-updates.mjs says about them: the errors it must
// find, the texts it must leave alone, and the warnings. Run: node scripts/test-check-updates.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAX_METHOD_COLUMN,
  MAX_TASK_GROWTH,
  MAX_WORDS,
  UPDATES_DIR,
  addedEntries,
  baseRef,
  checkEntry,
  checkUpdates,
  entriesBetween,
  formatResults,
  loadOperations,
  pullRequests,
  renamesBetween,
  taskFeedProblems,
} from './check-updates.mjs';

const SCRIPT = fileURLToPath(new URL('./check-updates.mjs', import.meta.url));

const COLUMN = Array.from({ length: MAX_METHOD_COLUMN + 1 }, (_, i) => [
  `GET /things${i}`,
  `Вещь ${i}`,
]);
const operations = new Map([
  ['GET /chats', 'Список чатов'],
  ['POST /chats/{id}/members', 'Добавление участников'],
  ['GET /messages', 'Список сообщений чата'],
  ...COLUMN,
]);

const FILE = `${UPDATES_DIR}/2026-12-18.md`;
const entry = (body, front = "date: '2026-12-18'\ntitle: 'Список чатов'") =>
  `---\n${front}\n---\n\n${body}\n`;
const check = (text, { file = FILE, warnings = true } = {}) => {
  const r = checkEntry({ file, text }, { operations, warnings });
  return { ...r, e: r.errors.map((p) => p.message), w: r.warnings.map((p) => p.message) };
};

let failed = 0;
function test(name, fn) {
  try {
    fn();
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n  ${String(e.message).split('\n').join('\n  ')}`);
  }
}
const some = (list, part) =>
  assert.ok(
    list.some((m) => m.includes(part)),
    `нет «${part}» в:\n${list.join('\n') || '(пусто)'}`
  );
const none = (list) => assert.deepEqual(list, []);

// ── Errors ──────────────────────────────────────────────────────────────────

test('a good entry has no problems', () => {
  const r = check(
    entry(
      'Был добавлен новый метод:\n\n- [Список чатов](GET /chats)\n\nС помощью этого метода вы можете получить чаты.'
    )
  );
  none(r.e);
  none(r.w);
  assert.equal(r.title, 'Список чатов');
  assert.equal(r.date, '2026-12-18');
});

test('an unquoted date is read as gray-matter reads it', () => {
  none(check(entry('Текст.', 'date: 2026-12-18\ntitle: Чаты')).e);
});

test('frontmatter: date of the file name, title, the frontmatter itself', () => {
  some(
    check(entry('Текст.', "date: '2026-12-17'\ntitle: 'Чаты'")).e,
    'не совпадает с именем файла'
  );
  some(check(entry('Текст.', "date: '2026-12-18'")).e, 'нет title');
  some(check(entry('Текст.', "title: 'Чаты'")).e, 'нет date');
  some(check('Текст без frontmatter.\n').e, 'нет frontmatter');
  some(check(entry('Текст.'), { file: `${UPDATES_DIR}/chats.md` }).e, 'ГГГГ-ММ-ДД.md');
});

test('no headings or rules in the body (rule 1)', () => {
  const r = check(entry('## Чаты\n\nТекст.\n\n---\n\nЕщё текст.\nПодзаголовок\n==='));
  assert.equal(r.e.length, 3, r.e.join('\n'));
  // The line in the file: frontmatter 4 lines, a blank one, then the heading on line 6.
  assert.equal(r.errors[0].line, 6);
});

test('method links: method, operation, backticks, name (rule 4)', () => {
  const r = check(
    entry(
      [
        '- [Список чатов](PATCH /chats)',
        '- [Список чатов](get /chats)',
        '- [Список чатов](GET /chatz)',
        '- [`GET /chats`](GET /chats)',
        '- Метод [Добавление пользователей](POST /chats/{id}/members) теперь работает с тредами.',
        '- В [Списке сообщений чата](GET /messages) новый параметр.',
      ].join('\n')
    )
  );
  assert.equal(r.e.length, 6, r.e.join('\n'));
  some(r.e, 'PATCH /chats: в ссылке на метод GET, POST, PUT или DELETE');
  some(r.e, 'get /chats: в ссылке на метод');
  some(r.e, 'GET /chatz: такого метода нет в спеке');
  some(r.e, 'код в тексте ссылки на метод');
  some(r.e, 'пишите [Добавление участников](POST /chats/{id}/members)');
  some(
    r.e,
    '«Списке сообщений чата» — не название метода: пишите [Список сообщений чата](GET /messages)'
  );
  assert.deepEqual(
    r.errors.map((p) => p.line),
    [6, 7, 8, 9, 10, 11]
  );
});

test('the text of a method link broken across lines reads as the page shows it', () => {
  const r = check(
    entry(
      [
        '- В методе [Список сообщений',
        '  чата](GET /messages) новый параметр.',
        '- В методе [Списке сообщений',
        '  чата](GET /messages) новый параметр.',
      ].join('\n')
    )
  );
  assert.deepEqual(r.e, [
    '«Списке сообщений чата» — не название метода: пишите [Список сообщений чата](GET /messages), ' +
      'название без склонения (правило 4)',
  ]);
  assert.equal(r.errors[0].line, 8);
});

test('PATCH is taken once the spec has a PATCH operation', () => {
  const withPatch = new Map([...operations, ['PATCH /chats/{id}', 'Изменение чата']]);
  const r = checkEntry(
    { file: FILE, text: entry('- [Изменение чата](PATCH /chats/{id})') },
    { operations: withPatch }
  );
  none(r.errors);
});

test('a method link inside code: the site replaces it there too', () => {
  const r = check(
    entry(
      [
        'Пример: `[Неверно](GET /chatz)` и ``[`код`](GET /chats)``, а `[get](get /chats)` сайт не трогает.',
        '',
        '```md',
        '- [Список чатов](GET /chats)',
        '## Не заголовок',
        '---',
        '```',
        '',
        'Подробнее — в разделе [Чаты](GET /guides/chats).',
      ].join('\n')
    )
  );
  assert.equal(r.e.length, 3, r.e.join('\n'));
  some(r.e, '[Неверно](GET /chatz): ссылку на метод сайт заменяет и внутри кода');
  some(r.e, '[`код`](GET /chats): ссылку на метод сайт заменяет и внутри кода');
  some(r.e, '[Список чатов](GET /chats): ссылку на метод сайт заменяет и внутри кода');
  assert.deepEqual(
    r.errors.map((p) => p.line),
    [6, 6, 9]
  );
  some(r.w, 'метод перед адресом гайда сайт отбрасывает: пишите [Чаты](/guides/chats)');
});

test('what a public text does not say', () => {
  const r = check(
    entry(
      [
        'В веб-версии появилась кнопка, а в веб-клиенте меню.',
        'Задача BAK-1, WEB-1 и DEVP-1 закрыта, в Linear тоже.',
        'Изменение уже на проде, бэкенда это не касается.',
        'На вебе меню, в веб-интерфейсе кнопка, в веб-приложении Пачки поле, в браузерной версии окно.',
      ].join('\n'),
      "date: '2026-12-18'\ntitle: 'Кнопка в веб-версии'"
    )
  );
  assert.equal(r.e.length, 13, r.e.join('\n'));
  some(r.e, '«веб-версии» в title — клиенты Пачки в записи не сравнивают');
  some(r.e, '«веб-клиенте» — клиенты Пачки');
  some(r.e, '«BAK-1» — номер внутренней задачи');
  some(r.e, '«DEVP-1»');
  some(r.e, '«Linear» — внутренний трекер');
  some(r.e, '«проде» — внутреннее слово');
  some(r.e, '«бэкенда»');
  some(r.e, '«На вебе»');
  some(r.e, '«веб-интерфейсе»');
  some(r.e, '«веб-приложении»');
  some(r.e, '«браузерной версии»');
});

test('the same words in other senses are fine', () => {
  const r = check(
    entry(
      [
        'В вебхуке появилось поле, вебхук приходит быстрее. Продукт и продление подписки. Вебинар о ботах.',
        'Production-сервер и адрес `https://prod.example.com` сервиса. Пачка в браузере.',
        'Проверка `BAK-1` в коде не текст записи.',
      ].join('\n')
    )
  );
  none(r.e);
});

test('the old behaviour and compatibility (rule 9)', () => {
  const r = check(
    entry(
      [
        'Метод отвечает кодом 204. Раньше метод отвечал кодом 201.',
        '',
        '- Ранее токен нужно было пересоздавать.',
        '- По умолчанию, как и раньше, приходят активные чаты.',
        '- Изменение обратно совместимо.',
        '- Параметры работают для обратной совместимости.',
      ].join('\n')
    )
  );
  assert.equal(r.e.length, 5, r.e.join('\n'));
  some(r.e, '«Раньше» — прежнее поведение');
  some(r.e, '«Ранее» — прежнее поведение');
  some(r.e, '«как и раньше»');
  some(r.e, '«обратно совместимо»');
  some(r.e, '«обратной совместимости»');
});

test('«раньше» that is not the old behaviour', () => {
  const r = check(
    entry(
      [
        'Напоминание приходит не раньше 10:00. Раньше срока оно не придёт.',
        'Раньше, чем истечёт токен, бот получит событие. Раньше времени ответа нет.',
        'Ранее созданные токены тоже получат новое право. Ранее выданные ссылки работают.',
        'Если вы использовали этот метод раньше — передайте курсор. Поле приходило и раньше.',
      ].join('\n')
    )
  );
  none(r.e);
});

// ── Warnings ────────────────────────────────────────────────────────────────

test('a long entry and a long paragraph', () => {
  const sentence = 'Новый метод возвращает чаты пространства с участниками и тегами.';
  const paragraph = Array(7).fill(sentence).join(' ');
  const r = check(entry(Array(4).fill(paragraph).join('\n\n')));
  some(r.w, `больше ${MAX_WORDS}: запись — короткая сводка`);
  some(r.w, 'в абзаце 63 слова, больше 60');
  assert.equal(r.words, 4 * 63);
  // Method links do not count: a list of methods is as long as the change.
  const links = check(entry(Array(30).fill('- [Список чатов](GET /chats)').join('\n')));
  assert.equal(links.words, 0);
});

test('names in backticks: two are fine, three are many (rule 5)', () => {
  none(check(entry('Поля `chat_id` и `thread_id`, снова `chat_id`.')).w);
  some(
    check(entry('Поля `chat_id`, `thread_id` и `user_id`.')).w,
    'в обратных кавычках 3 имени (`chat_id`, `thread_id`, `user_id`)'
  );
});

test('packages in the text, not in the title, links or code', () => {
  some(check(entry('В CLI это команда, в SDK метод.')).w, 'CLI в тексте');
  some(check(entry('Обновился плагин для агентов.')).w, 'плагин в тексте');
  const r = check(
    entry(
      'Подробнее — в разделе [CLI: авторизация](/guides/cli/authentication), команда `pachca auth login --sdk`.'
    )
  );
  none(r.w);
  none(
    check(entry('Новый CLI входит через браузер.', "date: '2026-12-18'\ntitle: 'Вход в CLI'")).w
  );
});

test(`a column of more than ${MAX_METHOD_COLUMN} methods (rule 3)`, () => {
  const items = COLUMN.map(([key, name]) => `- [${name}](${key})`);
  some(
    check(entry(`Были обновлены следующие методы:\n\n${items.join('\n')}`)).w,
    `столбик из ${MAX_METHOD_COLUMN + 1} методов`
  );
  none(check(entry(`Были обновлены следующие методы:\n\n${items.slice(1).join('\n')}`)).w);
  none(
    check(entry(`Были обновлены следующие методы: ${items.map((i) => i.slice(2)).join(', ')}.`)).w
  );
});

test('a method page by its address', () => {
  some(
    check(entry('Метод [Список чатов](/api/chats/list) отдаёт архивные.')).w,
    'пишите [Список чатов](GET /chats)'
  );
  some(
    check(entry('Метод [чатов](https://dev.pachca.com/api/chats/list#otvet) отдаёт архивные.')).w,
    'пишите [Название](METHOD /path)'
  );
  none(check(entry('Подробнее — [Авторизация](/api/authorization#skoupy).')).w);
});

test('no warnings unless asked, errors all the same', () => {
  const r = check(entry('В CLI `a`, `b`, `c`. Раньше было иначе.'), { warnings: false });
  none(r.w);
  some(r.e, '«Раньше»');
});

// ── The checkout: spec, folder, git ─────────────────────────────────────────

const HAS_GIT = spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0;
class NoGit extends Error {}
const tmp = mkdtempSync(join(tmpdir(), 'check-updates-'));
const git = (...args) =>
  execFileSync(
    'git',
    [
      '-c',
      'user.name=test',
      '-c',
      'user.email=test@localhost',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    { cwd: tmp, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  ).trim();
try {
  mkdirSync(join(tmp, 'packages/spec'), { recursive: true });
  mkdirSync(join(tmp, UPDATES_DIR), { recursive: true });
  writeFileSync(
    join(tmp, 'packages/spec/openapi.yaml'),
    [
      'paths:',
      '  /chats:',
      '    get:',
      '      operationId: ChatOperations_listChats',
      '      description: |-',
      '        Список чатов',
      '',
      '        Метод для получения списка чатов.',
      '    post:',
      '      summary: Новый чат',
      '      description: Создание чата',
      '  /chats/{id}:',
      '    delete:',
      '      operationId: ChatOperations_deleteChat',
      '    parameters: []',
    ].join('\n')
  );

  test('the method name is the title of its page', () => {
    assert.deepEqual(
      [...loadOperations(join(tmp, 'packages/spec/openapi.yaml'))],
      [
        ['GET /chats', 'Список чатов'],
        ['POST /chats', 'Новый чат'],
        ['DELETE /chats/{id}', 'delete Chat'],
      ]
    );
  });

  const write = (name, text) => writeFileSync(join(tmp, UPDATES_DIR, name), text);
  const remove = (name) => rmSync(join(tmp, UPDATES_DIR, name));
  // The script itself, on this checkout: its exit code is the gate of `turbo check`.
  const run = (...args) =>
    spawnSync(process.execPath, [SCRIPT, '--root', tmp, ...args], {
      encoding: 'utf8',
      env: { ...process.env, UPDATES_BASE: '', GITHUB_BASE_REF: '' },
    });
  write(
    '2026-12-01.md',
    entry('- [Список чатов](GET /chats)', "date: '2026-12-01'\ntitle: 'Чаты'")
  );

  test('the script exits with 0 when there are no errors', () => {
    const r = run('--all');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /✓ записи обновлений: 1, ошибок нет/);
  });

  write('2026-12-02.md', entry('- [Чаты](GET /chats)', "date: '2026-12-02'\ntitle: 'Чаты'"));
  write('2026-12-03.mdx', entry('Текст.', "date: '2026-12-03'\ntitle: 'Чаты'"));

  test('every entry of the folder, and a file the site skips', () => {
    const lines = formatResults(checkUpdates({ root: tmp }));
    assert.deepEqual(lines, [
      `✗ ${UPDATES_DIR}/2026-12-03.mdx:1: сайт читает только файлы .md: назовите запись ГГГГ-ММ-ДД.md`,
      `✗ ${UPDATES_DIR}/2026-12-02.md:6: «Чаты» — не название метода: пишите [Список чатов](GET /chats), название без склонения (правило 4)`,
    ]);
  });

  test('the script exits with 1 on errors', () => {
    const r = run('--all');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /2026-12-02\.md:6: «Чаты» — не название метода/);
    assert.match(r.stderr, /✗ записи обновлений: 3, ошибок 2\./);
  });

  write(
    '2026-12-04.md',
    entry('Новый CLI входит через браузер.', "date: '2026-12-04'\ntitle: 'Вход'")
  );
  test('warnings only on the entries asked for', () => {
    const warned = (warnOn) =>
      checkUpdates({ root: tmp, warnOn })
        .filter((r) => r.warnings.length)
        .map((r) => r.file);
    assert.deepEqual(warned(undefined), [`${UPDATES_DIR}/2026-12-04.md`]);
    assert.deepEqual(warned(new Set([`${UPDATES_DIR}/2026-12-01.md`])), []);
    assert.deepEqual(warned(new Set([`${UPDATES_DIR}/2026-12-04.md`])), [
      `${UPDATES_DIR}/2026-12-04.md`,
    ]);
  });
  remove('2026-12-03.mdx');
  remove('2026-12-04.md');

  // The image of the site has no git: what the history decides is tested where git is
  if (!HAS_GIT) throw new NoGit();
  git('init', '--quiet', '--initial-branch=main');
  git('add', '-A');
  git('commit', '--quiet', '-m', 'Первая запись (#1)');
  const base = git('rev-parse', 'HEAD');
  // The base branch moves on after the task branched off: a release there renames an entry.
  git('branch', 'develop');
  git('checkout', '--quiet', 'develop');
  git('mv', `${UPDATES_DIR}/2026-12-01.md`, `${UPDATES_DIR}/2026-12-08.md`);
  git('commit', '--quiet', '-m', 'Релиз (#2)');
  git('checkout', '--quiet', 'main');
  write(
    '2026-12-01.md',
    entry('- [Список чатов](GET /chats).', "date: '2026-12-01'\ntitle: 'Чаты'")
  );
  renameSync(join(tmp, UPDATES_DIR, '2026-12-02.md'), join(tmp, UPDATES_DIR, '2026-12-05.md'));
  write('2026-12-06.md', entry('Текст.', "date: '2026-12-06'\ntitle: 'Новое'"));

  test('added entries: the working tree against the merge-base', () => {
    // Not 2026-12-01.md: the task changed it, and the base branch has it no more.
    assert.deepEqual([...addedEntries(tmp, 'develop').files].sort(), [
      `${UPDATES_DIR}/2026-12-05.md`,
      `${UPDATES_DIR}/2026-12-06.md`,
    ]);
    assert.match(addedEntries(tmp, 'origin/nowhere').reason, /origin\/nowhere/);
  });

  git('add', '-A');
  git('commit', '--quiet', '-m', 'Записи');
  test('entries between commits: a rename is a removal and an addition', () => {
    assert.deepEqual(entriesBetween(tmp, base, 'HEAD'), [
      { change: 'changed', file: `${UPDATES_DIR}/2026-12-01.md` },
      { change: 'removed', file: `${UPDATES_DIR}/2026-12-02.md` },
      { change: 'added', file: `${UPDATES_DIR}/2026-12-05.md` },
      { change: 'added', file: `${UPDATES_DIR}/2026-12-06.md` },
    ]);
    assert.deepEqual(renamesBetween(tmp, base, 'HEAD'), [
      { from: `${UPDATES_DIR}/2026-12-02.md`, to: `${UPDATES_DIR}/2026-12-05.md` },
    ]);
  });

  test('a task between commits: the rename and the new entry, not the fix', () => {
    const problems = taskFeedProblems({
      entries: entriesBetween(tmp, base, 'HEAD'),
      renames: renamesBetween(tmp, base, 'HEAD'),
      textAt: (side, file) => git('show', `${side === 'base' ? base : 'HEAD'}:${file}`),
    });
    assert.deepEqual(
      problems.map((p) => p.file),
      [`${UPDATES_DIR}/2026-12-05.md`, `${UPDATES_DIR}/2026-12-06.md`]
    );
  });
} catch (e) {
  if (!(e instanceof NoGit)) throw e;
  console.log('! check-updates: git нет, проверки по истории пропущены');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

test('what a task may do to an entry already there, and what not', () => {
  const at = (date) => `${UPDATES_DIR}/2026-12-${date}.md`;
  const body = 'Метод отдаёт чаты пространства.\n\n- Пункт о поле.';
  const longer = Array(MAX_TASK_GROWTH + 1)
    .fill('слово')
    .join(' ');
  const texts = {
    base: {
      [at(10)]: entry('Метод отдаёт чаты простанства.\n\n- Пункт о поле.'),
      [at(11)]: entry(body),
      [at(12)]: entry(body),
      [at(13)]: entry(body),
      [at(15)]: entry(body),
    },
    head: {
      [at(10)]: entry(body),
      [at(11)]: entry(`${body}\n- Новость задачи.`),
      [at(12)]: entry(`${body} ${longer}`),
      [at(14)]: entry(body),
      [at(16)]: entry(body),
    },
  };
  const problems = taskFeedProblems({
    entries: [
      { change: 'changed', file: at(10) },
      { change: 'changed', file: at(11) },
      { change: 'changed', file: at(12) },
      { change: 'removed', file: at(13) },
      { change: 'added', file: at(14) },
      { change: 'removed', file: at(15) },
      { change: 'added', file: at(16) },
      { change: 'changed', file: `${UPDATES_DIR}/notes.txt` },
    ],
    renames: [{ from: at(15), to: at(16) }],
    textAt: (side, file) => texts[side][file],
  });
  const of = (date) => problems.filter((p) => p.file === at(date)).map((p) => p.message);
  assert.deepEqual(
    problems.map((p) => p.file),
    [at(11), at(12), at(13), at(14), at(16)]
  );
  some(of(11), 'абзацев и пунктов 2 → 3');
  some(of(12), `слов 7 → ${7 + MAX_TASK_GROWTH + 1}`);
  some(of(13), `\`git checkout origin/develop -- ${at(13)}\``);
  some(of(14), `удалите файл (если он уже в коммите — \`git rm ${at(14)}\`)`);
  some(of(16), `\`mv ${at(16)} ${at(15)}\``);
});

test('problems by line in a file, errors first', () => {
  assert.deepEqual(
    formatResults([
      {
        file: 'a.md',
        errors: [
          { line: 9, message: 'e9' },
          { line: 2, message: 'e2' },
        ],
        warnings: [
          { line: 5, message: 'w5' },
          { line: 1, message: 'w1' },
        ],
      },
    ]),
    ['✗ a.md:2: e2', '✗ a.md:9: e9', '! a.md:1: w1', '! a.md:5: w5']
  );
});

test('pull requests of the commit subjects', () => {
  assert.deepEqual(
    pullRequests([
      'Приложения: поиск только в шапке (#402)\n\nПоиск стоит в шапке (#12).',
      'Merge pull request #390 from someone/feature/rooms\n\nСсылки на видеовстречи\n',
      'Merge pull request #389 from someone/feature/bare',
      'Релиз 2026-12-18',
      '',
    ]),
    [
      { number: 402, title: 'Приложения: поиск только в шапке' },
      { number: 390, title: 'Ссылки на видеовстречи' },
      { number: 389, title: 'Merge pull request #389 from someone/feature/bare' },
      { number: null, title: 'Релиз 2026-12-18' },
    ]
  );
});

test('the base of the warnings', () => {
  assert.equal(
    baseRef(['node', 'x', '--base', 'origin/main'], { UPDATES_BASE: 'a' }),
    'origin/main'
  );
  assert.equal(baseRef(['node', 'x'], { UPDATES_BASE: 'a', GITHUB_BASE_REF: 'main' }), 'a');
  assert.equal(baseRef(['node', 'x'], { GITHUB_BASE_REF: 'main' }), 'origin/main');
  assert.equal(baseRef(['node', 'x'], {}), 'origin/develop');
});

if (failed > 0) {
  console.error(`\n✗ check-updates: ${failed} test(s) failed`);
  process.exit(1);
}
console.log('✓ check-updates: every case as expected');
