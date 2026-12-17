/**
 * Expand MDX components to their markdown representation
 * Used when generating raw .md files from .mdx sources
 */

import {
  getSchemaByName,
  getEndpointByOperation,
  getBaseUrl,
  parseOpenAPI,
} from './openapi/parser';
import { generateCurl } from './code-generators/curl';
import { narrowRequestBody, selectRequestExample } from './code-generators/utils';
import { groupEndpointsByTag, generateUrlFromOperation, generateTitle } from './openapi/mapper';
import { schemaToMarkdown } from './markdown-generator';
import { getSdkExampleForLang, getSdkExamples } from './sdk-examples';
import { API_CLIENTS } from './api-clients';
import type { Schema } from './openapi/types';
import { HTTP_CODES } from './schemas/guide-schemas';
import { getOrderedPages } from './ordered-pages';
import { generateNavigation, compareEndpointsForNav } from './navigation';
import { sortTagsByOrder } from './guides-config';
import { SCOPE_ROLES, SCOPE_ROLE_LABELS } from './scope-roles';
import { splitAsks } from './prompts';
import { agentPromptToMarkdown, getAgentPrompt } from './agent-prompts';

// ============================================
// Helper functions
// ============================================

/**
 * Format a schema to markdown with title
 * Uses schemaToMarkdown from markdown-generator for consistency
 */
/**
 * Markdown equivalents for components handed to a prop as JSX, e.g.
 * `lead={<ApiIntroNotes />}`. Such a component is not a tag in the document, so
 * no tag-based handler ever sees it.
 *
 * The prose is duplicated from the component on purpose: the React version
 * renders <Link>, this one needs markdown links. Keep both in step —
 * components/mdx/api-intro-notes.tsx.
 */
const JSX_PROP_MARKDOWN: Record<string, string> = {
  ApiIntroNotes:
    'Если только начинаете, загляните в [руководства](/) с пошаговыми примерами. ' +
    'Можно обойтись и без написания кода: соберите интеграции из визуальных блоков ' +
    'в no-code инструменте [n8n](/guides/n8n/overview). AI-агенту в Claude Code, Cursor и других ' +
    'программах весь API доступен через [MCP-сервер](/guides/mcp/overview).',
};

function formatSchemaWithTitle(schema: Schema, title?: string): string {
  let md = '';

  const schemaTitle = title || schema.title;
  if (schemaTitle) {
    md += `### ${schemaTitle}\n\n`;
  }

  md += schemaToMarkdown(schema, 0, schema.required || [], true);
  return md;
}

function httpCodesToMarkdown(): string {
  let md = '### Коды ответов HTTP\n\n';
  md += '| Код | Сообщение | Описание |\n';
  md += '|-----|-----------|----------|\n';

  for (const item of HTTP_CODES) {
    md += `| ${item.code} | ${item.message} | ${item.description} |\n`;
  }
  md += '\n';

  return md;
}

function guideCardsToMarkdown(): string {
  const guides = getOrderedPages().filter(
    (g) => g.path !== '/' && !g.path.startsWith('/updates') && !g.path.startsWith('/api/')
  );

  let md = '';
  for (const guide of guides) {
    const title = guide.sectionTitle ? `${guide.sectionTitle}, ${guide.title}` : guide.title;
    md += `- [${title}](${guide.path})`;
    if (guide.description) {
      md += ` — ${guide.description}`;
    }
    md += '\n';
  }
  md += '\n';

  return md;
}

async function apiCardsToMarkdown(): Promise<string> {
  const API_SECTION_META: Record<string, { icon: string; description: string }> = {
    'Общие методы': { icon: 'Zap', description: 'Экспорт и загрузка файлов' },
    'Профиль и статус': { icon: 'User', description: 'Информация о текущем пользователе' },
    Сотрудники: { icon: 'Users', description: 'Управление участниками пространства' },
    Теги: { icon: 'Tag', description: 'Группировка сотрудников по тегам' },
    Чаты: { icon: 'MessagesSquare', description: 'Создание и управление чатами' },
    'Участники чатов': { icon: 'UserPlus', description: 'Добавление и удаление участников' },
    Треды: { icon: 'MessageSquareMore', description: 'Обсуждения внутри сообщений' },
    Сообщения: { icon: 'MessageSquare', description: 'Отправка, редактирование, удаление' },
    'Прочтение сообщения': { icon: 'CheckCheck', description: 'Информация о прочтении' },
    'Реакции на сообщения': { icon: 'SmilePlus', description: 'Реакции на сообщения' },
    Ссылки: { icon: 'LinkIcon', description: 'Разворачивание ссылок (unfurl)' },
    Черновики: { icon: 'FilePen', description: 'Неотправленные и отложенные сообщения' },
    Напоминания: { icon: 'Bell', description: 'Создание и управление напоминаниями' },
    Формы: { icon: 'SquareMousePointer', description: 'Модальные окна с полями ввода' },
    'Боты и Webhook': { icon: 'Bot', description: 'Информация о ботах и вебхуках' },
    Безопасность: { icon: 'Shield', description: 'Аудит и настройки безопасности' },
  };

  const sections = await generateNavigation();
  const methodsSection = sections.find((s) => s.title === 'Методы API');
  const apiGroups = methodsSection?.items ?? [];

  let md = '';
  for (const group of apiGroups) {
    const meta = API_SECTION_META[group.title];
    const firstHref = group.children?.[0]?.href || group.href;
    if (!firstHref) continue;

    md += `- [${group.title}](${firstHref})`;
    if (meta?.description) {
      md += ` — ${meta.description}`;
    }
    md += '\n';
  }
  md += '\n';

  return md;
}

function treeToMarkdown(jsx: string): string {
  const lines: string[] = [];

  // Parse JSX tree into flat list of entries with depth
  const entries: { depth: number; name: string; isFolder: boolean }[] = [];
  let depth = 0;

  // Process sequentially through the string
  const tokens: { index: number; type: 'open' | 'file' | 'close'; name: string }[] = [];

  // Collect TreeFolder opens
  for (const m of jsx.matchAll(/<TreeFolder\s+name="([^"]*)"[^>]*>/g)) {
    tokens.push({ index: m.index!, type: 'open', name: m[1] });
  }
  // Collect TreeFile
  for (const m of jsx.matchAll(/<TreeFile\s+name="([^"]*)"[^/]*\/>/g)) {
    tokens.push({ index: m.index!, type: 'file', name: m[1] });
  }
  // Collect TreeFolder closes
  for (const m of jsx.matchAll(/<\/TreeFolder>/g)) {
    tokens.push({ index: m.index!, type: 'close', name: '' });
  }

  // Sort by position in string
  tokens.sort((a, b) => a.index - b.index);

  for (const token of tokens) {
    if (token.type === 'open') {
      entries.push({ depth, name: token.name, isFolder: true });
      depth++;
    } else if (token.type === 'file') {
      entries.push({ depth, name: token.name, isFolder: false });
    } else if (token.type === 'close') {
      depth--;
    }
  }

  // Build tree with ├──/└──/│ connectors
  // Group entries by parent to determine last-child status
  const isLastAtDepth = (index: number, targetDepth: number): boolean => {
    for (let j = index + 1; j < entries.length; j++) {
      if (entries[j].depth === targetDepth) return false;
      if (entries[j].depth < targetDepth) break;
    }
    return true;
  };

  // Track which depths have continuing siblings (for │ vs space)
  const continuingDepths = new Set<number>();

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const name = entry.isFolder ? `${entry.name}/` : entry.name;

    if (entry.depth === 0) {
      const connector = isLastAtDepth(i, 0) ? '└── ' : '├── ';
      if (isLastAtDepth(i, 0)) {
        continuingDepths.delete(0);
      } else {
        continuingDepths.add(0);
      }
      lines.push(`${connector}${name}`);
    } else {
      let prefix = '';
      for (let d = 0; d < entry.depth; d++) {
        prefix += continuingDepths.has(d) ? '│   ' : '    ';
      }
      const isLast = isLastAtDepth(i, entry.depth);
      const connector = isLast ? '└── ' : '├── ';
      if (isLast) {
        continuingDepths.delete(entry.depth);
      } else {
        continuingDepths.add(entry.depth);
      }
      lines.push(`${prefix}${connector}${name}`);
    }
  }

  return '```\n' + lines.join('\n') + '\n```\n';
}

// ============================================
// Main expander function (async)
// ============================================

/**
 * Strip the common leading indentation shared by all non-blank lines.
 * MDX authors indent JSX children for readability (e.g. content under a
 * <Step>); that cosmetic indentation must not survive into the generated
 * Markdown, or a block whose opening fence inherits the indent while its
 * closing fence does not produces an unbalanced (unclosed) code fence.
 * No-op when the minimal indent is already 0, so flush-left content is
 * never altered.
 */
/**
 * Атрибут `howItWorks` у <Limit> — это размеченный html: теги подсветки и
 * `<code>` вокруг имён полей. В markdown-версию страницы он должен приехать
 * обычным текстом, а код — обратными кавычками.
 */
function htmlToPlainText(html: string): string {
  return html
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/g, '`$1`')
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#47;/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

function dedent(text: string): string {
  const lines = text.split('\n');
  let min = Infinity;
  for (const line of lines) {
    if (line.trim() === '') continue;
    const indent = line.match(/^[ \t]*/)?.[0].length ?? 0;
    if (indent < min) min = indent;
  }
  if (!isFinite(min) || min === 0) return text;
  return lines.map((l) => l.slice(min)).join('\n');
}

/**
 * Expand MDX components in content to their markdown representation
 * This is used when generating raw .md files from .mdx sources
 */
export async function expandMdxComponents(content: string): Promise<string> {
  const { text, restore } = maskFences(content);
  return restore(await expandTags(text));
}

/**
 * Code blocks are not MDX: `<Tabs>` or `<Card title=…>` in an example of React code
 * must reach the `.md` page as it is written. A block is replaced by a one-line mark
 * that keeps its indent, so the handlers still dedent it with the text around, and
 * comes back with the indent the mark has in the end.
 */
function maskFences(content: string): { text: string; restore: (text: string) => string } {
  const blocks: string[] = [];
  const lines = content.split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const open = /^([ \t]*)(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    const close = open && !open[3].includes('`') ? new RegExp(`^[ \\t]*${open[2]}[ \\t]*$`) : null;
    const end = close ? lines.findIndex((line, n) => n > i && close.test(line)) : -1;
    if (!open || end < 0) {
      out.push(lines[i]);
      continue;
    }
    out.push(`${open[1]}@@code-block-${blocks.length}@@`);
    blocks.push(dedent(lines.slice(i, end + 1).join('\n')));
    i = end;
  }
  return {
    text: out.join('\n'),
    restore: (text) =>
      text.replace(/^(.*?)@@code-block-(\d+)@@/gm, (_, before: string, n: string) =>
        blocks[Number(n)]
          .split('\n')
          .map((line, i) => (i === 0 ? before + line : line && before.replace(/\S/g, ' ') + line))
          .join('\n')
      ),
  };
}

/**
 * Tabs that hold nothing but one screenshot each, with an alt that only names the
 * tab («Пример компонента Page» under «Page»), tell an agent nothing the text around
 * them does not, and on the components page they were a hundred lines of it. The `.md`
 * leaves them out. Alts that describe the picture keep the tabs, as on the overview.
 */
function isBareScreenshotTabs(inner: string): boolean {
  const tabs = [...inner.matchAll(/<Tab\s+label="([^"]+)">([\s\S]*?)<\/Tab>/g)];
  if (tabs.length < 2 || inner.replace(/<Tab\s+label="[^"]+">[\s\S]*?<\/Tab>/g, '').trim()) {
    return false;
  }
  const alts = new Set<string>();
  for (const [, label, body] of tabs) {
    const card = /^\s*<ImageCard\s([\s\S]*?)\/>\s*$/.exec(body);
    if (!card || /\b(?:caption|hint)="/.test(card[1])) return false;
    alts.add((card[1].match(/alt="([^"]*)"/)?.[1] ?? '').replace(label, '').trim());
  }
  return alts.size === 1;
}

/**
 * A table aligned by spaces in the source is padded to its longest cell, and on some
 * pages that was a third of the `.md`. GFM needs no alignment: one space at each side
 * of a cell and three dashes in the delimiter row. Code blocks are masked by now, so
 * a table inside one stays as written, and the indent of a table in a list stays too.
 */
function compactTables(text: string): string {
  const lines = text.split('\n');
  const row = /^\s*\|.*\|\s*$/;
  const delimiter = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
  const compact = (line: string, cells: (body: string) => string) => {
    const indent = line.match(/^\s*/)![0];
    return indent + cells(line.slice(indent.length));
  };
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!row.test(lines[i]) || !delimiter.test(lines[i + 1])) continue;
    lines[i + 1] = compact(lines[i + 1], (body) =>
      body.replace(/\|\s*(:?)-+(:?)\s*(?=\|)/g, '| $1---$2 ')
    );
    let end = i;
    for (; end < lines.length && row.test(lines[end]); end++) {
      if (end === i + 1) continue;
      lines[end] = compact(lines[end], (body) =>
        body.replace(/ {2,}\|/g, ' |').replace(/\| {2,}/g, '| ')
      );
    }
    i = end - 1;
  }
  return lines.join('\n');
}

async function expandTags(content: string): Promise<string> {
  let result = content;

  // <Tabs><Tab label="...">...</Tab>...</Tabs> -> every tab under its label
  result = result.replace(/<Tabs>([\s\S]*?)<\/Tabs>(\n*)/g, (_, inner: string, after: string) =>
    isBareScreenshotTabs(inner)
      ? ''
      : inner.replace(
          /\s*<Tab\s+label="([^"]+)">([\s\S]*?)<\/Tab>\s*/g,
          (_tab, label: string, content: string) => `**${label}**\n\n${dedent(content).trim()}\n\n`
        ) + after
  );

  // <Steps><Step title="...">...</Step>...</Steps> -> numbered steps
  result = result.replace(/<Steps>([\s\S]*?)<\/Steps>/g, (_, inner) => {
    let stepNum = 0;
    return inner.replace(
      /<Step\s+title="([^"]*)">([\s\S]*?)<\/Step>/g,
      (_: string, title: string, content: string) => {
        stepNum++;
        return `### Шаг ${stepNum}. ${title}\n\n${dedent(content).trim()}\n\n`;
      }
    );
  });

  // <Prompts><Prompt ask="«…»">…</Prompt></Prompts> -> the table «Просьба / Что сделает агент»,
  // each phrase of `ask` in italics as the page showed them before the component.
  result = result.replace(/<Prompts>([\s\S]*?)<\/Prompts>/g, (_, inner) => {
    let md = '| Просьба | Что сделает агент |\n|---|---|\n';
    const rows = [...inner.matchAll(/<Prompt\s+ask="([^"]*)">([\s\S]*?)<\/Prompt>/g)];
    // A <Prompt> written another way would vanish from the .md without an error.
    if (rows.length !== (inner.match(/<Prompt\b/g) ?? []).length) {
      throw new Error('<Prompts>: every <Prompt> must be written as <Prompt ask="…">…</Prompt>');
    }
    for (const m of rows) {
      const asks = splitAsks(m[1])
        .map((phrase) => `*«${phrase}»*`)
        .join(', ');
      const does = dedent(m[2])
        .trim()
        .replace(/\s*\n\s*/g, ' ');
      md += `| ${asks} | ${does} |\n`;
    }
    // The source keeps its own blank line after </Prompts>.
    return md.trimEnd();
  });

  // <AgentPrompt id="…" /> -> заголовок блока и промпт блоком кода из content/prompts/<id>.md
  if (result.includes('<AgentPrompt')) {
    const tags = result.match(/<AgentPrompt\b/g) ?? [];
    const written = [...result.matchAll(/<AgentPrompt\s+id="([^"]+)"\s*\/>/g)];
    // Тег, записанный иначе, остался бы в .md сырым.
    if (written.length !== tags.length) {
      throw new Error('<AgentPrompt>: пишется только как <AgentPrompt id="…" />');
    }
    result = result.replace(/<AgentPrompt\s+id="([^"]+)"\s*\/>/g, (_, id: string) =>
      agentPromptToMarkdown(getAgentPrompt(id))
    );
  }

  // <HttpCodes />
  result = result.replace(/<HttpCodes\s*\/>/g, httpCodesToMarkdown());

  // <ErrorSchema /> - load from OpenAPI
  if (result.includes('<ErrorSchema')) {
    let errorSchemaMarkdown = '';

    const apiError = await getSchemaByName('ApiError');
    if (apiError) {
      errorSchemaMarkdown += formatSchemaWithTitle(
        apiError,
        'ApiError (400, 402, 403, 404, 409, 410, 422, 429, 503, 504)'
      );
      errorSchemaMarkdown += '\n';
    }

    const oauthError = await getSchemaByName('OAuthError');
    if (oauthError) {
      errorSchemaMarkdown += formatSchemaWithTitle(oauthError, 'OAuthError (401, 403)');
    }

    result = result.replace(/<ErrorSchema\s*\/>/g, errorSchemaMarkdown);
  }

  // <Warning>...</Warning> -> > **Внимание:** ...
  result = result.replace(/<Warning>([\s\S]*?)<\/Warning>/g, (_, inner) => {
    const text = inner.trim().replace(/<br\s*\/?>/g, '\n> ');
    return `> **Внимание:** ${text}\n`;
  });

  // <Danger>...</Danger> -> > **Важно:** ...
  result = result.replace(/<Danger>([\s\S]*?)<\/Danger>/g, (_, inner) => {
    const text = inner.trim().replace(/<br\s*\/?>/g, '\n> ');
    return `> **Важно:** ${text}\n`;
  });

  // <Info>...</Info> -> > ...
  result = result.replace(/<Info>([\s\S]*?)<\/Info>/g, (_, inner) => {
    const text = inner.trim().replace(/<br\s*\/?>/g, '\n> ');
    return `> ${text}\n`;
  });

  // <Callout type="warning">...</Callout>
  result = result.replace(/<Callout\s+type="warning">([\s\S]*?)<\/Callout>/g, (_, inner) => {
    const text = inner.trim().replace(/<br\s*\/?>/g, '\n> ');
    return `> **Внимание:** ${text}\n`;
  });

  // <Callout type="info">...</Callout> or <Callout>...</Callout>
  result = result.replace(/<Callout(?:\s+type="info")?>([\s\S]*?)<\/Callout>/g, (_, inner) => {
    const text = inner.trim().replace(/<br\s*\/?>/g, '\n> ');
    return `> ${text}\n`;
  });

  // <HomeHero>...<HomeHeroContent>...<HomeHeroCode>...</HomeHero> -> markdown
  result = result.replace(/<HomeHero>\s*([\s\S]*?)\s*<\/HomeHero>/g, (_, inner) => {
    let md = '';

    // Extract HomeHeroContent props
    const contentMatch = inner.match(/<HomeHeroContent\s+([\s\S]*?)>([\s\S]*?)<\/HomeHeroContent>/);
    if (contentMatch) {
      const attrs = contentMatch[1];
      const children = contentMatch[2];
      const title = attrs.match(/title="([^"]+)"/)?.[1];
      const description = attrs.match(/description="([^"]+)"/)?.[1];

      if (title) md += `# ${title}\n\n`;
      if (description) md += `${description}\n\n`;

      // `lead={<Component />}` renders extra prose in the left column. Only
      // title/description were read here, so that prose was silently dropped
      // from every generated artifact — no raw tag leaked, it just vanished.
      // Matched against `inner`, not `attrs`: the `>` inside `/>` terminates
      // the attribute capture early, so the prop never appears in `attrs`.
      const lead = inner.match(/lead=\{<(\w+)\s*\/>\}/)?.[1];
      if (lead && JSX_PROP_MARKDOWN[lead]) md += `${JSX_PROP_MARKDOWN[lead]}\n\n`;

      // Extract compact Card links
      const compactCards: string[] = [];
      const compactCardRegex = /<Card\s+compact\s+([\s\S]*?)\/>/g;
      let cm;
      while ((cm = compactCardRegex.exec(children)) !== null) {
        const cAttrs = cm[1];
        const cTitle = cAttrs.match(/title="([^"]+)"/)?.[1] ?? '';
        const cHref = cAttrs.match(/href="([^"]+)"/)?.[1];
        compactCards.push(cHref ? `- [${cTitle}](${cHref})` : `- ${cTitle}`);
      }
      if (compactCards.length > 0) {
        md += compactCards.join('\n') + '\n\n';
      }
    }

    // Extract HomeHeroCode children (ApiCodeExample will be expanded later)
    const codeMatch = inner.match(/<HomeHeroCode>([\s\S]*?)<\/HomeHeroCode>/);
    if (codeMatch) {
      md += codeMatch[1].trim() + '\n\n';
    }

    return md;
  });

  // <CardRow>...</CardRow> -> expand inner content (wrapper for prose context)
  result = result.replace(/<CardRow>([\s\S]*?)<\/CardRow>/g, (_, inner) => inner.trim() + '\n');

  // <ParamsTable>...</ParamsTable> -> unwrap (markdown table inside)
  result = result.replace(/<ParamsTable>([\s\S]*?)<\/ParamsTable>/g, (_, inner) => inner.trim());

  // Standalone <Card compact ...>children</Card> or self-closing <Card compact ... /> -> markdown list item
  // Leading horizontal whitespace is consumed so unwrapped CardRow pills form a flat list.
  result = result.replace(
    /[ \t]*<Card\s+compact\s+([\s\S]*?)(?:>([\s\S]*?)<\/Card>|\/>)/g,
    (_, attrs, children) => {
      const title = attrs.match(/title="([^"]+)"/)?.[1] ?? '';
      const href = attrs.match(/href="([^"]+)"/)?.[1];
      const text = (children ?? '').trim();
      const titlePart = href ? `[${title}](${href})` : `**${title}**`;
      return text ? `- ${titlePart} ${text}\n` : `- ${titlePart}\n`;
    }
  );

  // <CardGroup>...<Card>...</Card>...</CardGroup> -> markdown list (only cards with descriptions)
  result = result.replace(/<CardGroup[^>]*>([\s\S]*?)<\/CardGroup>/g, (_, inner) => {
    const items: string[] = [];
    // Match both <Card ...>...</Card> and self-closing <Card ... />
    const cardRegex = /<Card\s+([\s\S]*?)(?:>([\s\S]*?)<\/Card>|\/>)/g;
    let cardMatch;
    while ((cardMatch = cardRegex.exec(inner)) !== null) {
      const attrs = cardMatch[1];
      const content = (cardMatch[2] ?? '').trim();
      if (!content) continue; // Skip navigation-only cards without descriptions
      const title = attrs.match(/title="([^"]+)"/)?.[1] ?? '';
      const href = attrs.match(/href="([^"]+)"/)?.[1];
      const titlePart = href ? `[${title}](${href})` : `**${title}**`;
      items.push(`- ${titlePart} — ${content}`);
    }
    // `<Card compact>` inside a group was already turned into a markdown list
    // item by the handler above, so by now `inner` may hold no <Card> tags at
    // all. Returning '' in that case silently deleted the whole group — six SDK
    // links and the n8n install links vanished from every generated artifact.
    // Keep the pre-expanded text and append anything still tag-shaped.
    const preExpanded = inner
      .replace(/<Card\s+([\s\S]*?)(?:>([\s\S]*?)<\/Card>|\/>)/g, '')
      .replace(/\n{2,}(?=- )/g, '\n') // keep the list tight
      .trim();
    const parts = [preExpanded, items.join('\n')].filter(Boolean);
    return parts.length > 0 ? parts.join('\n') + '\n' : '';
  });

  // Standalone non-compact <Card ...>children</Card> or <Card ... /> left
  // after CardGroup/compact handling (e.g. download cards outside a group).
  // Runs last so grouped/compact cards are already consumed.
  result = result.replace(
    /<Card\s+([\s\S]*?)(?:>([\s\S]*?)<\/Card>|\/>)/g,
    (_, attrs, children) => {
      const title = attrs.match(/title="([^"]+)"/)?.[1] ?? '';
      const href = attrs.match(/href="([^"]+)"/)?.[1];
      const text = (children ?? '').trim();
      const link = href ? `[${title}](${href})` : `**${title}**`;
      return text ? `${link} — ${text}\n` : `${link}\n`;
    }
  );

  // <Image src="..." alt="..." /> -> ![alt](src)
  result = result.replace(/<Image\s+src="([^"]+)"\s+alt="([^"]*)"[^/]*\/>/g, '![$2]($1)');
  result = result.replace(/<Image\s+alt="([^"]*)"\s+src="([^"]+)"[^/]*\/>/g, '![$1]($2)');

  // <ImageCard src="..." alt="..." caption="..." hint="..." /> -> markdown with optional hint/caption
  result = result.replace(/<ImageCard\s+([\s\S]*?)\/>/g, (_, attrs) => {
    const src = attrs.match(/src="([^"]+)"/)?.[1] ?? '';
    const alt = attrs.match(/alt="([^"]*)"/)?.[1] ?? '';
    const caption = attrs.match(/caption="([^"]*)"/)?.[1];
    const hint = attrs.match(/hint="([^"]*)"/)?.[1];

    let md = '';
    if (hint) md += `*${hint}*\n\n`;
    md += `![${alt}](${src})\n`;
    if (caption) md += `\n*${caption}*\n`;
    return md;
  });

  // <Limit ... /> -> markdown line with the numbers. Stripping the tag used to
  // leave the limits page without a single number: every card became an empty
  // heading, so an agent reading /api/limits.md saw a page about limits that
  // stated none. Limit tags are multi-line and their attribute values contain
  // "/" (HTML entities, inline tags), so match across newlines up to the first
  // self-closing "/>".
  result = result.replace(/<Limit\b[\s\S]*?\/>/g, (tag) => {
    const attr = (name: string) => {
      const m = tag.match(new RegExp(`${name}="([\\s\\S]*?)"`));
      return m ? htmlToPlainText(m[1]) : '';
    };
    const title = attr('title');
    const limit = attr('limit');
    const period = attr('period');
    const entity = attr('entity');
    const howItWorks = attr('howItWorks');

    const head = [title, [limit, period].filter(Boolean).join(' / ')].filter(Boolean).join(' — ');
    const parts = [head ? `**${head}**` : ''];
    if (entity) parts.push(`Считается отдельно по \`${entity}\`.`);
    if (howItWorks) parts.push(howItWorks);
    return `${parts.filter(Boolean).join(' ')}\n`;
  });

  // <PackageBadge name="..." href="..." version="..." /> -> code-formatted
  // package link (3rd registration site per AGENTS.md: component already in
  // mdx-components.tsx + markdown-content.tsx).
  result = result.replace(/<PackageBadge\b[\s\S]*?\/>/g, (tag) => {
    const name = tag.match(/name="([^"]*)"/)?.[1] ?? '';
    const href = tag.match(/href="([^"]*)"/)?.[1];
    const version = tag.match(/version="([^"]*)"/)?.[1];
    const label = `\`${name}${version ? `@${version}` : ''}\``;
    return href ? `[${label}](${href})` : label;
  });

  // <Updates /> -> generate full updates markdown from MDX file
  if (result.includes('<Updates')) {
    const { loadUpdates } = await import('./updates-parser');
    const updates = loadUpdates();

    let updatesMarkdown = '';
    for (const update of updates) {
      updatesMarkdown += `## ${update.displayDate} — ${update.title}\n\n`;
      updatesMarkdown += update.content + '\n\n';
    }

    result = result.replace(/<Updates\s*\/>/g, updatesMarkdown);
  }

  // <SchemaBlock name="..." /> -> load and expand schema from OpenAPI
  const schemaBlockRegex = /<SchemaBlock\s+name="([^"]+)"(?:\s+title="([^"]*)")?[^/]*\/>/g;
  const schemaMatches = [...result.matchAll(schemaBlockRegex)];

  for (const match of schemaMatches) {
    const [fullMatch, schemaName, customTitle] = match;
    const schema = await getSchemaByName(schemaName);

    if (schema) {
      // `hideHeader` blocks sit right under their own `##` heading on the page,
      // so the schema name is not shown. Ignoring it left a stray `#### Name`
      // in the .md that the page never renders.
      const hideHeader = /\bhideHeader\b(?!\s*=\s*\{\s*false\s*\})/.test(fullMatch);
      const title = customTitle || schema.title || schemaName;
      let schemaMarkdown = hideHeader ? '' : `#### ${title}\n\n`;
      schemaMarkdown += schemaToMarkdown(schema, 0, schema.required || [], true);
      result = result.replace(fullMatch, schemaMarkdown);
    } else {
      result = result.replace(fullMatch, `*Схема ${schemaName} не найдена.*\n`);
    }
  }

  // <CodeBlock language="..." title="...">...</CodeBlock> -> ```language ... ```
  result = result.replace(
    /<CodeBlock\s+language="([^"]*)"(?:\s+title="([^"]*)")?>([\s\S]*?)<\/CodeBlock>/g,
    (_, lang, title, code) => {
      const header = title ? `**${title}**\n\n` : '';
      // Strip JSX template literal wrapper {`...`}
      const cleanCode = code.trim().replace(/^\{\`([\s\S]*)\`\}$/, '$1');
      return `${header}\`\`\`${lang}\n${cleanCode}\n\`\`\`\n`;
    }
  );

  // <Mermaid title="..." chart={`...`} /> -> ```mermaid ... ```
  result = result.replace(
    /<Mermaid\s+(?:title="([^"]*?)"\s+)?chart=\{`([\s\S]*?)`\}\s*\/>/g,
    (_, title, chart) => {
      const header = title ? `**${title}**\n\n` : '';
      return `${header}\`\`\`mermaid\n${chart.trim()}\n\`\`\`\n`;
    }
  );

  // <Tree>...</Tree> -> text tree
  result = result.replace(/<Tree>([\s\S]*?)<\/Tree>/g, (_, inner) => {
    return treeToMarkdown(inner.trim()) + '\n';
  });

  // <GuideCards />
  if (result.includes('<GuideCards')) {
    result = result.replace(/<GuideCards\s*\/>/g, guideCardsToMarkdown());
  }

  // <ApiCards />
  if (result.includes('<ApiCards')) {
    const apiCardsMarkdown = await apiCardsToMarkdown();
    result = result.replace(/<ApiCards\s*\/>/g, apiCardsMarkdown);
  }

  // <ApiClientPanel /> -> getting-started pointers + base URL + client libraries list
  if (result.includes('<ApiClientPanel')) {
    const baseUrl = await getBaseUrl();
    const libs = API_CLIENTS.map(
      (c) => `**${c.label}** — [документация](${c.href})\n\n\`\`\`${c.lang}\n${c.install}\n\`\`\``
    ).join('\n\n');
    const resources =
      '- [OpenAPI](/openapi.yaml)\n' + '- [Postman](/pachca.postman_collection.json)';
    const md = `Базовый URL: \`${baseUrl}\`\n\nКлиенты и SDK:\n\n${libs}\n\nРесурсы:\n\n${resources}\n`;
    result = result.replace(/<ApiClientPanel\s*\/>/g, md);
  }

  // <SdkCommands lang="python" /> -> markdown table of SDK methods
  if (result.includes('<SdkCommands')) {
    const sdkCmdRegex = /<SdkCommands\s+lang="([^"]+)"\s*\/>/g;
    const sdkCmdMatches = [...result.matchAll(sdkCmdRegex)];

    for (const match of sdkCmdMatches) {
      const [fullMatch, lang] = match;
      const api = await parseOpenAPI();
      const grouped = groupEndpointsByTag(api.endpoints);
      const sortedTags = sortTagsByOrder(Array.from(grouped.keys()));

      const tagToProperty = (tag: string): string => {
        const words = tag.split(/\s+/);
        return words
          .map((w, i) =>
            i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
          )
          .join('');
      };

      const operationToMethod = (opId: string): string => {
        const parts = opId.split('_');
        return parts.length > 1 ? parts.slice(1).join('_') : parts[0];
      };

      const camelToSnake = (str: string): string =>
        str
          .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
          .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
          .toLowerCase();

      const formatCall = (tag: string, opId: string): string => {
        const service = tagToProperty(tag);
        const method = operationToMethod(opId);
        switch (lang) {
          case 'python':
            return `client.${camelToSnake(service)}.${camelToSnake(method)}()`;
          case 'go':
            return `client.${service.charAt(0).toUpperCase() + service.slice(1)}.${method.charAt(0).toUpperCase() + method.slice(1)}()`;
          case 'csharp':
            return `client.${service.charAt(0).toUpperCase() + service.slice(1)}.${method.charAt(0).toUpperCase() + method.slice(1)}Async()`;
          default:
            return `client.${service}.${method}()`;
        }
      };

      let md = '| Метод | Метод API |\n';
      md += '|-------|----------|\n';
      for (const tag of sortedTags) {
        const endpoints = grouped.get(tag)!;
        endpoints.sort(compareEndpointsForNav);
        for (const ep of endpoints) {
          const call = formatCall(tag, ep.id);
          const href = generateUrlFromOperation(ep);
          const epTitle = generateTitle(ep);
          md += `| \`${call}\` | [${epTitle}](${href}) |\n`;
        }
      }
      md += '\n';
      result = result.replace(fullMatch, md);
    }
  }

  // <ApiCodeExample operationId="..." title="..." params={{ ... }} />
  // <ApiCodeExample operationId="..." example="..." />
  // <ApiCodeExample lang="python" operations={[...]} showInit={false} />
  if (result.includes('<ApiCodeExample')) {
    const apiCodeRegex = /<ApiCodeExample\s+([\s\S]*?)\/>/g;
    const apiCodeMatches = [...result.matchAll(apiCodeRegex)];

    const SDK_LANGS = ['typescript', 'python', 'go', 'kotlin', 'swift', 'csharp'] as const;
    type SdkLang = (typeof SDK_LANGS)[number];
    const isSdkLang = (value: string): value is SdkLang =>
      (SDK_LANGS as readonly string[]).includes(value);

    for (const match of apiCodeMatches) {
      const [fullMatch, attrs] = match;
      const lang = attrs.match(/lang="([^"]+)"/)?.[1];
      const operationId = attrs.match(/operationId="([^"]+)"/)?.[1];
      const title = attrs.match(/title="([^"]+)"/)?.[1];
      const paramsMatch = attrs.match(/params=\{\{([^}]*)\}\}/);
      // Every JSX spelling of a string, as for `params`: a missed one would
      // silently show the first example in the .md while the page shows this one.
      const exampleMatch = attrs.match(
        /(?:^|\s)example=(?:"([^"]+)"|'([^']+)'|\{\s*"([^"]+)"\s*\}|\{\s*'([^']+)'\s*\})/
      );
      const exampleName = exampleMatch?.slice(1).find((value) => value !== undefined);
      const langsMatch = attrs.match(/langs=\{\s*\[([\s\S]*?)\]\s*\}/);
      // `langs` filters the language dropdown on the page, so the .md shows
      // exactly these languages, in this order.
      const requestedLangs = langsMatch
        ? [...langsMatch[1].matchAll(/["']([^"']+)["']/g)]
            .map((langMatch) => langMatch[1])
            .filter((value) => isSdkLang(value) || value === 'curl' || value === 'cli')
        : [];
      const requestedSdkLangs = requestedLangs.filter(isSdkLang);
      const sdkLangsForBlock = requestedSdkLangs.length > 0 ? requestedSdkLangs : SDK_LANGS;

      const ops: Array<{ id: string; comment?: string }> = [];
      const opRegex = /id:\s*"([^"]+)"(?:,\s*comment:\s*"([^"]*)")?/g;
      let opMatch;
      while ((opMatch = opRegex.exec(attrs)) !== null) {
        ops.push({ id: opMatch[1], comment: opMatch[2] });
      }
      if (operationId) ops.push({ id: operationId });

      // `example` that a shown SDK language has no code for: the page renders
      // an error (`SdkExampleMissing`), and so does the .md.
      const sdkExampleMissing = (missing: readonly string[]): string =>
        `*Request example "${exampleName}" (${operationId}) has no SDK code in: ${missing.join(', ')}*\n`;

      // A named request example belongs to one operation.
      if (exampleName && !operationId) {
        result = result.replace(
          fullMatch,
          `*operationId is required for example="${exampleName}"*\n`
        );
        continue;
      }

      // SDK language mode: generate from examples.json
      if (lang && isSdkLang(lang)) {
        const showInit = !attrs.includes('showInit={false}');
        if (exampleName && operationId) {
          const code = getSdkExampleForLang(
            lang,
            [{ id: operationId, example: exampleName }],
            showInit
          );
          let md = '';
          if (code) {
            if (title) md += `**${title}**\n\n`;
            md += `\`\`\`${lang}\n${code}\n\`\`\`\n`;
          } else {
            // A name the spec lacks reads as in the other modes, before the SDK one.
            const endpoint = await getEndpointByOperation(operationId);
            if (!endpoint) md = `*Endpoint not found: ${operationId}*\n`;
            else if (!selectRequestExample(endpoint.requestBody, exampleName)) {
              md = `*Request example not found: ${exampleName} (${operationId})*\n`;
            } else md = sdkExampleMissing([lang]);
          }
          result = result.replace(fullMatch, md);
          continue;
        }
        const code = getSdkExampleForLang(lang, ops, showInit);

        if (code) {
          let md = '';
          if (title) md += `**${title}**\n\n`;
          md += `\`\`\`${lang}\n${code}\n\`\`\`\n`;
          result = result.replace(fullMatch, md);
        } else {
          result = result.replace(fullMatch, '');
        }
        continue;
      }

      // Multi-language SDK-only mode: render all SDK examples in markdown output.
      if (!lang && !operationId && ops.length > 0) {
        const showInit = !attrs.includes('showInit={false}');
        let md = '';
        if (title) md += `**${title}**\n\n`;
        for (const sdkLang of sdkLangsForBlock) {
          const code = getSdkExampleForLang(sdkLang, ops, showInit);
          if (!code) continue;
          md += `### ${sdkLang}\n\n\`\`\`${sdkLang}\n${code}\n\`\`\`\n\n`;
        }
        result = result.replace(fullMatch, md);
        continue;
      }

      // curl/cli mode: generate from endpoint
      if (!operationId) {
        result = result.replace(fullMatch, '*Endpoint not found*\n');
        continue;
      }

      const endpoint = await getEndpointByOperation(operationId);
      if (!endpoint) {
        result = result.replace(fullMatch, `*Endpoint not found: ${operationId}*\n`);
        continue;
      }

      // lang="curl" | "cli" is one block on the page and ignores `langs`.
      const singleLang = lang === 'curl' || lang === 'cli' ? lang : undefined;

      // Parse and apply param overrides
      let finalEndpoint = endpoint;
      if (paramsMatch) {
        const paramsStr = paramsMatch[1];
        const paramOverrides: Record<string, unknown> = {};
        // JSX accepts both quote styles, so both have to parse here — otherwise
        // a single-quoted value is silently dropped and the .md version of the
        // page disagrees with the rendered one.
        for (const pair of paramsStr.matchAll(/(\w+):\s*(?:"([^"]*)"|'([^']*)'|([\d.]+))/g)) {
          const [, name, dq, sq, num] = pair;
          paramOverrides[name] = dq ?? sq ?? Number(num);
        }
        const paramNames = Object.keys(paramOverrides);
        finalEndpoint = {
          ...endpoint,
          parameters: endpoint.parameters
            .filter((p) => p.in !== 'query' || p.required || paramNames.includes(p.name))
            .map((p) =>
              paramNames.includes(p.name) ? { ...p, example: paramOverrides[p.name] } : p
            ),
          requestBody: narrowRequestBody(endpoint.requestBody, paramOverrides),
        };
      }

      // `example` keeps one authored request body by its title, after `params`,
      // as `ApiCodeExample` does on the page.
      if (exampleName) {
        const requestBody = selectRequestExample(finalEndpoint.requestBody, exampleName);
        if (!requestBody) {
          result = result.replace(
            fullMatch,
            `*Request example not found: ${exampleName} (${operationId})*\n`
          );
          continue;
        }
        finalEndpoint = { ...finalEndpoint, requestBody };
      }

      // The same SDK code as in the page dropdown: from examples.json, so
      // `params` shape only the curl and CLI examples, and `example` picks the
      // named request in every language.
      const sdkExamples = getSdkExamples(operationId, exampleName);
      // Without `langs` the page dropdown shows every SDK language.
      const shownSdkLangs = singleLang
        ? []
        : requestedLangs.length > 0
          ? requestedSdkLangs
          : SDK_LANGS;
      const missingSdkLangs = exampleName ? shownSdkLangs.filter((l) => !sdkExamples[l]) : [];
      if (missingSdkLangs.length > 0) {
        result = result.replace(fullMatch, sdkExampleMissing(missingSdkLangs));
        continue;
      }

      const baseUrl = await getBaseUrl();
      const exampleFor = async (
        blockLang: string
      ): Promise<{ fence: string; code: string } | undefined> => {
        if (blockLang === 'cli') {
          const { generateCLI } = await import('./code-generators/cli');
          return { fence: 'bash', code: generateCLI(finalEndpoint) };
        }
        if (blockLang === 'curl') {
          return { fence: 'bash', code: generateCurl(finalEndpoint, baseUrl) };
        }
        if (isSdkLang(blockLang) && sdkExamples[blockLang]) {
          return { fence: blockLang, code: sdkExamples[blockLang] };
        }
        return undefined;
      };

      // One block for lang="curl" | "cli", and curl alone without `langs`.
      const blockLangs = singleLang
        ? [singleLang]
        : requestedLangs.length > 0
          ? requestedLangs
          : ['curl'];
      const blocks: string[] = [];
      for (const blockLang of blockLangs) {
        const example = await exampleFor(blockLang);
        if (!example) continue;
        const fenced = `\`\`\`${example.fence}\n${example.code}\n\`\`\`\n`;
        blocks.push(blockLangs.length > 1 ? `### ${blockLang}\n\n${fenced}` : fenced);
      }

      let md = '';
      if (title) md += `**${title}**\n\n`;
      md += blocks.join('\n');

      result = result.replace(fullMatch, md);
    }
  }

  // <NpmBadge package="..." version="..." date="..." /> -> markdown link
  result = result.replace(/<NpmBadge\s+([\s\S]*?)\/>/g, (_, attrs) => {
    const pkg = attrs.match(/package="([^"]+)"/)?.[1] ?? '';
    const version = attrs.match(/version="([^"]+)"/)?.[1];
    const date = attrs.match(/date="([^"]+)"/)?.[1];
    let text = `[${pkg}](https://www.npmjs.com/package/${pkg})`;
    if (version) text += ` ${version}`;
    if (date) text += ` · ${date}`;
    return text + '\n';
  });

  // <CliCommands /> -> one flat markdown table (command + method/summary).
  // Lean on purpose: keeps llms-full.txt small; the HTML page renders the
  // per-command params behind a per-row spoiler. Source: commands.json.
  if (result.includes('<CliCommands')) {
    const { getCliSections } = await import('./cli-data');
    let md = '| Команда | Метод API |\n';
    md += '|---------|-----------|\n';
    for (const section of getCliSections()) {
      for (const cmd of section.commands) {
        const method = cmd.method ? `\`${cmd.method}\` ` : '';
        md += `| \`${cmd.command}\` | ${method}${cmd.summary} |\n`;
      }
    }
    md += '\n';
    result = result.replace(/<CliCommands\s*\/>/g, md);
  }

  // <McpTools /> -> one markdown table in the order of the API sidebar, as on the
  // page: tool name, the method it calls as an endpoint link (resolved at write),
  // who gets the tool and whether it reads or changes data.
  // Source: packages/spec/mcp-manifest.json.
  if (result.includes('<McpTools')) {
    const { getMcpToolGroups, MCP_ACTION_LABELS } = await import('./mcp-data');
    const { parseOpenAPI } = await import('./openapi/parser');
    const { generateTitle } = await import('./openapi/mapper');
    const api = await parseOpenAPI();
    const endpoints = new Map(api.endpoints.map((ep) => [`${ep.method} ${ep.path}`, ep]));
    let md =
      '| Инструмент | Метод API | Кому доступен | Действие |\n|------------|-----------|---------------|----------|\n';
    for (const group of getMcpToolGroups((operation) => endpoints.get(operation)?.tags[0])) {
      for (const tool of group.tools) {
        const ep = endpoints.get(tool.operation);
        const link = ep ? `[${generateTitle(ep)}](${tool.operation})` : `\`${tool.operation}\``;
        md += `| \`${tool.name}\` | ${link} | ${tool.audience} | ${MCP_ACTION_LABELS[tool.action]} |\n`;
      }
    }
    md += '\n';
    result = result.replace(/<McpTools\s*\/>/g, md);
  }

  // <GlobalFlags /> -> markdown table of global CLI flags (D3 single source)
  if (result.includes('<GlobalFlags')) {
    const { getGlobalFlags } = await import('./cli-data');
    let md = '| Флаг | Короткий | Описание |\n';
    md += '|------|----------|----------|\n';
    for (const f of getGlobalFlags()) {
      const flag = f.type === 'boolean' ? `\`--${f.name}\`` : `\`--${f.name} <value>\``;
      const short = f.char ? `\`-${f.char}\`` : '';
      md += `| ${flag} | ${short} | ${f.description} |\n`;
    }
    md += '\n';
    result = result.replace(/<GlobalFlags\s*\/>/g, md);
  }

  // <ScopeRoles /> -> OAuth scopes table with roles
  if (result.includes('<ScopeRoles')) {
    const oauthScope = await getSchemaByName('OAuthScope');
    if (oauthScope) {
      const enumValues = (oauthScope.enum as string[]) || [];
      const descriptions = (oauthScope['x-enum-descriptions'] as Record<string, string>) || {};
      const scopeRoles = (oauthScope['x-scope-roles'] as Record<string, string[]>) || {};

      const ROLE_LABELS: Record<string, string> = SCOPE_ROLE_LABELS;
      const ALL_ROLES = SCOPE_ROLES;

      let md = '| Скоуп | Описание | Роли |\n';
      md += '|-------|----------|------|\n';
      for (const scope of enumValues) {
        const desc = descriptions[scope] || '';
        const roles = scopeRoles[scope] || [];
        const rolesStr =
          roles.length === ALL_ROLES.length
            ? 'Все'
            : roles.map((r) => ROLE_LABELS[r] || r).join(', ');
        md += `| \`${scope}\` | ${desc} | ${rolesStr} |\n`;
      }
      md += '\n';
      result = result.replace(/<ScopeRoles\s*\/>/g, md);
    }
  }

  // <ModelSchema name="..." /> -> load and expand schema from OpenAPI
  if (result.includes('<ModelSchema')) {
    const modelSchemaRegex = /<ModelSchema\s+name="([^"]+)"[^/]*\/>/g;
    const modelSchemaMatches = [...result.matchAll(modelSchemaRegex)];

    for (const match of modelSchemaMatches) {
      const [fullMatch, schemaName] = match;
      const schema = await getSchemaByName(schemaName);

      if (schema) {
        let md = '';
        if (schema.description) {
          md += schema.description + '\n\n';
        }
        md += schemaToMarkdown(schema, 0, schema.required || [], true);
        result = result.replace(fullMatch, md);
      } else {
        result = result.replace(fullMatch, `*Схема ${schemaName} не найдена.*\n`);
      }
    }
  }

  // Interactive playground components — remove (no markdown representation)
  result = result.replace(/<(?:WebhookPlayground|MessagePlayground|FormPlayground)\s*\/>\n?/g, '');

  // ProductUpdatesLink — expand to plain markdown link
  result = result.replace(
    /<ProductUpdatesLink\s*\/>\n?/g,
    '> **Обновление продукта** — [Показать все обновления](https://pachca.com/updates)\n\n'
  );

  // HTML entities used for typography (&nbsp;, &shy;, etc.) -> plain space / drop
  result = result.replace(/&nbsp;/g, ' ');
  result = result.replace(/&shy;/g, '');

  result = compactTables(result);

  // Clean up multiple newlines
  result = result.replace(/\n{4,}/g, '\n\n\n');

  return result;
}
