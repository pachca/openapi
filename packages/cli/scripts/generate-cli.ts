/**
 * CLI Command Generator
 *
 * Reads openapi.yaml and generates oclif commands in src/commands/*\/*.ts.
 * Also generates src/data/alternatives.json and README.md.
 *
 * Usage: tsx scripts/generate-cli.ts
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import {
  type Schema, type Parameter, type RequestBody, type Response, type Endpoint,
  parseOpenAPI, resolveAllOf, getSchemaType,
} from './openapi-parser.js';

export { type Schema, type Parameter, type RequestBody, type Response, type Endpoint, parseOpenAPI };

// ----- Configuration -----

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const CLI_SRC = path.join(ROOT, 'packages', 'cli', 'src');
const COMMANDS_DIR = path.join(CLI_SRC, 'commands');
const DATA_DIR = path.join(CLI_SRC, 'data');

/**
 * The spec links into the docs site by path (`[Buttons](/guides/buttons)`). A
 * terminal has no site to resolve such a path against, so flag help carries the
 * whole address.
 */
const DOCS_SITE = 'https://dev.pachca.com';
function absoluteLinks<T extends string | undefined>(text: T): T {
  return (text?.replace(/\]\((\/(?:guides|api)\/[^)\s]*)\)/g, `](${DOCS_SITE}$1)`) ?? text) as T;
}

// URL generation — single source of truth from apps/docs/lib/openapi/mapper.ts
import { generateUrlFromOperation, generateTitle } from '../../../apps/docs/lib/openapi/mapper.js';

// D3 — single source of truth for global flags: BaseCommand.baseFlags
import { BaseCommand } from '../src/base-command.js';

// Entity ID → related list command (for agent hints in descriptions)
const ENTITY_HINTS: Record<string, string> = {
  chats: 'pachca chats list',
  users: 'pachca users list',
  tags: 'pachca tags list',
  tasks: 'pachca tasks list',
  messages: 'pachca messages list',
  bots: 'pachca bots list',
};

// IA renames: old oclif command ids that must keep working (hidden from help) after a
// method was moved to a new section/slug. Key: "METHOD /path", value: old "section:action" ids.
// Emitted as `static hiddenAliases` so existing scripts using the old name don't break.
const HIDDEN_COMMAND_ALIASES: Record<string, string[]> = {
  'POST /chats/exports': ['common:request-export'],
  'GET /chats/exports/{id}': ['common:get-exports'],
  'POST /uploads': ['common:uploads'],
  'POST /direct_url': ['common:direct-url'],
  'GET /custom_properties': ['common:custom-properties'],
  'GET /oauth/token/info': ['profile:get-info'],
  'POST /messages/{id}/link_previews': ['link-previews:add'],
};

// ----- Code Generation -----

interface GeneratedCommand {
  section: string;
  action: string;
  filename: string;
  code: string;
  summary: string;
}

function generateCommand(endpoint: Endpoint): GeneratedCommand {
  const url = generateUrlFromOperation(endpoint).replace(/^\/api\//, '/');
  const [, section, action] = url.split('/');
  const filename = `${action}.ts`;
  const className = toPascalCase(section) + toPascalCase(action);
  const summary = endpoint.summary || endpoint.description?.split('\n')[0] || '';

  // Determine path params → positional args
  const pathParams = endpoint.parameters.filter((p) => p.in === 'path');
  const queryParams = endpoint.parameters.filter((p) => p.in === 'query');

  // Determine body fields (from requestBody)
  const bodyFields = extractBodyFields(endpoint.requestBody);

  // Determine if this endpoint supports pagination (from x-paginated)
  const hasPagination = !!endpoint.paginated;
  const isList = hasPagination;

  // Determine if this is a redirect command
  const isRedirect = !!endpoint.responses['302'];

  // Ответ — содержимое файла (application/octet-stream), а не JSON
  const isBinaryResponse = !!endpoint.responses['200']?.content?.['application/octet-stream'];

  // Determine if this is a DELETE command
  const isDelete = endpoint.method === 'DELETE';

  // Determine if this is a binary upload
  const hasBinaryField = bodyFields.some((f) => f.format === 'binary');

  // Determine if auth is required
  const requiresAuth = endpoint.requirements?.auth !== false &&
    !(endpoint.security && Array.isArray(endpoint.security) && endpoint.security.length === 0);

  // Determine scope and plan
  const scope = endpoint.requirements?.scope || null;
  const plan = endpoint.requirements?.plan || null;

  // Build defaultColumns for response
  const defaultColumns = computeDefaultColumns(endpoint);

  // Check if endpoint has a content/text field for stdin support
  const stdinField = bodyFields.find(
    (f) => ['content', 'description', 'text', 'status_text'].includes(f.name) && f.type === 'string',
  );

  // Generate code
  const code = generateCommandCode({
    className,
    section,
    action,
    endpoint,
    pathParams,
    queryParams,
    bodyFields,
    isList,
    hasPagination,
    isRedirect,
    isBinaryResponse,
    isDelete,
    hasBinaryField,
    requiresAuth,
    scope,
    plan,
    summary,
    defaultColumns,
    stdinField,
  });

  return { section, action, filename, code, summary };
}

export interface BodyField {
  name: string;
  type: string;
  format?: string;
  required: boolean;
  description?: string;
  enum?: unknown[];
  maxLength?: number;
  maximum?: number;
  minimum?: number;
  /** `nullable: true` in the spec: the literal `null` in the flag is sent as JSON null */
  nullable?: boolean;
  isSibling?: boolean;
}

/** Wire names for multipart/form-data fields that differ from schema property names */
export const MULTIPART_WIRE_NAMES: Record<string, string> = {
  contentDisposition: 'Content-Disposition',
  xAmzCredential: 'x-amz-credential',
  xAmzAlgorithm: 'x-amz-algorithm',
  xAmzDate: 'x-amz-date',
  xAmzSignature: 'x-amz-signature',
};

/** Convert camelCase/snake_case to kebab-case for flag names */
export function toKebabCase(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase();
}

/** OpenAPI 3.0 `nullable: true`, or a 3.1 type list that includes `null` */
function isNullable(schema: Schema): boolean {
  const resolved = resolveAllOf(schema);
  return resolved.nullable === true || (Array.isArray(resolved.type) && resolved.type.includes('null'));
}

export function extractBodyFields(requestBody?: RequestBody): BodyField[] {
  if (!requestBody) return [];

  const jsonContent = requestBody.content['application/json'];
  const multipartContent = requestBody.content['multipart/form-data'];
  const content = jsonContent || multipartContent;
  if (!content) return [];

  const schema = content.schema;
  if (!schema) return [];

  // Unwrap wrapper object (e.g., { message: { chat_id, content } })
  const resolved = resolveAllOf(schema);
  const properties = resolved.properties || {};
  const requiredFields = new Set(resolved.required || []);

  // Unwrap the main object property; the rest stay siblings
  const topKeys = Object.keys(properties);
  const wrapperKey = pickWrapperKey(resolved);

  if (wrapperKey) {
    const wrapper = properties[wrapperKey];
    const innerResolved = resolveAllOf(wrapper);
    if (innerResolved.properties) {
      const innerRequired = new Set(innerResolved.required || []);
      const fields: BodyField[] = Object.entries(innerResolved.properties)
        .filter(([, v]) => !v.readOnly)
        .map(([name, propSchema]) => ({
          name,
          type: getSchemaType(propSchema),
          format: propSchema.format,
          required: innerRequired.has(name),
          description: absoluteLinks(propSchema.description),
          enum: propSchema.enum,
          maxLength: propSchema.maxLength,
          maximum: propSchema.maximum,
          minimum: propSchema.minimum,
          nullable: isNullable(propSchema),
        }));

      // Add sibling scalar fields (non-object top-level properties)
      for (const key of topKeys) {
        if (key === wrapperKey) continue;
        const propSchema = resolveAllOf(properties[key]);
        fields.push({
          name: key,
          type: getSchemaType(propSchema),
          format: propSchema.format,
          required: requiredFields.has(key),
          description: absoluteLinks(propSchema.description),
          enum: propSchema.enum,
          maxLength: propSchema.maxLength,
          maximum: propSchema.maximum,
          minimum: propSchema.minimum,
          nullable: isNullable(propSchema),
          isSibling: true,
        });
      }

      return fields;
    }
  }

  // Flat properties
  return Object.entries(properties)
    .filter(([, v]) => !v.readOnly)
    .map(([name, propSchema]) => ({
      name,
      type: getSchemaType(propSchema),
      format: propSchema.format,
      required: requiredFields.has(name),
      description: absoluteLinks(propSchema.description),
      enum: propSchema.enum,
      maxLength: propSchema.maxLength,
      maximum: propSchema.maximum,
      minimum: propSchema.minimum,
      nullable: isNullable(propSchema),
    }));
}

// resolveAllOf and getSchemaType imported from ./openapi-parser.js

/**
 * The flag factory for a nullable scalar body field (see src/lib/flags.ts): the
 * literal `null` on the command line goes out as JSON null. A boolean flag has
 * no room for a third value, and a list or an object is already passed as JSON,
 * where `null` needs nothing special.
 */
function nullableFlagFactory(field: BodyField): 'nullableString' | 'nullableInteger' | null {
  if (!field.nullable || field.format === 'binary') return null;
  if (field.type === 'array' || field.type === 'object') return null;
  const flagType = getOclifFlagType({ type: field.type, enum: field.enum } as Schema);
  if (flagType === 'boolean') return null;
  return flagType === 'integer' ? 'nullableInteger' : 'nullableString';
}

/** Append a sentence to a description that may end without a period. */
function appendSentence(text: string, sentence: string): string {
  const trimmed = text.trimEnd();
  return `${/[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`} ${sentence}`;
}

function computeDefaultColumns(endpoint: Endpoint): string[] {
  // Find response schema properties
  const okResponse = endpoint.responses['200'] || endpoint.responses['201'] || endpoint.responses['202'];
  if (!okResponse?.content?.['application/json']) return [];

  const schema = okResponse.content['application/json'].schema;
  const resolved = resolveAllOf(schema);

  // Unwrap { data: T } or { data: T[] }
  let itemSchema = resolved;
  if (resolved.properties?.data) {
    const dataSchema = resolveAllOf(resolved.properties.data);
    if (dataSchema.type === 'array' && dataSchema.items) {
      itemSchema = resolveAllOf(dataSchema.items);
    } else if (dataSchema.properties) {
      itemSchema = dataSchema;
    }
  }

  if (!itemSchema.properties) return [];

  // Select non-nullable scalar fields (string, integer, boolean, datetime)
  // Always include id and name/title; take up to 5
  const scalars: string[] = [];
  const priority = ['id', 'name', 'title', 'first_name', 'last_name', 'email', 'role', 'content', 'created_at'];

  for (const key of priority) {
    if (itemSchema.properties[key]) scalars.push(key);
  }

  for (const [key, prop] of Object.entries(itemSchema.properties)) {
    if (scalars.includes(key)) continue;
    const t = getSchemaType(prop);
    if (['string', 'integer', 'number', 'boolean'].includes(t) && !prop.readOnly) {
      scalars.push(key);
    }
    if (scalars.length >= 5) break;
  }

  return scalars.slice(0, 5);
}

interface CommandGenParams {
  className: string;
  section: string;
  action: string;
  endpoint: Endpoint;
  pathParams: Parameter[];
  queryParams: Parameter[];
  bodyFields: BodyField[];
  isList: boolean;
  hasPagination: boolean;
  isRedirect: boolean;
  isBinaryResponse: boolean;
  isDelete: boolean;
  hasBinaryField: boolean;
  requiresAuth: boolean;
  scope: string | null;
  plan: string | null;
  summary: string;
  defaultColumns: string[];
  stdinField?: BodyField;
}

/**
 * Поля `meta` в ответе метода с одним объектом в `data`. stdout печатает только
 * `data`, как у остальных команд, а непустой список из такого поля уходит
 * предупреждением в stderr. Поле `meta`, которого здесь нет, останавливает
 * генерацию: иначе оно молча пропадёт из вывода.
 */
const META_NOTICES: Record<string, { message: string; hint: string }> = {
  'POST /chats meta.not_found_member_ids': {
    message: 'Не удалось добавить в чат',
    hint: 'Таких сотрудников нет в пространстве, либо они приостановлены или удалены.',
  },
  'POST /chats meta.not_found_group_tag_ids': {
    message: 'Не удалось подключить теги',
    hint: 'Таких тегов нет в пространстве.',
  },
  'GET /company/messages/{id}/history meta.history_is_partial': {
    message: 'История неполная',
    hint: 'Ранние состояния сообщения известны не полностью: оно создано до 22 апреля 2026 года, удалено до 15 августа 2026 года или изменения его файлов нельзя восстановить однозначно.',
  },
  'GET /company/messages/{id}/history meta.truncated': {
    message: 'История обрезана',
    hint: 'Изменений больше 50, в ответ вошли только 50 последних.',
  },
};

function responseMetaNotices(
  endpoint: Endpoint,
): { field: string; kind: 'list' | 'flag'; message: string; hint: string }[] {
  const okResponse = endpoint.responses['200'] || endpoint.responses['201'] || endpoint.responses['202'];
  const schema = okResponse?.content?.['application/json']?.schema;
  if (!schema) return [];
  const meta = resolveAllOf(schema).properties?.meta;
  if (!meta) return [];
  return Object.entries(resolveAllOf(meta).properties ?? {}).map(([field, fieldSchema]) => {
    // Слова — про один метод, поэтому ключ называет его: то же поле у другого
    // метода получит свой текст, а не «в чат».
    const notice = META_NOTICES[`${endpoint.method} ${endpoint.path} meta.${field}`];
    if (!notice) {
      throw new Error(`${endpoint.method} ${endpoint.path}: ответ несёт meta.${field} — добавьте предупреждение в META_NOTICES с ключом «${endpoint.method} ${endpoint.path} meta.${field}»`);
    }
    // Список печатается со значениями, флаг — когда он `true`.
    const type = getSchemaType(fieldSchema);
    if (type !== 'array' && type !== 'boolean') {
      throw new Error(`${endpoint.method} ${endpoint.path}: meta.${field} не массив и не флаг — предупреждение печатает только списки и флаги`);
    }
    return { field, kind: type === 'array' ? 'list' : 'flag', ...notice };
  });
}

/**
 * Заголовок с единственным допустимым значением (`Prefer: return=representation`)
 * — выбор уже сделан, флагом он не становится: команда шлёт его всегда.
 */
function fixedHeadersLine(endpoint: Endpoint): string | undefined {
  const headers: string[] = [];
  for (const param of endpoint.parameters) {
    const only = param.in === 'header' && param.schema.enum?.length === 1 ? param.schema.enum[0] : undefined;
    if (typeof only === 'string') headers.push(`${JSON.stringify(param.name)}: ${JSON.stringify(only)}`);
  }
  return headers.length > 0 ? `      headers: { ${headers.join(', ')} },` : undefined;
}

function secretBodyField(p: CommandGenParams): BodyField | undefined {
  const secrets = p.bodyFields.filter((f) => f.format === 'password');
  if (secrets.length > 1) throw new Error(`${p.endpoint.method} ${p.endpoint.path}: больше одного поля format: password, stdin только один`);
  if (secrets[0] && p.stdinField) throw new Error(`${p.endpoint.method} ${p.endpoint.path}: секрет и текст из stdin в одной команде`);
  if (secrets[0] && (secrets[0].type !== 'string' || !secrets[0].required)) {
    throw new Error(`${p.endpoint.method} ${p.endpoint.path}: поле format: password поддерживается только обязательной строкой`);
  }
  return secrets[0];
}

function generateCommandCode(p: CommandGenParams): string {
  const headersLine = fixedHeadersLine(p.endpoint);
  if (headersLine && p.hasPagination) {
    throw new Error(`${p.endpoint.method} ${p.endpoint.path}: постраничный обход не умеет слать заголовки запроса`);
  }
  // Collect required flags for interactive prompting
  const requiredQueryFlags: { flagName: string; description: string; type: string }[] = [];
  for (const param of p.queryParams) {
    if (p.hasPagination && (param.name === 'cursor' || param.name === 'limit')) continue;
    if (param['x-param-names']) continue;
    if (param.required) {
      requiredQueryFlags.push({
        flagName: toKebabCase(param.name),
        description: absoluteLinks(param.description) || param.name,
        type: getOclifFlagType(param.schema),
      });
    }
  }
  const requiredBodyFlags: { flagName: string; description: string; type: string }[] = [];
  const secretField = secretBodyField(p);
  for (const field of p.bodyFields) {
    if (p.hasBinaryField && field.format === 'binary') continue;
    if (field === secretField) continue;
    if (field.required) {
      requiredBodyFlags.push({
        flagName: toKebabCase(field.name),
        description: field.description || field.name,
        type: getOclifFlagType({ type: field.type, enum: field.enum } as Schema),
      });
    }
  }
  const allRequiredFlags = [...requiredQueryFlags, ...requiredBodyFlags];
  const hasRequiredFlags = allRequiredFlags.length > 0;

  const imports: string[] = [
    `import { Args, Flags } from '@oclif/core';`,
    `import { BaseCommand } from '../../base-command.js';`,
  ];

  if (p.isDelete || hasRequiredFlags || secretField) {
    imports.push(`import * as clack from '@clack/prompts';`);
  }
  if (p.hasBinaryField) {
    imports.push(`import * as fs from 'node:fs';`);
    imports.push(`import * as path from 'node:path';`);
  }
  if (p.isRedirect) {
    imports.push(`import { downloadFile } from '../../client.js';`);
    imports.push(`import { formatSize } from '../../utils.js';`);
  }
  if (p.isBinaryResponse) {
    imports.push(`import * as fs from 'node:fs';`);
    imports.push(`import { formatSize } from '../../utils.js';`);
  }
  const nullableFactories = [...new Set(
    p.bodyFields
      .map(nullableFlagFactory)
      .filter((f): f is 'nullableString' | 'nullableInteger' => f !== null),
  )].sort();
  if (nullableFactories.length > 0) {
    imports.push(`import { ${nullableFactories.join(', ')} } from '../../lib/flags.js';`);
  }
  // Build args
  const argsCode = p.pathParams.map((param) => {
    const argName = param.name.replace(/[{}]/g, '');
    let desc = absoluteLinks(param.description) || 'ID';
    // Add related list command hint for ID args
    if (argName === 'id') {
      const relatedCmd = ENTITY_HINTS[p.section];
      if (relatedCmd) desc += ` (${relatedCmd})`;
    } else if (argName.endsWith('_id')) {
      const entityKey = argName.replace(/_id$/, '') + 's';
      if (ENTITY_HINTS[entityKey]) desc += ` (${ENTITY_HINTS[entityKey]})`;
    }
    return `    ${argName}: Args.${getOclifArgType(param.schema)}({
      description: ${JSON.stringify(desc)},
      required: true,
    }),`;
  });

  // For list commands with a single required ID query param, add it as an optional positional arg
  // e.g., `pachca messages list 36988817` as a shortcut for `--chat-id=36988817`
  let shortcutArg: { paramName: string; flagName: string; argType: string } | null = null;
  if (p.isList && requiredQueryFlags.length === 1 && requiredQueryFlags[0].flagName.endsWith('-id')) {
    const param = p.queryParams.find((q) => q.required && toKebabCase(q.name) === requiredQueryFlags[0].flagName);
    if (param) {
      shortcutArg = {
        paramName: param.name,
        flagName: requiredQueryFlags[0].flagName,
        argType: getOclifArgType(param.schema),
      };
      argsCode.push(`    ${param.name}: Args.${shortcutArg.argType}({
      description: ${JSON.stringify(absoluteLinks(param.description) || param.name)},
      required: false,
    }),`);
    }
  }

  // Build flags for query params
  const queryFlagLines: string[] = [];
  for (const param of p.queryParams) {
    // Skip native cursor/limit — replaced by CLI pagination flags
    if (p.hasPagination && (param.name === 'cursor' || param.name === 'limit')) continue;

    // Handle x-param-names (composite params like sort[{field}])
    if (param['x-param-names']) {
      const subs = param['x-param-names'] as { name: string; description?: string }[];
      const fields = subs.map((s) => {
        const field = s.name.replace(/.*\[/, '').replace(']', '');
        return { field, kebab: toKebabCase(field), description: s.description || field };
      });
      const sortOptions = fields.map((f) => f.kebab);
      const sortDescParts = fields.map((f) => `${f.kebab} — ${f.description.toLowerCase()}`);
      const enumValues = param.schema?.enum || (param.schema?.allOf?.[0] as Schema | undefined)?.enum || [];
      queryFlagLines.push(`    sort: Flags.string({
      description: ${JSON.stringify(`Поле сортировки (${sortDescParts.join(', ')})`)},
      options: ${JSON.stringify(sortOptions)},
    }),`);
      queryFlagLines.push(`    order: Flags.string({
      description: "Порядок сортировки",
      options: ${JSON.stringify(enumValues.length > 0 ? enumValues : ['asc', 'desc'])},
    }),`);
      continue;
    }

    const flagName = toKebabCase(param.name);
    // Resolve allOf to get enum/type/default from $ref schemas (e.g., SortOrder, ChatSortField)
    const resolvedParamSchema = resolveAllOf(param.schema);
    const flagType = getOclifFlagType(resolvedParamSchema);
    const extras: string[] = [];
    if (resolvedParamSchema.enum) extras.push(`      options: ${JSON.stringify(resolvedParamSchema.enum)},`);
    if (resolvedParamSchema.default !== undefined) extras.push(`      default: ${JSON.stringify(resolvedParamSchema.default)},`);
    if (flagType === 'boolean') extras.push(`      allowNo: true,`);
    const extrasStr = extras.length > 0 ? '\n' + extras.join('\n') : '';
    const arrayHint = resolvedParamSchema.type === 'array' ? ' (через запятую)' : '';
    queryFlagLines.push(`    '${flagName}': Flags.${flagType}({
      description: ${JSON.stringify(absoluteLinks(param.description) || param.name)}${arrayHint ? ` + ${JSON.stringify(arrayHint)}` : ''},${extrasStr}
    }),`);
  }

  // Add pagination flags for list commands
  if (p.hasPagination) {
    queryFlagLines.push(`    limit: Flags.integer({
      description: 'Количество результатов на страницу',
    }),`);
    queryFlagLines.push(`    cursor: Flags.string({
      description: 'Курсор для следующей страницы',
    }),`);
    queryFlagLines.push(`    all: Flags.boolean({
      description: 'Загрузить все страницы автоматически',
      default: false,
    }),`);
  }

  // Add external URL flag for endpoints that send requests to a dynamic URL
  if (p.endpoint.externalUrl) {
    const externalFlagName = toKebabCase(p.endpoint.externalUrl);
    queryFlagLines.push(`    '${externalFlagName}': Flags.string({
      description: 'URL для отправки запроса (получается из ответа POST /uploads)',
      required: true,
    }),`);
  }

  // Build flags for body fields
  const bodyFlagLines: string[] = [];
  for (const field of p.bodyFields) {
    if (p.hasBinaryField && field.format === 'binary') {
      bodyFlagLines.push(`    file: Flags.string({
      description: ${JSON.stringify(field.description || 'File path')},
    }),`);
      continue;
    }
    if (field === secretField) continue;

    const flagName = toKebabCase(field.name);
    const flagType = getOclifFlagType({ type: field.type, enum: field.enum } as Schema);
    const maxLenComment = field.maxLength ? ` (макс. ${field.maxLength} символов)` : '';
    // Add related command hint for entity ID fields
    let entityHint = '';
    if (field.name === 'entity_id') {
      // Polymorphic: can reference chats or users
      entityHint = ` (${ENTITY_HINTS['chats']} | ${ENTITY_HINTS['users']})`;
    } else if (field.name.endsWith('_id') || field.name.endsWith('Id')) {
      const entityKey = field.name.replace(/_id$|Id$/, '').replace(/_/g, '');
      // Try to match plural form
      const plural = entityKey + 's';
      if (ENTITY_HINTS[plural]) {
        entityHint = ` (${ENTITY_HINTS[plural]})`;
      }
    }
    // A nullable field takes the literal `null` and sends JSON null. Where the spec
    // says what `null` does, the help also shows how to spell it on the command line.
    const nullableFactory = nullableFlagFactory(field);
    const baseDescription = field.description || field.name;
    const description = nullableFactory && baseDescription.includes('`null`')
      ? appendSentence(baseDescription, `Чтобы передать null, укажите \`--${flagName} null\`.`)
      : baseDescription;
    const bodyExtras: string[] = [];
    if (field.enum) {
      const options = nullableFactory ? [...field.enum, 'null'] : field.enum;
      bodyExtras.push(`      options: ${JSON.stringify(options)},`);
    }
    if (flagType === 'boolean') bodyExtras.push(`      allowNo: true,`);
    const bodyExtrasStr = bodyExtras.length > 0 ? '\n' + bodyExtras.join('\n') : '';
    bodyFlagLines.push(`    '${flagName}': ${nullableFactory ?? `Flags.${flagType}`}({
      description: ${JSON.stringify(description + maxLenComment + entityHint)},${bodyExtrasStr}
    }),`);
  }

  // Add --force for DELETE commands
  if (p.isDelete) {
    bodyFlagLines.push(`    force: Flags.boolean({
      description: 'Пропустить подтверждение',
      default: false,
    }),`);
  }

  // Add --save for redirect commands
  if (p.isRedirect) {
    bodyFlagLines.push(`    save: Flags.string({
      description: 'Путь для сохранения файла',
    }),`);
  }

  // Ответ телом файла: сохраняем на диск, печатать его в терминал бессмысленно
  if (p.isBinaryResponse) {
    bodyFlagLines.push(`    save: Flags.string({
      description: 'Путь для сохранения файла',
      required: true,
    }),`);
  }

  // Build run() body
  const runBodyLines: string[] = [];

  // Parse args and flags
  runBodyLines.push(`    const { args, flags } = await this.parse(${p.className});`);
  runBodyLines.push(`    this.parsedFlags = flags;`);

  // Populate flag from positional arg shortcut (e.g., `messages list 123` → --chat-id=123)
  if (shortcutArg) {
    runBodyLines.push('');
    runBodyLines.push(`    if (args.${shortcutArg.paramName} !== undefined && (flags as Record<string, unknown>)['${shortcutArg.flagName}'] === undefined) {`);
    runBodyLines.push(`      (flags as Record<string, unknown>)['${shortcutArg.flagName}'] = args.${shortcutArg.paramName};`);
    runBodyLines.push(`    }`);
  }

  // Stdin support for text fields
  if (p.stdinField) {
    const flagName = toKebabCase(p.stdinField.name);
    runBodyLines.push('');
    runBodyLines.push(`    // Read from stdin if --${flagName} not provided and stdin is not TTY`);
    runBodyLines.push(`    if (!flags['${flagName}'] && !process.stdin.isTTY) {`);
    runBodyLines.push(`      const chunks: Buffer[] = [];`);
    runBodyLines.push(`      for await (const chunk of process.stdin) {`);
    runBodyLines.push(`        chunks.push(chunk as Buffer);`);
    runBodyLines.push(`      }`);
    // An empty pipe (a script or an agent with nothing on stdin) sets nothing, so the
    // field stays out of the body: `drafts update --parent-message-id null` must not
    // also send an empty text.
    runBodyLines.push(`      const piped = Buffer.concat(chunks).toString('utf-8').trimEnd();`);
    runBodyLines.push(`      if (piped) flags['${flagName}'] = piped;`);
    runBodyLines.push(`    }`);
  }

  // Секрет (`format: password`) флагом не бывает, иначе он остаётся в истории оболочки и списке процессов:
  // значение из stdin или скрытым вводом в терминале.
  if (secretField) {
    const label = JSON.stringify(secretField.description || secretField.name);
    runBodyLines.push('');
    runBodyLines.push(`    let secret = '';`);
    runBodyLines.push(`    if (!process.stdin.isTTY) {`);
    runBodyLines.push(`      const chunks: Buffer[] = [];`);
    runBodyLines.push(`      for await (const chunk of process.stdin) chunks.push(chunk as Buffer);`);
    runBodyLines.push(`      secret = Buffer.concat(chunks).toString('utf-8').replace(/\\r?\\n$/, '');`);
    runBodyLines.push(`    } else if (this.isInteractive()) {`);
    runBodyLines.push(`      const value = await clack.password({ message: ${label} });`);
    runBodyLines.push(`      if (clack.isCancel(value)) { process.stderr.write('Отменено.\\n'); this.exit(0); }`);
    runBodyLines.push(`      secret = value;`);
    runBodyLines.push(`    }`);
    runBodyLines.push(`    if (!secret) {`);
    runBodyLines.push(`      this.validationError(`);
    runBodyLines.push(`        [{ message: ${JSON.stringify('Значение не передано')}, flag: ${JSON.stringify(secretField.name)} }],`);
    runBodyLines.push(`        { hint: ${JSON.stringify(`Передайте его через stdin: printf '%s' "$VALUE" | pachca ${p.section} ${p.action}${p.pathParams.map((a) => ` <${a.name}>`).join('')}`)} },`);
    runBodyLines.push(`      );`);
    runBodyLines.push(`    }`);
  }

  // Interactive prompts for missing required flags
  if (hasRequiredFlags) {
    runBodyLines.push('');
    // Build list of required flags to check
    const flagChecks = allRequiredFlags.map((f) => `      { flag: '${f.flagName}', label: ${JSON.stringify(f.description)}, type: '${f.type}' },`);
    runBodyLines.push(`    const missingRequired: { flag: string; label: string; type: string }[] = [`);
    runBodyLines.push(...flagChecks);
    runBodyLines.push(`    ].filter((f) => (flags as Record<string, unknown>)[f.flag] === undefined || (flags as Record<string, unknown>)[f.flag] === null);`);
    runBodyLines.push('');
    runBodyLines.push(`    if (missingRequired.length > 0) {`);
    runBodyLines.push(`      if (this.isInteractive()) {`);
    runBodyLines.push(`        for (const field of missingRequired) {`);
    runBodyLines.push(`          const value = await clack.text({ message: field.label, validate: (v) => v.length === 0 ? 'Обязательное поле' : undefined });`);
    runBodyLines.push(`          if (clack.isCancel(value)) { process.stderr.write('Отменено.\\n'); this.exit(0); }`);
    runBodyLines.push(`          if (field.type === 'integer') { (flags as Record<string, unknown>)[field.flag] = Number.parseInt(value, 10); }`);
    runBodyLines.push(`          else if (field.type === 'boolean') { (flags as Record<string, unknown>)[field.flag] = value === 'true'; }`);
    runBodyLines.push(`          else { (flags as Record<string, unknown>)[field.flag] = value; }`);
    runBodyLines.push(`        }`);
    runBodyLines.push(`      } else {`);
    const requiredFlagsList = allRequiredFlags
      .map((f) => `--${f.flagName} <${f.type}>`)
      .join(', ');
    const hintStr = `Обязательные: ${requiredFlagsList}. pachca introspect ${p.section} ${p.action}`;
    runBodyLines.push(`        this.validationError(`);
    runBodyLines.push(`          missingRequired.map((f) => ({ message: \`Обязательный флаг --\${f.flag} не передан\`, flag: f.flag })),`);
    runBodyLines.push(`          { hint: ${JSON.stringify(hintStr)} },`);
    runBodyLines.push(`        );`);
    runBodyLines.push(`      }`);
    runBodyLines.push(`    }`);
  }

  // Validation (batched)
  const validations: string[] = [];
  for (const field of p.bodyFields) {
    const flagName = toKebabCase(field.name);
    if (field.maxLength) {
      validations.push(`    if (flags['${flagName}'] && String(flags['${flagName}']).length > ${field.maxLength}) {
      validationErrors.push({ message: \`--${flagName}: максимум ${field.maxLength} символов (передано: \${String(flags['${flagName}']).length})\`, flag: '${flagName}' });
    }`);
    }
    if (field.enum) {
      validations.push(`    if (flags['${flagName}'] && !${JSON.stringify(field.enum)}.includes(flags['${flagName}'])) {
      validationErrors.push({ message: \`--${flagName}: допустимые значения — ${field.enum.map((e) => `"${e}"`).join(', ')}\`, flag: '${flagName}' });
    }`);
    }
  }
  if (validations.length > 0) {
    runBodyLines.push('');
    runBodyLines.push(`    const validationErrors: { message: string; flag: string }[] = [];`);
    runBodyLines.push(...validations);
    runBodyLines.push(`    if (validationErrors.length > 0) {`);
    runBodyLines.push(`      this.validationError(validationErrors);`);
    runBodyLines.push(`    }`);
  }

  // DELETE confirmation
  if (p.isDelete) {
    runBodyLines.push('');
    runBodyLines.push(`    if (!flags.force) {`);
    runBodyLines.push(`      if (!this.isInteractive()) {`);
    const deleteArgs = p.pathParams.map((pp) => `<${pp.name}>`).join(' ');
    const deleteHint = `pachca ${p.section} ${p.action} ${deleteArgs} --force`;
    runBodyLines.push(`        this.validationError(`);
    runBodyLines.push(`          [{ message: 'Деструктивная операция требует флага --force', flag: 'force' }],`);
    runBodyLines.push(`          { type: 'PACHCA_DESTRUCTIVE_OP_ERROR', hint: ${JSON.stringify(deleteHint)} },`);
    runBodyLines.push(`        );`);
    runBodyLines.push(`      }`);
    runBodyLines.push(`      const confirm = await clack.confirm({ message: 'Вы уверены?' });`);
    runBodyLines.push(`      if (clack.isCancel(confirm) || !confirm) {`);
    runBodyLines.push(`        process.stderr.write('Отменено.\\n');`);
    runBodyLines.push(`        this.exit(0);`);
    runBodyLines.push(`      }`);
    runBodyLines.push(`    }`);
  }

  // Build request path with path params
  let apiPath = `'${p.endpoint.path}'`;
  if (p.endpoint.externalUrl) {
    // External URL endpoints use a dynamic URL from a flag instead of base URL + path
    const externalFlagName = toKebabCase(p.endpoint.externalUrl);
    apiPath = `flags['${externalFlagName}']!`;
  } else if (p.pathParams.length > 0) {
    apiPath = '`' + p.endpoint.path.replace(/\{(\w+)\}/g, '${args.$1}') + '`';
  }

  // Build query object
  const queryEntries: string[] = [];
  for (const param of p.queryParams) {
    if (p.hasPagination && (param.name === 'cursor' || param.name === 'limit')) continue;
    if (param['x-param-names']) {
      // Map --sort <field> --order <dir> → sort[<field>]=<dir>
      queryEntries.push(`      ...(flags.sort ? { [\`sort[\${flags.sort.replace(/-/g, '_')}]\`]: flags.order || 'desc' } : {}),`);
      continue;
    }
    const flagName = toKebabCase(param.name);
    // Resolve before asking — an array behind `allOf` or a `['array','null']`
    // tuple has no literal `type: 'array'`, and would silently be sent as the
    // raw comma string. This matches how the flag's help text is derived above.
    const isArrayParam = getSchemaType(resolveAllOf(param.schema)) === 'array';
    const flagRef = flagName !== param.name ? `flags['${flagName}']` : `flags['${param.name}']`;
    const value = isArrayParam ? `${flagRef}?.split(',')` : flagRef;
    // A list travels as the spec declares it (`x-query-array`): `brackets` is the
    // `name[]` key, each value its own pair. A list without the declaration has
    // no form the API reads, so the build stops rather than guess one.
    if (isArrayParam && param['x-query-array'] !== 'brackets') {
      throw new Error(`${p.endpoint.method} ${p.endpoint.path}: query list ${param.name} has no x-query-array`);
    }
    const wireName = isArrayParam ? `${param.name}[]` : param.name;
    const key = isArrayParam || flagName !== param.name ? `'${wireName}'` : wireName;
    queryEntries.push(`      ${key}: ${value},`);
  }
  if (p.hasPagination) {
    queryEntries.push(`      limit: flags.limit,`);
    queryEntries.push(`      cursor: flags.cursor,`);
  }

  // Build request body object
  const wrapperEntries: string[] = [];
  const siblingEntries: string[] = [];
  const jsonContent = p.endpoint.requestBody?.content['application/json'];
  const wrapperKey = jsonContent ? getWrapperKey(jsonContent.schema) : null;

  for (const field of p.bodyFields) {
    if (field.format === 'binary') continue;
    const flagName = toKebabCase(field.name);
    let entry: string;
    if (field === secretField) {
      entry = `      ${field.name}: secret,`;
    }
    // Parse JSON array/object flags
    else if (field.type === 'array' || field.type === 'object') {
      entry = `      ${field.name}: flags['${flagName}'] ? this.parseJSON(flags['${flagName}'], '${flagName}') : undefined,`;
    } else {
      entry = `      ${field.name}: flags['${flagName}'],`;
    }

    if (wrapperKey && field.isSibling) {
      siblingEntries.push(entry);
    } else {
      wrapperEntries.push(entry);
    }
  }

  // Handle pagination (--all)
  if (p.hasPagination) {
    runBodyLines.push('');
    runBodyLines.push(`    if (flags.all) {`);
    runBodyLines.push(`      // Auto-pagination`);
    runBodyLines.push(`      const allData: unknown[] = [];`);
    runBodyLines.push(`      let nextCursor: string | undefined = undefined;`);
    runBodyLines.push(`      let pages = 0;`);
    runBodyLines.push(`      const seenCursors = new Set<string>();`);
    runBodyLines.push(`      let total: unknown;`);
    runBodyLines.push('');
    runBodyLines.push(`      while (pages < 500) {`);
    runBodyLines.push(`        const query: Record<string, string | number | boolean | string[] | undefined> = {`);
    for (const entry of queryEntries) {
      if (!entry.includes('cursor:')) runBodyLines.push(`  ${entry}`);
    }
    runBodyLines.push(`          cursor: nextCursor,`);
    runBodyLines.push(`        };`);
    runBodyLines.push(`        const response = await this.apiRequest({ method: '${p.endpoint.method}', path: ${apiPath}, query });`);
    runBodyLines.push(`        const body = response.data as Record<string, unknown>;`);
    runBodyLines.push(`        const items = body.data as unknown[];`);
    runBodyLines.push(`        if (items) allData.push(...items);`);
    runBodyLines.push(`        const meta = body.meta as Record<string, unknown> | undefined;`);
    runBodyLines.push(`        const paginate = meta?.paginate as Record<string, unknown> | undefined;`);
    runBodyLines.push(`        nextCursor = paginate?.next_page as string | undefined;`);
    runBodyLines.push(`        pages++;`);
    runBodyLines.push(`        // Условие конца: has_next === false, а в ответе без has_next — пустой data`);
    runBodyLines.push(`        const hasNext = paginate?.has_next;`);
    runBodyLines.push(`        if (typeof hasNext === 'boolean') {`);
    runBodyLines.push(`          if (!hasNext) break;`);
    runBodyLines.push(`        } else if (!items || items.length === 0) {`);
    runBodyLines.push(`          break;`);
    runBodyLines.push(`        }`);
    runBodyLines.push('');
    runBodyLines.push(`        if (process.stderr.isTTY) {`);
    runBodyLines.push(`          // total лежит в meta у методов поиска. Берём его с первой страницы: при поиске сообщений по дате следующие страницы считают только остаток`);
    runBodyLines.push(`          total ??= meta?.total;`);
    runBodyLines.push(`          const progress = total ? \`\${allData.length} / \${total}\` : String(allData.length);`);
    runBodyLines.push(`          process.stderr.write(\`\\r  Загружено: \${progress}...\`);`);
    runBodyLines.push(`        }`);
    runBodyLines.push('');
    runBodyLines.push(`        if (!nextCursor) break;`);
    runBodyLines.push(`        if (seenCursors.has(nextCursor)) {`);
    runBodyLines.push(`          process.stderr.write('\\n⚠ Обнаружен цикл пагинации, остановка.\\n');`);
    runBodyLines.push(`          break;`);
    runBodyLines.push(`        }`);
    runBodyLines.push(`        seenCursors.add(nextCursor);`);
    runBodyLines.push(`      }`);
    runBodyLines.push('');
    runBodyLines.push(`      if (pages >= 500) {`);
    runBodyLines.push(`        process.stderr.write('\\n⚠ Достигнут лимит 500 страниц.\\n');`);
    runBodyLines.push(`      }`);
    runBodyLines.push(`      if (process.stderr.isTTY) process.stderr.write('\\n');`);
    runBodyLines.push(`      this.output(allData);`);
    runBodyLines.push(`      return;`);
    runBodyLines.push(`    }`);
  }

  // Build the request
  runBodyLines.push('');

  if (p.hasBinaryField) {
    // Multipart upload
    const binaryField = p.bodyFields.find((f) => f.format === 'binary');
    runBodyLines.push(`    let formData: FormData | undefined;`);
    runBodyLines.push(`    if (flags.file) {`);
    runBodyLines.push(`      formData = new FormData();`);
    // Text fields FIRST, binary LAST. An S3 POST policy ignores every field
    // that follows the file part, so putting the file first drops `policy`,
    // `x-amz-*` and `key` and the upload 403s. Mirrors the hand-written
    // `upload.ts`, which has always had this order.
    for (const field of p.bodyFields) {
      if (field.format === 'binary') continue;
      const flagName = toKebabCase(field.name);
      const wireName = MULTIPART_WIRE_NAMES[field.name] || field.name;
      runBodyLines.push(`      if (flags['${flagName}']) formData.append('${wireName}', String(flags['${flagName}']));`);
    }
    runBodyLines.push(`      if (flags.file === '-') {`);
    runBodyLines.push(`        const chunks: Buffer[] = [];`);
    runBodyLines.push(`        for await (const chunk of process.stdin) chunks.push(chunk as Buffer);`);
    runBodyLines.push(`        const blob = new Blob([Buffer.concat(chunks)]);`);
    runBodyLines.push(`        formData.append('${binaryField?.name || 'file'}', blob, 'stdin');`);
    runBodyLines.push(`      } else {`);
    runBodyLines.push(`        const blob = new Blob([fs.readFileSync(flags.file)]);`);
    runBodyLines.push(`        formData.append('${binaryField?.name || 'file'}', blob, path.basename(flags.file));`);
    runBodyLines.push(`      }`);
    runBodyLines.push(`    }`);
    runBodyLines.push('');
    runBodyLines.push(`    const { data } = await this.apiRequest({`);
    runBodyLines.push(`      method: '${p.endpoint.method}',`);
    runBodyLines.push(`      path: ${apiPath},`);
    if (queryEntries.length > 0) {
      runBodyLines.push(`      query: {`);
      runBodyLines.push(...queryEntries);
      runBodyLines.push(`      },`);
    }
    runBodyLines.push(`      formData,`);
    if (headersLine) runBodyLines.push(headersLine);
    if (p.endpoint.externalUrl) {
      runBodyLines.push(`      noAuth: true,`);
    }
    runBodyLines.push(`    });`);
  } else if (wrapperEntries.length > 0 || siblingEntries.length > 0) {
    let bodyObj: string;
    if (wrapperKey) {
      if (siblingEntries.length > 0) {
        bodyObj = `{\n      ${wrapperKey}: {\n${wrapperEntries.join('\n')}\n      },\n${siblingEntries.join('\n')}\n    }`;
      } else {
        bodyObj = `{ ${wrapperKey}: {\n${wrapperEntries.join('\n')}\n    } }`;
      }
    } else {
      bodyObj = `{\n${wrapperEntries.join('\n')}\n    }`;
    }

    // Clean undefined fields
    runBodyLines.push(`    const body: Record<string, unknown> = ${bodyObj};`);
    runBodyLines.push(`    // Clean undefined fields`);
    if (wrapperKey) {
      runBodyLines.push(`    const inner = body['${wrapperKey}'] as Record<string, unknown>;`);
      runBodyLines.push(`    for (const [k, v] of Object.entries(inner)) { if (v === undefined) delete inner[k]; }`);
      if (siblingEntries.length > 0) {
        runBodyLines.push(`    for (const [k, v] of Object.entries(body)) { if (k !== '${wrapperKey}' && v === undefined) delete body[k]; }`);
      }
    } else {
      runBodyLines.push(`    for (const [k, v] of Object.entries(body)) { if (v === undefined) delete body[k]; }`);
    }

    // Empty body warning for update commands
    if (p.endpoint.method === 'PUT' || p.endpoint.method === 'PATCH') {
      runBodyLines.push('');
      if (wrapperKey && siblingEntries.length > 0) {
        // Обновление может прийти одними полями рядом с обёрткой (`bots update --oauth-client`),
        // пустым считается только запрос, где кроме пустой обёртки ничего нет.
        runBodyLines.push(`    if (Object.keys(inner).length === 0 && Object.keys(body).length === 1) {`);
      } else if (wrapperKey) {
        runBodyLines.push(`    if (Object.keys(inner).length === 0) {`);
      } else {
        runBodyLines.push(`    if (Object.keys(body).length === 0) {`);
      }
      runBodyLines.push(`      this.validationError(`);
      runBodyLines.push(`        [{ message: 'Не указаны поля для обновления' }],`);
      runBodyLines.push(`        { type: 'PACHCA_USAGE_ERROR' },`);
      runBodyLines.push(`      );`);
      runBodyLines.push(`    }`);
    }

    runBodyLines.push('');
    runBodyLines.push(`    const { data } = await this.apiRequest({`);
    runBodyLines.push(`      method: '${p.endpoint.method}',`);
    runBodyLines.push(`      path: ${apiPath},`);
    runBodyLines.push(`      body,`);
    if (headersLine) runBodyLines.push(headersLine);
    if (queryEntries.length > 0) {
      runBodyLines.push(`      query: {`);
      runBodyLines.push(...queryEntries);
      runBodyLines.push(`      },`);
    }
    runBodyLines.push(`    });`);
  } else {
    runBodyLines.push(`    const { data } = await this.apiRequest({`);
    runBodyLines.push(`      method: '${p.endpoint.method}',`);
    runBodyLines.push(`      path: ${apiPath},`);
    if (queryEntries.length > 0) {
      runBodyLines.push(`      query: {`);
      runBodyLines.push(...queryEntries);
      runBodyLines.push(`      },`);
    }
    if (p.isRedirect) {
      runBodyLines.push(`      isRedirect: true,`);
    }
    if (p.isBinaryResponse) {
      runBodyLines.push(`      isBinary: true,`);
    }
    if (headersLine) runBodyLines.push(headersLine);
    runBodyLines.push(`    });`);
  }

  // Handle redirect response
  if (p.isRedirect) {
    runBodyLines.push('');
    runBodyLines.push(`    const redirectUrl = (data as Record<string, unknown>)?.url as string;`);
    runBodyLines.push(`    if (redirectUrl && flags.save) {`);
    runBodyLines.push(`      const result = await downloadFile(redirectUrl, flags.save);`);
    runBodyLines.push(`      this.success(\`Сохранено: \${flags.save} (\${formatSize(result.size)})\`);`);
    runBodyLines.push(`      return;`);
    runBodyLines.push(`    }`);
  }

  // Ответ телом файла — пишем на диск и выходим
  if (p.isBinaryResponse) {
    runBodyLines.push('');
    runBodyLines.push(`    const fileBody = Buffer.isBuffer(data) ? data : Buffer.from(String(data ?? ''));`);
    runBodyLines.push(`    fs.writeFileSync(flags.save, fileBody);`);
    runBodyLines.push(`    this.success(\`Сохранено: \${flags.save} (\${formatSize(fileBody.length)})\`);`);
  }

  // Unwrap response data
  runBodyLines.push('');
  // `data` is null for 204 / empty-body responses (see client.ts). Guard the
  // cast: an S3 direct upload answers 204, and reading `.data` off null threw
  // a TypeError on every successful upload.
  if (p.isBinaryResponse) {
    // тело уже записано на диск выше — печатать нечего
  } else if (p.isList) {
    runBodyLines.push(`    const responseBody = (data ?? {}) as Record<string, unknown>;`);
    runBodyLines.push(`    const items = responseBody.data ?? responseBody;`);
    runBodyLines.push(`    this.output(items);`);
  } else if (p.endpoint.method === 'DELETE') {
    runBodyLines.push(`    this.success('Удалено');`);
  } else {
    runBodyLines.push(`    const responseBody = (data ?? {}) as Record<string, unknown>;`);
    runBodyLines.push(`    const result = responseBody.data ?? responseBody;`);
    runBodyLines.push(`    this.output(result);`);
    for (const n of responseMetaNotices(p.endpoint)) {
      const warn = n.kind === 'list' ? 'warnMetaList' : 'warnMetaFlag';
      runBodyLines.push(`    this.${warn}(responseBody.meta, ${JSON.stringify(n.field)}, ${JSON.stringify(n.message)}, ${JSON.stringify(n.hint)});`);
    }
  }

  // Put it all together
  const allFlags = [...queryFlagLines, ...bodyFlagLines];

  const staticMeta: string[] = [];
  const hiddenAliases = HIDDEN_COMMAND_ALIASES[`${p.endpoint.method} ${p.endpoint.path}`];
  if (hiddenAliases?.length) {
    staticMeta.push(`  static override hiddenAliases = ${JSON.stringify(hiddenAliases)};`);
  }
  if (p.scope) staticMeta.push(`  static scope = ${JSON.stringify(p.scope)};`);
  if (p.plan) staticMeta.push(`  static plan = ${JSON.stringify(p.plan)};`);
  staticMeta.push(`  static apiMethod = ${JSON.stringify(p.endpoint.method)};`);
  staticMeta.push(`  static apiPath = ${JSON.stringify(p.endpoint.path)};`);
  if (p.defaultColumns.length > 0) staticMeta.push(`  static defaultColumns = ${JSON.stringify(p.defaultColumns)};`);
  if (allRequiredFlags.length > 0) {
    staticMeta.push(`  static requiredFlags = ${JSON.stringify(allRequiredFlags.map((f) => f.flagName))};`);
  }

  return `// Auto-generated from openapi.yaml — DO NOT EDIT
${imports.join('\n')}

export default class ${p.className} extends BaseCommand {
  static override summary = ${JSON.stringify(p.summary)};
  static override description = ${JSON.stringify(helpDescription(p.endpoint, p.summary))};
${staticMeta.join('\n')}

  static override args = {
${argsCode.join('\n')}
  };

  static override flags = {
    ...BaseCommand.baseFlags,
${allFlags.join('\n')}
  };

  async run(): Promise<void> {
${runBodyLines.join('\n')}
  }
}
`;
}

export function getWrapperKey(schema: Schema): string | null {
  return pickWrapperKey(resolveAllOf(schema));
}

// Тело запроса в API Пачки — это объект-обёртка (`{ message: {...} }`), поля которой
// становятся флагами команды. Остальные свойства верхнего уровня остаются siblings:
// скаляры — обычными флагами, объекты — JSON-флагами. Обёрткой считаем самое «крупное»
// вложенное свойство, чтобы появление второго объекта рядом не отменяло разворачивание.
function pickWrapperKey(resolved: Schema): string | null {
  if (!resolved.properties) return null;
  const properties = resolved.properties;
  const sizeOf = (key: string): number => {
    const inner = resolveAllOf(properties[key]);
    return inner.properties ? Object.keys(inner.properties).length : 0;
  };
  const objectKeys = Object.keys(properties).filter((k) => sizeOf(k) > 0);
  if (objectKeys.length === 0) return null;
  return objectKeys.reduce((best, key) => (sizeOf(key) > sizeOf(best) ? key : best));
}

function getOclifArgType(schema: Schema): string {
  const t = getSchemaType(schema);
  if (t === 'integer' || t === 'number') return 'integer';
  return 'string';
}

function getOclifFlagType(schema: Schema): string {
  const t = getSchemaType(schema);
  if (t === 'integer' || t === 'number') return 'integer';
  if (t === 'boolean') return 'boolean';
  return 'string';
}

function toPascalCase(str: string): string {
  return str
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('');
}

// ----- Alternative Data Generation -----

async function generateAlternativesData(commands: GeneratedCommand[]): Promise<void> {
  const alternatives: Record<string, string> = {};

  for (const cmd of commands) {
    const commandId = `${cmd.section}:${cmd.action}`;
    alternatives[commandId] = cmd.summary;
  }

  fs.writeFileSync(
    path.join(DATA_DIR, 'alternatives.json'),
    JSON.stringify(alternatives, null, 2),
  );
}

// ----- C1: Endpoint Index (self-documenting `pachca api`) -----

/**
 * Emit src/data/endpoints.json — a compact, machine-readable index of every
 * API endpoint. Heavy logic (parse, $ref resolution, markdown, examples,
 * curl, equivalent typed command) is REUSED from the apps/docs generators;
 * the CLI runtime only reads this JSON (no YAML parser in the bundle).
 *
 * Uses the docs parser (apps/docs/lib/openapi/parser.ts) because its
 * $ref-resolved `Endpoint` is the exact input shape generateEndpointMarkdown /
 * generateCLI expect — not the build-only parser used for command codegen.
 */
async function generateEndpointsData(): Promise<void> {
  try {
    const { parseOpenAPI: parseDocsOpenAPI } = await import(
      '../../../apps/docs/lib/openapi/parser.js'
    );
    const { generateEndpointMarkdown, schemaToMarkdown } = await import(
      '../../../apps/docs/lib/markdown-generator.js'
    );
    const { generateCLI } = await import('../../../apps/docs/lib/code-generators/cli.js');
    const { generateCurl } = await import('../../../apps/docs/lib/code-generators/curl.js');

    const SITE_URL = 'https://dev.pachca.com';
    const api = await parseDocsOpenAPI();

    const entries = api.endpoints.map((ep: Endpoint) => {
      const url = generateUrlFromOperation(ep); // /api/<section>/<action>
      const segments = url.split('/');
      const section = segments[2] ?? '';
      const action = segments[3] ?? '';
      // Шаг OAuth команды не имеет: его делают библиотеки OAuth, а CLI входит через `auth login`.
      const command = ep.oauthFlow ? '' : `pachca ${section} ${action}`.trim();
      const docLink = `${SITE_URL}${url}`;

      const req = (ep.requirements ?? {}) as { scope?: string; plan?: string; auth?: boolean };
      const scope = req.scope ?? null;
      const plan = req.plan ?? null;
      const auth = req.auth !== false;
      const summary = ep.summary || generateTitle(ep) || `${ep.method} ${ep.path}`;
      const paginated = ep.paginated ?? false;

      const docs = generateEndpointMarkdown(ep);
      const equivalentCmd = ep.oauthFlow ? '' : generateCLI(ep);
      const curlExample = ep.oauthFlow ? generateCurl(ep) : '';
      const describe = buildDescribe(ep, {
        summary, scope, plan, auth, paginated, command, docLink, equivalentCmd, curlExample, schemaToMarkdown,
      });

      const spec = {
        method: ep.method,
        path: ep.path,
        summary: ep.summary,
        description: ep.description,
        parameters: ep.parameters,
        requestBody: ep.requestBody,
        responses: ep.responses,
        requirements: ep.requirements,
        paginated,
      };

      return {
        method: ep.method, path: ep.path, summary, scope, plan, auth, paginated,
        command, docLink, describe, spec, docs,
      };
    });

    // Minified: machine-only index (like a lockfile), ~2 MB pretty → ~1 MB.
    // Loaded lazily at runtime only for `api ls` / `--describe` / `--spec` / `--docs`.
    fs.writeFileSync(
      path.join(DATA_DIR, 'endpoints.json'),
      JSON.stringify(entries),
    );
  } catch (error) {
    // Fail the build: endpoints.json is not in git, so a skipped file is not
    // replaced by a committed copy. `tsc` would then stop on the import in
    // src/commands/api.ts with an unclear TS2307, or a stale local copy would
    // ship unnoticed.
    throw new Error(`endpoints.json not generated: ${(error as Error).message}`, { cause: error });
  }
}

function buildDescribe(
  ep: Endpoint,
  ctx: {
    summary: string;
    scope: string | null;
    plan: string | null;
    auth: boolean;
    paginated: boolean;
    command: string;
    docLink: string;
    equivalentCmd: string;
    curlExample: string;
    schemaToMarkdown: (s: unknown, depth?: number, required?: string[], examples?: boolean) => string;
  },
): string {
  const planNames: Record<string, string> = { corporation: 'Корпорация' };
  let md = `# ${ep.method} ${ep.path} — ${ctx.summary}\n\n`;
  if (!ctx.auth) md += `> Авторизация не требуется\n\n`;
  if (ctx.scope) md += `> **Скоуп:** \`${ctx.scope}\`\n\n`;
  if (ctx.plan) md += `> **Тариф:** ${planNames[ctx.plan] ?? ctx.plan}\n\n`;
  if (ctx.paginated) md += `> Пагинация: добавьте \`--all\` для автоматического обхода страниц\n\n`;

  const params = ep.parameters ?? [];
  if (params.length > 0) {
    md += `## Параметры\n\n`;
    for (const p of params) {
      const req = p.required ? ' (обязательный)' : '';
      const where = p.in === 'path' ? 'путь' : p.in;
      md += `- \`${p.name}\` — ${where}${req}${p.description ? `: ${p.description}` : ''}\n`;
    }
    md += `\n`;
  }

  const bodyMedia = ep.requestBody?.content
    ? (ep.requestBody.content['application/json'] ??
       Object.values(ep.requestBody.content)[0])
    : undefined;
  if (bodyMedia?.schema) {
    const required = (bodyMedia.schema as { required?: string[] }).required ?? [];
    const bodyMd = ctx.schemaToMarkdown(bodyMedia.schema, 0, required, false).trim();
    if (bodyMd) md += `## Тело запроса\n\n${bodyMd}\n\n`;
  }

  if (ctx.equivalentCmd) md += `## Эквивалентная команда\n\n\`\`\`bash\n${ctx.equivalentCmd}\n\`\`\`\n\n`;
  else if (ctx.curlExample) md += `## Пример запроса\n\n\`\`\`bash\n${ctx.curlExample}\n\`\`\`\n\n`;
  md += `Документация: ${ctx.docLink}\n`;
  md += `Полная справка: \`pachca api ${ep.method} ${ep.path} --docs\` · схема: \`--spec\`\n`;
  return md;
}

/**
 * The DESCRIPTION of a command's `--help`: the opening of the method description as plain
 * text, then where the full one is. The whole description with its links does not read in a
 * terminal and would bury the flags; `pachca api <METHOD> <path> --docs` prints it in full.
 * The command title stays in `summary`, which the command lists show.
 */
function helpDescription(endpoint: { method: string; path: string; description?: string }, summary: string): string {
  // The spec description opens with the method title as its own paragraph: skip it.
  const paragraphs = (endpoint.description ?? '').trim().split(/\n\s*\n/).map((part) => part.trim());
  const firstParagraph = paragraphs.find((part) => part && part !== summary) ?? '';
  let text = firstParagraph
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const LIMIT = 300;
  if (text.length > LIMIT) {
    const sentences = text.split(/(?<=\.)\s+/);
    text = '';
    for (const sentence of sentences) {
      if (text && (text + ' ' + sentence).length > LIMIT) break;
      text = text ? `${text} ${sentence}` : sentence;
    }
  }
  const pointer = `Полное описание: pachca api ${endpoint.method} ${endpoint.path} --docs`;
  return text && text !== summary ? `${text}\n\n${pointer}` : pointer;
}

// ----- D3: Global Flags Index (single source of truth) -----

interface GlobalFlagEntry {
  name: string;
  char?: string;
  type: 'boolean' | 'string';
  description: string;
  options?: string[];
  hidden: boolean;
}

/**
 * Russian descriptions for global flags — the ONE localized copy.
 * Structure (which flags exist, char, type, options, hidden) comes from
 * BaseCommand.baseFlags (the real oclif source of truth); only the RU text
 * lives here, replacing the two hardcoded RU tables (README + guide) and
 * the manual baseFlagNames Set.
 */
const GLOBAL_FLAG_DESCRIPTIONS_RU: Record<string, string> = {
  output: 'Формат вывода: table, json, yaml, csv',
  columns: 'Колонки для вывода table, csv и --plain (через запятую)',
  'no-header': 'Скрыть строку заголовков в table и csv',
  'no-truncate': 'Не обрезать длинные значения',
  profile: 'Профиль для этой команды',
  token: 'Токен для этого вызова (без сохранения)',
  quiet: 'Подавить вывод (только exit code и ошибки)',
  'no-color': 'Отключить цвета',
  verbose: 'Показывать HTTP-запросы и ответы',
  'no-input': 'Отключить интерактивные промпты',
  'dry-run': 'Показать запрос без отправки',
  timeout: 'Таймаут запроса в секундах (по умолчанию 30)',
  'no-retry': 'Отключить автоповтор при 429, 5xx и сетевых ошибках',
  json: 'Алиас для --output json',
  plain: 'Плоский вывод: TSV без заголовка, ID первым, без цвета (для скриптов)',
};

function buildGlobalFlags(): GlobalFlagEntry[] {
  const baseFlags = BaseCommand.baseFlags as Record<
    string,
    { char?: string; type?: string; options?: string[]; hidden?: boolean }
  >;
  return Object.entries(baseFlags).map(([name, def]) => ({
    name,
    ...(def.char ? { char: def.char } : {}),
    type: def.type === 'boolean' ? 'boolean' : 'string',
    description: GLOBAL_FLAG_DESCRIPTIONS_RU[name] ?? name,
    ...(def.options ? { options: def.options } : {}),
    hidden: !!def.hidden,
  }));
}

function generateGlobalFlagsData(): GlobalFlagEntry[] {
  const flags = buildGlobalFlags();
  fs.writeFileSync(
    path.join(DATA_DIR, 'global-flags.json'),
    JSON.stringify(flags, null, 2),
  );
  return flags;
}

// ----- README Generation -----

function generateReadme(commands: GeneratedCommand[], globalFlags: GlobalFlagEntry[]): void {
  const templatePath = path.join(ROOT, 'packages', 'cli', 'README.template.md');
  if (!fs.existsSync(templatePath)) return;

  let template = fs.readFileSync(templatePath, 'utf-8');

  // Generate commands table grouped by section
  const grouped = new Map<string, GeneratedCommand[]>();
  for (const cmd of commands) {
    if (!grouped.has(cmd.section)) grouped.set(cmd.section, []);
    grouped.get(cmd.section)!.push(cmd);
  }

  const commandLines: string[] = ['## Команды', ''];
  for (const [section, cmds] of grouped) {
    commandLines.push(`### ${section}`, '');
    commandLines.push('| Команда | Описание |');
    commandLines.push('|---------|---------|');
    for (const cmd of cmds) {
      commandLines.push(`| \`pachca ${cmd.section} ${cmd.action}\` | ${cmd.summary} |`);
    }
    commandLines.push('');
  }

  template = template.replace(
    /<!-- AUTO:COMMANDS -->[\s\S]*?<!-- AUTO:COMMANDS:END -->/,
    `<!-- AUTO:COMMANDS -->\n${commandLines.join('\n')}\n<!-- AUTO:COMMANDS:END -->`,
  );

  // Generate global flags table — single source: D3 global-flags.json (from baseFlags)
  const flagsLines: string[] = [
    '## Глобальные флаги', '',
    '| Флаг | Короткий | Описание |',
    '|------|----------|----------|',
  ];
  for (const f of globalFlags) {
    if (f.hidden) continue;
    const flag = f.type === 'boolean' ? `\`--${f.name}\`` : `\`--${f.name} <value>\``;
    const short = f.char ? `\`-${f.char}\`` : '';
    flagsLines.push(`| ${flag} | ${short} | ${f.description} |`);
  }
  flagsLines.push('');

  template = template.replace(
    /<!-- AUTO:FLAGS -->[\s\S]*?<!-- AUTO:FLAGS:END -->/,
    `<!-- AUTO:FLAGS -->\n${flagsLines.join('\n')}\n<!-- AUTO:FLAGS:END -->`,
  );

  fs.writeFileSync(path.join(ROOT, 'packages', 'cli', 'README.md'), template);
}

// ----- Main -----

async function main(): Promise<void> {
  console.log('Generating CLI commands from openapi.yaml...');

  const endpoints = parseOpenAPI();
  console.log(`  Parsed ${endpoints.length} endpoints`);

  const commands: GeneratedCommand[] = [];

  for (const endpoint of endpoints) {
    // Шаг OAuth (`x-oauth-flow`) описан в справке, но команды под него нет: вход в CLI — `auth login`.
    if (endpoint.oauthFlow) continue;
    const cmd = generateCommand(endpoint);
    commands.push(cmd);

    // Write command file
    const dir = path.join(COMMANDS_DIR, cmd.section);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(path.join(dir, cmd.filename), cmd.code);
  }

  console.log(`  Generated ${commands.length} commands`);

  // Clean up old generated files that no longer have a matching endpoint
  // Scan ALL subdirectories in commands/, not just current sections,
  // so that renamed sections (e.g. thread/ → threads/) get cleaned up too
  const generatedSections = new Set(commands.map((c) => c.section));
  const allDirs = fs.readdirSync(COMMANDS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  for (const section of allDirs) {
    const dir = path.join(COMMANDS_DIR, section);
    const files = fs.readdirSync(dir).filter((f) => {
      if (!f.endsWith('.ts')) return false;
      const content = fs.readFileSync(path.join(dir, f), 'utf-8');
      return content.includes('Auto-generated from openapi.yaml');
    });
    for (const file of files) {
      if (!commands.some((c) => c.section === section && c.filename === file)) {
        fs.unlinkSync(path.join(dir, file));
        console.log(`  Removed stale: ${section}/${file}`);
      }
    }
    // Remove empty directories left after cleanup
    if (fs.readdirSync(dir).length === 0) {
      fs.rmdirSync(dir);
      console.log(`  Removed empty dir: ${section}/`);
    }
  }

  // Wipe dist/commands entirely so `oclif manifest` (which reads dist/, after tsc)
  // never picks up .js leftovers from renamed/removed commands. tsc does NOT delete
  // a .js when its .ts is gone, and a dir-only sweep misses stale FILES inside a
  // surviving dir (e.g. profile/get-info.js after profile/ keeps other commands) —
  // those leaked into the manifest as ghost commands. tsc rebuilds
  // dist/commands fresh on the next build step, so a full wipe is safe and complete.
  const DIST_COMMANDS = path.join(CLI_SRC, '..', 'dist', 'commands');
  if (fs.existsSync(DIST_COMMANDS)) {
    fs.rmSync(DIST_COMMANDS, { recursive: true, force: true });
    console.log('  Wiped dist/commands (tsc rebuilds fresh — no stale manifest entries)');
  }

  // Generate data files
  await generateAlternativesData(commands);
  console.log('  Generated alternatives.json');

  await generateEndpointsData();
  console.log('  Generated endpoints.json');

  const globalFlags = generateGlobalFlagsData();
  console.log('  Generated global-flags.json');

  // Generate README
  generateReadme(commands, globalFlags);
  console.log('  Generated README.md');

  console.log('Done!');
}

main().catch((error) => {
  console.error('Generation failed:', error);
  process.exit(1);
});
