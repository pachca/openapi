import {
  shouldUnwrapBody,
  type IR,
  type IREnum,
  type IRModel,
  type IRUnion,
  type IRField,
  type IRFieldType,
  type IRService,
  type IROperation,
  type IRParam,
  type IRResponseType,
  paginateHasNext,
} from '../ir.js';
import { bodyExample, buildModelIndex, collectTypeRefs, namedBodyExamples, withPrimitiveData, type GeneratedFile, type GenerateOptions, type LanguageGenerator } from './types.js';
import {
  snakeToCamel,
  snakeToPascal,
  kebabToCamel,
  tagToProperty,
  tagToServiceName,
  serviceToImplName,
} from '../naming.js';

function fieldSdkName(field: IRField): string {
  if (field.name.includes('-')) return kebabToCamel(field.name);
  return snakeToCamel(field.name);
}

function tsPrimitive(ft: IRFieldType): string {
  if (ft.primitive === 'integer' || ft.primitive === 'number') return 'number';
  if (ft.primitive === 'boolean') return 'boolean';
  if (ft.primitive === 'any') return 'unknown';
  return 'string';
}

function isTypeNullable(field: IRField): boolean {
  return field.nullable;
}

function collectModelRefs(ft: IRFieldType, refs: string[]): void {
  if (ft.kind === 'model' && ft.ref) refs.push(ft.ref);
  if (ft.kind === 'enum' && ft.ref) refs.push(ft.ref);
  if (ft.kind === 'array' && ft.items) collectModelRefs(ft.items, refs);
  if (ft.kind === 'record' && ft.valueType) collectModelRefs(ft.valueType, refs);
  if (ft.kind === 'union' && ft.members) {
    for (const m of ft.members) collectModelRefs(m, refs);
  }
}

function tsType(
  ft: IRFieldType,
  opts: {
    parent?: IRModel;
    allModels: Map<string, IRModel>;
    inlineAsObject: Set<string>;
  },
): string {
  switch (ft.kind) {
    case 'primitive':
      return tsPrimitive(ft);
    case 'binary':
      return 'Blob';
    case 'enum':
    case 'model':
    case 'union':
      // A value union is the union of its members: `string[] | ScopesChange`.
      if (ft.kind === 'union' && ft.valueUnion && ft.members) {
        return ft.members.map((m) => tsType(m, opts)).join(' | ');
      }
      if (ft.ref && opts.parent && opts.inlineAsObject.has(ft.ref)) {
        const inl = opts.parent.inlineObjects.find((m) => m.name === ft.ref);
        if (inl) return inlineObjectType(inl, opts);
      }
      return ft.ref ?? 'unknown';
    case 'array': {
      const inner = tsType(ft.items!, opts);
      return inner.includes(' | ') ? `(${inner})[]` : `${inner}[]`;
    }
    case 'record':
      return `Record<string, ${tsType(ft.valueType!, opts)}>`;
    case 'literal':
      return JSON.stringify(ft.literalValue ?? '');
  }
}

function defaultComment(field: IRField): string | null {
  if (field.defaultValue === undefined) return null;
  return `/** @default ${String(field.defaultValue)} */`;
}

function emitField(
  lines: string[],
  field: IRField,
  opts: {
    parent?: IRModel;
    allModels: Map<string, IRModel>;
    inlineAsObject: Set<string>;
  },
  indent = '  ',
): void {
  const doc = defaultComment(field);
  if (doc) lines.push(`${indent}${doc}`);
  const name = fieldSdkName(field);
  const optional = !field.required ? '?' : '';
  const type = tsType(field.type, opts);
  const renderedType = type.includes('\n') ? type.replace(/\n/g, `\n${indent}`) : type;
  const nullable = isTypeNullable(field) ? ' | null' : '';
  lines.push(`${indent}${name}${optional}: ${renderedType}${nullable};`);
}

function inlineObjectType(
  model: IRModel,
  opts: {
    allModels: Map<string, IRModel>;
    inlineAsObject: Set<string>;
  },
): string {
  const lines: string[] = [];
  lines.push('{');
  for (const f of model.fields) {
    const doc = defaultComment(f);
    if (doc) lines.push(`  ${doc}`);
    const name = fieldSdkName(f);
    const optional = !f.required ? '?' : '';
    const type = tsType(f.type, { parent: model, ...opts });
    const nullable = isTypeNullable(f) ? ' | null' : '';
    lines.push(`  ${name}${optional}: ${type}${nullable};`);
  }
  lines.push('}');
  return lines.join('\n');
}

function enumMemberName(value: string): string {
  return value
    .split(/[_\-:\s]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

function emitEnum(lines: string[], e: IREnum): void {
  const description = e.description && e.hasDescriptions && e.members.length > 1 ? e.description : undefined;
  if (e.open) {
    // Decoding keeps any string as is: an open enum only says so.
    lines.push('/**');
    if (description) {
      lines.push(` * ${description}`);
      lines.push(' *');
    }
    lines.push(' * A response may carry a value this SDK does not list yet: it arrives as the raw string.');
    lines.push(' */');
  } else if (description) {
    lines.push(`/** ${description} */`);
  }
  lines.push(`export enum ${e.name} {`);
  for (const m of e.members) {
    if (m.description) lines.push(`  /** ${m.description} */`);
    lines.push(`  ${enumMemberName(m.value)} = ${JSON.stringify(m.value)},`);
  }
  lines.push('}');
}

function emitErrorClass(lines: string[], m: IRModel): void {
  if (m.name === 'ApiError') {
    lines.push('export class ApiError extends Error {');
    // The client always passes an array, empty when the body has no errors: callers read it without `?? []`.
    lines.push('  errors: ApiErrorItem[];');
    lines.push('  /** HTTP status code of the response. An answer with an empty body or one that is not JSON comes with `errors` empty. */');
    lines.push('  status?: number;');
    // `new ApiError(null, 500)` from plain JavaScript worked while the field was optional: null still reads as empty.
    lines.push('  constructor(errors: ApiErrorItem[] = [], status?: number) {');
    lines.push('    const list = errors ?? [];');
    lines.push('    super(list.length ? list.map((e) => `${e.key}: ${e.value}`).join(", ") : status !== undefined ? `HTTP ${status}` : "");');
    lines.push('    this.errors = list;');
    lines.push('    this.status = status;');
    lines.push('  }');
    lines.push('}');
    return;
  }
  if (m.name === 'OAuthError') {
    lines.push('export class OAuthError extends Error {');
    lines.push('  error?: string;');
    lines.push('  constructor(error?: string) {');
    lines.push('    super(error);');
    lines.push('    this.error = error;');
    lines.push('  }');
    lines.push('}');
    return;
  }

  lines.push(`export class ${m.name} extends Error {`);
  for (const f of m.fields) {
    lines.push(`  ${fieldSdkName(f)}${f.required ? '' : '?'}: ${tsType(f.type, { allModels: new Map(), inlineAsObject: new Set() })}${f.nullable ? ' | null' : ''};`);
  }
  lines.push(`  constructor(init: Partial<${m.name}> = {}) {`);
  lines.push('    super();');
  for (const f of m.fields) {
    lines.push(`    this.${fieldSdkName(f)} = init.${fieldSdkName(f)};`);
  }
  lines.push('  }');
  lines.push('}');
}

function emitModel(
  lines: string[],
  m: IRModel,
  opts: {
    allModels: Map<string, IRModel>;
    inlineAsObject: Set<string>;
  },
): void {
  if (m.isError) {
    emitErrorClass(lines, m);
    return;
  }

  lines.push(`export interface ${m.name} {`);
  for (const f of m.fields) {
    emitField(lines, f, { parent: m, ...opts });
  }
  lines.push('}');
}

function emitUnion(lines: string[], u: IRUnion): void {
  lines.push(`export type ${u.name} = ${u.memberRefs.join(' | ')};`);
}

function emitParamsType(lines: string[], p: { name: string; params: IRParam[] }): void {
  lines.push(`export interface ${p.name} {`);
  for (const param of p.params) {
    const type = tsType(param.type, {
      allModels: new Map(),
      inlineAsObject: new Set(),
    });
    const opt = param.required ? '' : '?';
    lines.push(`  ${param.sdkName}${opt}: ${type};`);
  }
  lines.push('}');
}

function emitResponseType(lines: string[], rt: IRResponseType): void {
  lines.push(`export interface ${rt.name} {`);
  lines.push(`  data: ${rt.dataRef}${rt.dataIsArray ? '[]' : ''};`);
  if (rt.metaRef) {
    const opt = rt.metaIsRequired ? '' : '?';
    lines.push(`  meta${opt}: ${rt.metaRef};`);
  }
  lines.push('}');
}

function buildInlineAsObjectSet(ir: IR): Set<string> {
  const refCounts = new Map<string, number>();
  for (const m of ir.models) {
    for (const f of m.fields) {
      const refs: string[] = [];
      collectModelRefs(f.type, refs);
      for (const ref of refs) {
        refCounts.set(ref, (refCounts.get(ref) ?? 0) + 1);
      }
    }
  }

  const inlineAsObject = new Set<string>();
  for (const m of ir.models) {
    const inlineNames = new Set(m.inlineObjects.map((x) => x.name));
    for (const f of m.fields) {
      if (f.type.kind === 'model' && f.type.ref && inlineNames.has(f.type.ref)) {
        if ((refCounts.get(f.type.ref) ?? 0) === 1) {
          inlineAsObject.add(f.type.ref);
        }
      }
    }
  }
  return inlineAsObject;
}

function generateTypes(ir: IR): string {
  const lines: string[] = [];
  const allModels = new Map(ir.models.map((m) => [m.name, m]));
  const inlineAsObject = buildInlineAsObjectSet(ir);
  const unionMembers = new Set<string>();
  for (const u of ir.unions) for (const ref of u.memberRefs) unionMembers.add(ref);

  for (const e of ir.enums) {
    emitEnum(lines, e);
    lines.push('');
  }

  for (const m of ir.models) {
    for (const inl of m.inlineObjects) {
      if (inlineAsObject.has(inl.name)) continue;
      emitModel(lines, inl, { allModels, inlineAsObject });
      lines.push('');
    }
    if (unionMembers.has(m.name)) {
      emitModel(lines, m, { allModels, inlineAsObject });
      lines.push('');
      continue;
    }
    emitModel(lines, m, { allModels, inlineAsObject });
    lines.push('');
  }

  for (const u of ir.unions) {
    emitUnion(lines, u);
    lines.push('');
  }

  for (const p of ir.params) {
    emitParamsType(lines, p);
    lines.push('');
  }

  for (const rt of ir.responses) {
    emitResponseType(lines, rt);
    lines.push('');
  }

  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  lines.push('');
  return lines.join('\n');
}

function methodArgs(op: IROperation): string {
  const args: string[] = [];
  if (op.externalUrl) {
    args.push(`${op.externalUrl}: string`);
  }
  for (const p of op.pathParams) {
    args.push(`${p.sdkName}: ${tsType(p.type, { allModels: new Map(), inlineAsObject: new Set() })}`);
  }
  if (op.requestBody) {
    const rb = op.requestBody;
    if (shouldUnwrapBody(rb)) {
      const unwrapField = rb.unwrapField!;
      args.push(
        `${snakeToCamel(unwrapField.name)}: ${tsType(unwrapField.type, {
          allModels: new Map(),
          inlineAsObject: new Set(),
        })}`,
      );
    } else if (rb.schemaRef) {
      args.push(`request: ${rb.schemaRef}`);
    }
  }
  if (op.queryParams.length > 0) {
    const p = irParamTypeName(op);
    const hasRequired = op.queryParams.some((q) => q.required);
    args.push(hasRequired ? `params: ${p}` : `params?: ${p}`);
  }
  return args.join(', ');
}

function irParamTypeName(op: IROperation): string {
  const pascal = op.methodName.charAt(0).toUpperCase() + op.methodName.slice(1);
  return `${pascal}Params`;
}

/** Whether any operation sends a form body (`application/x-www-form-urlencoded`). */
function hasFormBody(ir: IR): boolean {
  return ir.services.some((s) => s.operations.some((o) => o.requestBody?.contentType === 'form'));
}

function hasApiErrorModel(ir: IR): boolean {
  return ir.models.some((m) => m.name === 'ApiError');
}

function hasOAuthErrorModel(ir: IR): boolean {
  return ir.models.some((m) => m.name === 'OAuthError');
}

/** Both error models exist, so an error's class is read off its body. */
function picksErrorByBody(ir: IR): boolean {
  return hasApiErrorModel(ir) && hasOAuthErrorModel(ir);
}

/** The authorization link and the PKCE pair for the OAuth flow (`x-oauth-authorize-url`). */
function emitOAuthHelpers(lines: string[], authorizeUrl: string): void {
  lines.push(`export const PACHCA_AUTHORIZE_URL = ${JSON.stringify(authorizeUrl)};`);
  lines.push('');
  lines.push('export interface AuthorizeUrlParams {');
  lines.push('  /** Client ID of the bot */');
  lines.push('  clientId: string;');
  lines.push('  /** One of the bot\'s redirect addresses, matched exactly */');
  lines.push('  redirectUri: string;');
  lines.push('  /** A random value you keep to recognise the return; each one is valid once */');
  lines.push('  state: string;');
  lines.push('  /** `codeChallenge` of a pair from `createPkce()` */');
  lines.push('  codeChallenge: string;');
  lines.push('  /** The authorization page of another installation */');
  lines.push('  authorizeUrl?: string;');
  lines.push('}');
  lines.push('');
  lines.push('/** The authorization link for a message button: the consent screen with PKCE (S256). */');
  lines.push('export function buildAuthorizeUrl(params: AuthorizeUrlParams): string {');
  lines.push('  const url = new URL(params.authorizeUrl ?? PACHCA_AUTHORIZE_URL);');
  lines.push('  url.searchParams.set("client_id", params.clientId);');
  lines.push('  url.searchParams.set("redirect_uri", params.redirectUri);');
  lines.push('  url.searchParams.set("response_type", "code");');
  lines.push('  url.searchParams.set("state", params.state);');
  lines.push('  url.searchParams.set("code_challenge", params.codeChallenge);');
  lines.push('  url.searchParams.set("code_challenge_method", "S256");');
  lines.push('  return url.toString();');
  lines.push('}');
  lines.push('');
  lines.push('export interface Pkce {');
  lines.push('  /** Keep it until the code exchange */');
  lines.push('  codeVerifier: string;');
  lines.push('  /** Goes into the authorization link */');
  lines.push('  codeChallenge: string;');
  lines.push('}');
  lines.push('');
  lines.push('function base64Url(bytes: Uint8Array): string {');
  lines.push('  let binary = "";');
  lines.push('  for (const b of bytes) binary += String.fromCharCode(b);');
  lines.push('  return btoa(binary).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");');
  lines.push('}');
  lines.push('');
  lines.push('/** A PKCE pair: a random `codeVerifier` and its SHA-256 `codeChallenge`. */');
  lines.push('export async function createPkce(): Promise<Pkce> {');
  lines.push('  const webCrypto = globalThis.crypto;');
  lines.push('  if (!webCrypto?.subtle) throw new Error("createPkce needs the Web Crypto API: Node.js 20+ or a browser");');
  lines.push('  const codeVerifier = base64Url(webCrypto.getRandomValues(new Uint8Array(32)));');
  lines.push('  const digest = await webCrypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));');
  lines.push('  return { codeVerifier, codeChallenge: base64Url(new Uint8Array(digest)) };');
  lines.push('}');
}

function responseTypeName(op: IROperation, ir: IR): string {
  if (op.successResponse.isRedirect) return 'string';
  if (op.successResponse.isBinary) return 'Blob';
  if (!op.successResponse.hasBody) return 'void';
  if (op.successResponse.isList || op.successResponse.isSingleWithMeta) {
    const rt = ir.responses.find((r) => r.name === op.successResponse.responseRef);
    return rt?.name ?? 'unknown';
  }
  return op.successResponse.dataRef ?? 'unknown';
}

function escapeTemplatePath(path: string, op: IROperation): string {
  let p = path;
  for (const param of op.pathParams) {
    p = p.replace(`{${param.name}}`, `\${${param.sdkName}}`);
  }
  return p;
}

function queryValueExpr(p: IRParam, valueExpr: string): string {
  if (p.type.kind === 'primitive' && p.type.primitive === 'string') {
    return valueExpr;
  }
  if (p.type.kind === 'enum') {
    return valueExpr;
  }
  return `String(${valueExpr})`;
}

function generateClient(ir: IR): { content: string; needsUtils: boolean } {
  const lines: string[] = [];
  const importedTypes: string[] = [];
  const importedSet = new Set<string>();
  const TS_BUILTINS = new Set(['unknown', 'string', 'number', 'boolean', 'void', 'never', 'any', 'object']);
  const addImport = (name: string): void => {
    if (!importedSet.has(name) && !TS_BUILTINS.has(name)) {
      importedSet.add(name);
      importedTypes.push(name);
    }
  };
  let needsDeserialize = false;
  let needsSerialize = false;
  const hasServices = ir.services.length > 0;
  const inlineAsObject = buildInlineAsObjectSet(ir);

  if (hasServices) {
    for (const svc of ir.services) {
      for (const op of svc.operations) {
        for (const p of op.pathParams) {
          const refs: string[] = [];
          collectModelRefs(p.type, refs);
          for (const r of refs) addImport(r);
        }
        if (op.requestBody?.schemaRef) {
          const rb = op.requestBody;
          if (shouldUnwrapBody(rb) && rb.unwrapField) {
            const refs: string[] = [];
            collectModelRefs(rb.unwrapField.type, refs);
            for (const r of refs) addImport(r);
          } else {
            addImport(rb.schemaRef);
          }
          if (!shouldUnwrapBody(rb) && (rb.contentType === 'json' || rb.contentType === 'form')) needsSerialize = true;
        }
        if (op.queryParams.length > 0) addImport(irParamTypeName(op));
        if (op.successResponse.hasBody && !op.successResponse.isRedirect) {
          needsDeserialize = true;
          if (op.successResponse.isList) {
            addImport(responseTypeName(op, ir));
            if (op.isPaginated && op.successResponse.dataRef && !op.successResponse.dataItemType) {
              addImport(op.successResponse.dataRef);
            }
          } else if (op.successResponse.isSingleWithMeta && op.successResponse.dataRef) {
            addImport(responseTypeName(op, ir));
            addImport(op.successResponse.dataRef);
          } else if (op.successResponse.dataRef) {
            addImport(op.successResponse.dataRef);
          }
        }
        if (op.methodName === 'getWebhookEvents' && op.successResponse.dataRef === 'WebhookEvent') {
          addImport('WebhookPayloadUnion');
        }
        if (op.hasOAuthError || ir.models.some((m) => m.name === 'OAuthError')) {
          addImport('OAuthError');
        }
        if (op.hasApiError || ir.models.some((m) => m.name === 'ApiError')) {
          addImport('ApiError');
        }
      }
    }
  } else {
    for (const e of ir.enums) addImport(e.name);
    for (const m of ir.models) {
      for (const inl of m.inlineObjects) {
        if (!inlineAsObject.has(inl.name)) addImport(inl.name);
      }
      addImport(m.name);
    }
    for (const u of ir.unions) addImport(u.name);
    for (const p of ir.params) addImport(p.name);
    for (const r of ir.responses) addImport(r.name);
  }

  const typesList = importedTypes;
  if (typesList.length > 0) {
    if (typesList.length <= 3) {
      lines.push(`import { ${typesList.join(', ')} } from "./types.js";`);
    } else {
      lines.push('import {');
      for (const t of typesList) lines.push(`  ${t},`);
      lines.push('} from "./types.js";');
    }
  }

  if (needsDeserialize || needsSerialize || hasServices) {
    const utils = [
      needsDeserialize ? 'deserialize' : null,
      needsDeserialize ? 'deserializeType' : null,
      needsSerialize ? 'serializeType' : null,
      hasServices ? 'fetchWithRetry' : null,
      hasFormBody(ir) ? 'toFormBody' : null,
    ]
      .filter((x): x is string => !!x)
      .join(', ');
    lines.push(`import { ${utils} } from "./utils.js";`);
  }

  if (ir.services.some(hasWebhookPolling)) {
    lines.push('');
    emitWebhookPollingPrelude(lines);
  }

  if (hasServices && (hasApiErrorModel(ir) || hasOAuthErrorModel(ir))) {
    lines.push('');
    lines.push('/** The body of an error answer, or undefined when it is empty or not JSON (a 404 without a body, a proxy page). */');
    lines.push('async function errorBody(response: Response): Promise<any> {');
    lines.push('  try {');
    lines.push('    return JSON.parse(await response.text());');
    lines.push('  } catch {');
    lines.push('    return undefined;');
    lines.push('  }');
    lines.push('}');
  }

  if (hasServices && hasApiErrorModel(ir)) {
    lines.push('');
    lines.push('/**');
    if (picksErrorByBody(ir)) {
      lines.push(' * An error body is either `{ errors: [...] }` or the OAuth form `{ error, error_description }`,');
      lines.push(' * which also comes with 400 and 403 (`insufficient_scope`, `invalid_grant`). The body decides the class.');
    }
    lines.push(' * An empty body or one that is not JSON gives an ApiError with no errors. The status code stays in `status`.');
    lines.push(' */');
    lines.push('async function errorFromResponse(response: Response): Promise<Error> {');
    lines.push('  const body = await errorBody(response);');
    if (picksErrorByBody(ir)) {
      lines.push('  if (body && typeof body.error === "string" && body.errors === undefined) return new OAuthError(body.error);');
    }
    lines.push('  return new ApiError(Array.isArray(body?.errors) ? body.errors : [], response.status);');
    lines.push('}');
  }

  if (hasServices && ir.oauthAuthorizeUrl) {
    lines.push('');
    emitOAuthHelpers(lines, ir.oauthAuthorizeUrl);
  }

  if (hasServices) lines.push('');

  for (const svc of ir.services) {
    emitService(lines, svc, ir);
    lines.push('');
  }

  if (hasServices) {
    const serviceEntries = ir.services
      .map((s) => ({ prop: tagToProperty(s.tag), cls: tagToServiceName(s.tag), deprecated: s.deprecated }))
      .sort((a, b) => a.prop.localeCompare(b.prop));
    if (ir.baseUrl) {
      lines.push(`export const PACHCA_API_URL = ${JSON.stringify(ir.baseUrl)};`);
      lines.push('');
    }
    lines.push('export class PachcaClient {');
    for (const s of serviceEntries) {
      if (s.deprecated) {
        lines.push('  /** @deprecated Renamed for clarity — use the new service(s). Kept working for backward compatibility. */');
      }
      lines.push(`  readonly ${s.prop}: ${s.cls};`);
    }
    lines.push('');
    const defaultUrl = ir.baseUrl ? ' = PACHCA_API_URL' : '';
    const configFields = ['headers: Record<string, string>', 'baseUrl?: string'];
    for (const s of serviceEntries) configFields.push(`${s.prop}?: ${s.cls}`);
    const configType = `{ ${configFields.join('; ')} }`;
    lines.push(`  constructor(token: string, baseUrl?: string);`);
    lines.push(`  constructor(config: ${configType});`);
    lines.push(`  constructor(tokenOrConfig: string | ${configType}, baseUrl?: string) {`);
    lines.push('    let resolvedHeaders: Record<string, string>;');
    lines.push('    let resolvedBaseUrl: string;');
    lines.push(`    if (typeof tokenOrConfig === 'string') {`);
    lines.push('      resolvedHeaders = { Authorization: `Bearer ${tokenOrConfig}` };');
    lines.push(`      resolvedBaseUrl = baseUrl ?? ${ir.baseUrl ? 'PACHCA_API_URL' : `''`};`);
    for (const s of serviceEntries) {
      lines.push(`      this.${s.prop} = new ${serviceToImplName(s.cls)}(resolvedBaseUrl, resolvedHeaders);`);
    }
    lines.push('    } else {');
    lines.push('      resolvedHeaders = tokenOrConfig.headers;');
    lines.push(`      resolvedBaseUrl = tokenOrConfig.baseUrl ?? ${ir.baseUrl ? 'PACHCA_API_URL' : `''`};`);
    for (const s of serviceEntries) {
      lines.push(`      this.${s.prop} = tokenOrConfig.${s.prop} ?? new ${serviceToImplName(s.cls)}(resolvedBaseUrl, resolvedHeaders);`);
    }
    lines.push('    }');
    lines.push('  }');
    lines.push('');
    // Static stub() factory method
    const stubFields = serviceEntries.map((s) => `${s.prop}?: ${s.cls}`).join('; ');
    lines.push(`  static stub(overrides: { ${stubFields} } = {}): PachcaClient {`);
    lines.push('    const client = Object.create(PachcaClient.prototype);');
    for (const s of serviceEntries) {
      lines.push(`    client.${s.prop} = overrides.${s.prop} ?? new ${s.cls}();`);
    }
    lines.push('    return client;');
    lines.push('  }');
    lines.push('}');
  }

  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  lines.push('');
  return { content: lines.join('\n'), needsUtils: needsDeserialize || needsSerialize || hasServices };
}

function emitService(lines: string[], svc: IRService, ir: IR): void {
  const serviceName = tagToServiceName(svc.tag);
  const implName = serviceToImplName(serviceName);
  lines.push(`export class ${serviceName} {`);
  for (let i = 0; i < svc.operations.length; i++) {
    emitThrowingMethod(lines, svc.operations[i], ir);
    if (svc.operations[i].isPaginated && svc.operations[i].successResponse.dataRef) {
      lines.push('');
      emitThrowingPaginationMethod(lines, svc.operations[i], ir);
    }
    if (svc.operations[i].methodName === 'getWebhookEvents' && svc.operations[i].successResponse.dataRef === 'WebhookEvent') {
      lines.push('');
      emitWebhookPollingMethods(lines);
    }
    if (i < svc.operations.length - 1) lines.push('');
  }
  lines.push('}');
  lines.push('');
  lines.push(`export class ${implName} extends ${serviceName} {`);
  lines.push('  constructor(');
  lines.push('    private baseUrl: string,');
  lines.push('    private headers: Record<string, string>,');
  lines.push('  ) {');
  lines.push('    super();');
  lines.push('  }');
  lines.push('');
  for (let i = 0; i < svc.operations.length; i++) {
    emitOperation(lines, svc.operations[i], ir);
    if (svc.operations[i].isPaginated && svc.operations[i].successResponse.dataRef) {
      lines.push('');
      emitPaginationMethod(lines, svc.operations[i], ir);
    }
    if (i < svc.operations.length - 1) lines.push('');
  }
  lines.push('}');
}

function emitThrowingMethod(lines: string[], op: IROperation, ir: IR): void {
  const args = methodArgs(op);
  const ret = responseTypeName(op, ir);
  if (op.deprecated) lines.push('  /** @deprecated */');
  lines.push(`  async ${op.methodName}(${args}): Promise<${ret}> {`);
  lines.push(`    throw new Error(${JSON.stringify(`${op.tag}.${op.methodName} is not implemented`)});`);
  lines.push('  }');
}

function emitThrowingPaginationMethod(lines: string[], op: IROperation, ir: IR): void {
  const itemType = op.successResponse.dataRef ?? 'unknown';
  const paramsType = op.queryParams.length > 0 ? irParamTypeName(op) : null;
  const args: string[] = [];
  if (op.externalUrl) args.push(`${op.externalUrl}: string`);
  for (const p of op.pathParams) {
    args.push(`${p.sdkName}: ${tsType(p.type, { allModels: new Map(), inlineAsObject: new Set() })}`);
  }
  if (paramsType) {
    const hasRequired = op.queryParams.some((q) => q.required && q.name !== 'cursor');
    args.push(hasRequired ? `params: Omit<${paramsType}, 'cursor'>` : `params?: Omit<${paramsType}, 'cursor'>`);
  }
  lines.push(`  async ${op.methodName}All(${args.join(', ')}): Promise<${itemType}[]> {`);
  lines.push(`    throw new Error(${JSON.stringify(`${op.tag}.${op.methodName}All is not implemented`)});`);
  lines.push('  }');
}

function hasWebhookPolling(svc: IRService): boolean {
  return svc.operations.some((op) => op.methodName === 'getWebhookEvents' && op.successResponse.dataRef === 'WebhookEvent');
}

function emitWebhookPollingPrelude(lines: string[]): void {
  lines.push('export interface PollWebhookEventsParams {');
  lines.push('  limit?: number;');
  lines.push('  intervalMs?: number;');
  lines.push('  createdAfter?: Date | string | null;');
  lines.push('  maxSeenDeliveryIds?: number;');
  lines.push('}');
  lines.push('');
  lines.push('export interface PollWebhookPayloadsParams<TPayload extends WebhookPayloadUnion = WebhookPayloadUnion> extends PollWebhookEventsParams {');
  lines.push('  filter?: (payload: WebhookPayloadUnion, event: WebhookEvent) => payload is TPayload;');
  lines.push('}');
  lines.push('');
  lines.push('const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));');
  lines.push('');
  lines.push('function createdAtMatches(event: WebhookEvent, createdAfter: Date | string | null | undefined): boolean {');
  lines.push('  if (createdAfter == null) return true;');
  lines.push('  return new Date(event.createdAt).getTime() >= new Date(createdAfter).getTime();');
  lines.push('}');
}

function emitThrowingWebhookPollingMethods(lines: string[], svc: IRService): void {
  lines.push('  async *pollWebhookEvents(params?: PollWebhookEventsParams): AsyncGenerator<WebhookEvent> {');
  lines.push(`    throw new Error(${JSON.stringify(`${svc.tag}.pollWebhookEvents is not implemented`)});`);
  lines.push('  }');
  lines.push('');
  lines.push('  async *pollWebhookPayloads<TPayload extends WebhookPayloadUnion = WebhookPayloadUnion>(');
  lines.push('    params?: PollWebhookPayloadsParams<TPayload>,');
  lines.push('  ): AsyncGenerator<TPayload> {');
  lines.push(`    throw new Error(${JSON.stringify(`${svc.tag}.pollWebhookPayloads is not implemented`)});`);
  lines.push('  }');
}

function emitWebhookPollingMethods(lines: string[]): void {
  lines.push('  async *pollWebhookEvents(params?: PollWebhookEventsParams): AsyncGenerator<WebhookEvent> {');
  lines.push('    const limit = params?.limit ?? 50;');
  lines.push('    const intervalMs = params?.intervalMs ?? 5_000;');
  lines.push('    const createdAfter = params?.createdAfter ?? new Date();');
  lines.push('    const maxSeenDeliveryIds = params?.maxSeenDeliveryIds ?? 5_000;');
  lines.push('    if (maxSeenDeliveryIds <= 0) throw new Error("maxSeenDeliveryIds must be greater than 0");');
  lines.push('');
  lines.push('    const seenIdOrder: string[] = [];');
  lines.push('    const seenIds = new Set<string>();');
  lines.push('    const remember = (id: string): boolean => {');
  lines.push('      if (seenIds.has(id)) return false;');
  lines.push('      seenIds.add(id);');
  lines.push('      seenIdOrder.push(id);');
  lines.push('      while (seenIdOrder.length > maxSeenDeliveryIds) {');
  lines.push('        const oldest = seenIdOrder.shift();');
  lines.push('        if (oldest !== undefined) seenIds.delete(oldest);');
  lines.push('      }');
  lines.push('      return true;');
  lines.push('    };');
  lines.push('');
  lines.push('    while (true) {');
  lines.push('      let cursor: string | undefined;');
  lines.push('      let hasNext = true;');
  lines.push('      while (hasNext) {');
  lines.push('        const response = await this.getWebhookEvents({ limit, cursor });');
  lines.push('        let pageHasRecentEvents = false;');
  lines.push('        for (const event of [...response.data].reverse()) {');
  lines.push('          const matchesCreatedAfter = createdAtMatches(event, createdAfter);');
  lines.push('          if (matchesCreatedAfter) pageHasRecentEvents = true;');
  lines.push('          if (matchesCreatedAfter && remember(event.id)) yield event;');
  lines.push('        }');
  lines.push('        hasNext = (response.meta.paginate.hasNext ?? response.data.length > 0) && pageHasRecentEvents;');
  lines.push('        cursor = response.meta.paginate.nextPage;');
  lines.push('      }');
  lines.push('      await sleep(intervalMs);');
  lines.push('    }');
  lines.push('  }');
  lines.push('');
  lines.push('  async *pollWebhookPayloads<TPayload extends WebhookPayloadUnion = WebhookPayloadUnion>(');
  lines.push('    params?: PollWebhookPayloadsParams<TPayload>,');
  lines.push('  ): AsyncGenerator<TPayload> {');
  lines.push('    for await (const event of this.pollWebhookEvents(params)) {');
  lines.push('      const payload = event.payload;');
  lines.push('      if (params?.filter == null || params.filter(payload, event)) yield payload as TPayload;');
  lines.push('    }');
  lines.push('  }');
}

function emitOperation(lines: string[], op: IROperation, ir: IR): void {
  const args = methodArgs(op);
  const ret = responseTypeName(op, ir);
  const path = escapeTemplatePath(op.path, op);
  if (op.deprecated) lines.push('  /** @deprecated */');
  lines.push(`  async ${op.methodName}(${args}): Promise<${ret}> {`);

  if (op.requestBody?.contentType === 'multipart') {
    lines.push('    const form = new FormData();');
    const reqModel = ir.models.find((m) => m.name === op.requestBody!.schemaRef);
    const isUnwrapped = shouldUnwrapBody(op.requestBody);
    if (reqModel) {
      const nonBinary = reqModel.fields.filter((f) => f.type.kind !== 'binary');
      const binary = reqModel.fields.find((f) => f.type.kind === 'binary');
      for (const f of nonBinary) {
        const sdk = fieldSdkName(f);
        const ref = isUnwrapped ? sdk : `request.${sdk}`;
        const optional = !f.required || f.nullable;
        if (optional) {
          lines.push(
            `    if (${ref} !== undefined) form.set(${JSON.stringify(f.name)}, ${ref});`,
          );
        }
      }
      for (const f of nonBinary) {
        const sdk = fieldSdkName(f);
        const ref = isUnwrapped ? sdk : `request.${sdk}`;
        const optional = !f.required || f.nullable;
        if (!optional) {
          lines.push(`    form.set(${JSON.stringify(f.name)}, ${ref});`);
        }
      }
      if (binary) {
        const sdk = fieldSdkName(binary);
        const ref = isUnwrapped ? sdk : `request.${sdk}`;
        lines.push(`    form.set(${JSON.stringify(binary.name)}, ${ref}, "upload");`);
      }
    }
    const fetchUrl = op.externalUrl
      ? op.externalUrl
      : `\`${'${this.baseUrl}'}${path}\``;
    lines.push(`    const response = await fetchWithRetry(${fetchUrl}, {`);
    lines.push(`      method: ${JSON.stringify(op.method)},`);
    if (!op.noAuth) lines.push('      headers: this.headers,');
    lines.push('      body: form,');
    lines.push('    });');
    emitResponseSwitch(lines, op, ir);
    lines.push('  }');
    return;
  }

  const hasQuery = op.queryParams.length > 0;
  if (hasQuery) {
    lines.push('    const query = new URLSearchParams();');
    for (const p of op.queryParams) {
      if (p.isArray) {
        const cond = p.required ? `params.${p.sdkName}` : `params?.${p.sdkName}`;
        const arr = `params.${p.sdkName}`;
        lines.push(`    if (${cond} !== undefined) {`);
        lines.push(`      ${arr}.forEach((v) => query.append(${JSON.stringify(p.name)}, String(v)));`);
        lines.push('    }');
      } else {
        const value = `params.${p.sdkName}`;
        const setVal = queryValueExpr(p, value);
        if (p.required) {
          lines.push(`    query.set(${JSON.stringify(p.name)}, ${setVal});`);
        } else {
          lines.push(`    if (params?.${p.sdkName} !== undefined) query.set(${JSON.stringify(p.name)}, ${setVal});`);
        }
      }
    }
  }

  const hasRequiredQuery = op.queryParams.some((p) => p.required);
  const baseUrlExpr = op.externalUrl
    ? op.externalUrl
    : `\`${'${this.baseUrl}'}${path}\``;
  const fetchTarget = hasQuery
    ? hasRequiredQuery
      ? op.externalUrl
        ? `\`${'${' + op.externalUrl + '}'}?${'${query}'}\``
        : `\`${'${this.baseUrl}'}${path}?${'${query}'}\``
      : 'url'
    : baseUrlExpr;
  if (hasQuery && !hasRequiredQuery) {
    const urlBase = op.externalUrl
      ? `${'${' + op.externalUrl + '}'}`
      : `${'${this.baseUrl}'}${path}`;
    lines.push(`    const url = \`${urlBase}${'${query.toString() ? `?${query}` : ""}'}\`;`);
  }

  lines.push(`    const response = await fetchWithRetry(${fetchTarget}, {`);
  if (op.method !== 'GET') lines.push(`      method: ${JSON.stringify(op.method)},`);
  const ownHeaders = [
    ...(op.requestBody?.contentType === 'json' ? ['"Content-Type": "application/json"'] : []),
    ...(op.requestBody?.contentType === 'form' ? ['"Content-Type": "application/x-www-form-urlencoded"'] : []),
    ...(op.requestHeaders ?? []).map((h) => `${JSON.stringify(h.name)}: ${JSON.stringify(h.value)}`),
  ];
  if (op.noAuth) {
    if (ownHeaders.length > 0) lines.push(`      headers: { ${ownHeaders.join(', ')} },`);
  } else {
    lines.push(`      headers: ${ownHeaders.length > 0 ? `{ ...this.headers, ${ownHeaders.join(', ')} }` : 'this.headers'},`);
  }

  if (op.successResponse.isRedirect) {
    lines.push('      redirect: "manual",');
  }

  if (op.requestBody?.contentType === 'json') {
    const rb = op.requestBody;
    if (shouldUnwrapBody(rb)) {
      const f = rb.unwrapField!;
      const sdk = snakeToCamel(f.name);
      lines.push(`      body: JSON.stringify({ ${f.name}: ${sdk} }),`);
    } else {
      lines.push(`      body: JSON.stringify(serializeType(${JSON.stringify(rb.schemaRef)}, request)),`);
    }
  } else if (op.requestBody?.contentType === 'form') {
    const rb = op.requestBody;
    if (shouldUnwrapBody(rb)) {
      const f = rb.unwrapField!;
      lines.push(`      body: toFormBody({ ${f.name}: ${snakeToCamel(f.name)} }),`);
    } else {
      lines.push(`      body: toFormBody(serializeType(${JSON.stringify(rb.schemaRef)}, request) as Record<string, unknown>),`);
    }
  }
  lines.push('    });');

  emitResponseSwitch(lines, op, ir);
  lines.push('  }');
}

function emitPaginationMethod(lines: string[], op: IROperation, ir: IR): void {
  const itemType = op.successResponse.dataRef ?? 'unknown';
  const respType = responseTypeName(op, ir);
  const paramsType = op.queryParams.length > 0 ? irParamTypeName(op) : null;

  const args: string[] = [];
  if (op.externalUrl) args.push(`${op.externalUrl}: string`);
  for (const p of op.pathParams) {
    args.push(`${p.sdkName}: ${tsType(p.type, { allModels: new Map(), inlineAsObject: new Set() })}`);
  }
  if (paramsType) {
    const hasRequired = op.queryParams.some((q) => q.required && q.name !== 'cursor');
    args.push(hasRequired ? `params: Omit<${paramsType}, 'cursor'>` : `params?: Omit<${paramsType}, 'cursor'>`);
  }

  lines.push(`  async ${op.methodName}All(${args.join(', ')}): Promise<${itemType}[]> {`);
  lines.push(`    const items: ${itemType}[] = [];`);
  lines.push('    let cursor: string | undefined;');

  // Build call args
  const callArgs: string[] = [];
  if (op.externalUrl) callArgs.push(op.externalUrl);
  for (const p of op.pathParams) callArgs.push(p.sdkName);
  if (paramsType) callArgs.push('{ ...params, cursor } as ' + paramsType);

  const rt = ir.responses.find((r) => r.name === op.successResponse.responseRef);
  const metaOpt = rt?.metaIsRequired ? '' : '?';
  const hasNextForm = paginateHasNext(ir, rt?.metaRef);
  const useHasNext = hasNextForm !== undefined;

  if (useHasNext) {
    lines.push('    let hasNext = true;');
    lines.push('    while (hasNext) {');
    lines.push(`      const response = await this.${op.methodName}(${callArgs.join(', ')});`);
    lines.push('      items.push(...response.data);');
    lines.push('      if (response.data.length === 0) break;');
    lines.push(`      cursor = response.meta${metaOpt}.paginate.nextPage;`);
    lines.push(
      hasNextForm === 'required' && rt?.metaIsRequired
        ? '      hasNext = response.meta.paginate.hasNext;'
        : `      hasNext = response.meta${metaOpt}.paginate.hasNext ?? true;`,
    );
    lines.push('    }');
  } else {
    lines.push('    do {');
    lines.push(`      const response = await this.${op.methodName}(${callArgs.join(', ')});`);
    lines.push('      items.push(...response.data);');
    lines.push('      if (response.data.length === 0) break;');
    lines.push(`      cursor = response.meta${metaOpt}.paginate.nextPage;`);
    if (rt?.metaIsRequired) {
      lines.push('    } while (true);');
    } else {
      lines.push('    } while (cursor);');
    }
  }
  lines.push('    return items;');
  lines.push('  }');
}

function responseNeedsTypedDataItems(op: IROperation, ir: IR): boolean {
  if (!op.successResponse.dataRef) return false;
  const customUnionNames = new Set(ir.unions.filter((u) => u.unionDeserializer).map((u) => u.name));
  const model = ir.models.find((m) => m.name === op.successResponse.dataRef);
  return !!model && hasDirectCustomUnionField(model, customUnionNames);
}

function emitResponseSwitch(lines: string[], op: IROperation, ir: IR): void {
  const success = op.successResponse;
  const returnsBody = (expr: string): void => {
    // Only the success answer is parsed strictly: an error body may be empty or not JSON.
    lines.push(`      case ${success.statusCode}: {`);
    lines.push('        const body = await response.json();');
    lines.push(`        return ${expr};`);
    lines.push('      }');
  };
  lines.push('    switch (response.status) {');
  if (success.isRedirect) {
    lines.push(`      case ${success.statusCode}: {`);
    lines.push('        const location = response.headers.get("location");');
    lines.push('        if (!location) {');
    lines.push('          throw new Error("Missing Location header in redirect response");');
    lines.push('        }');
    lines.push('        return location;');
    lines.push('      }');
  } else if (success.isBinary) {
    lines.push(`      case ${success.statusCode}:`);
    lines.push('        return await response.blob();');
  } else if (!success.hasBody) {
    lines.push(`      case ${success.statusCode}:`);
    lines.push('        return;');
  } else if (success.isList) {
    if (responseNeedsTypedDataItems(op, ir) && success.dataRef) {
      returnsBody(`{ ...(deserialize(body) as ${responseTypeName(op, ir)}), data: Array.isArray(body.data) ? body.data.map((item: unknown) => deserializeType(${JSON.stringify(success.dataRef)}, item) as ${success.dataRef}) : [] } as ${responseTypeName(op, ir)}`);
    } else {
      returnsBody(`deserialize(body) as ${responseTypeName(op, ir)}`);
    }
  } else if (success.isSingleWithMeta && success.dataRef) {
    // The response whole: `meta` as is, the object in `data` decoded by its type.
    returnsBody(`{ ...(deserialize(body) as ${responseTypeName(op, ir)}), data: deserializeType(${JSON.stringify(success.dataRef)}, body.data) as ${success.dataRef} }`);
  } else if (success.isUnwrap && success.dataRef) {
    returnsBody(`deserializeType(${JSON.stringify(success.dataRef)}, body.data) as ${success.dataRef}`);
  } else {
    returnsBody(`deserializeType(${JSON.stringify(responseTypeName(op, ir))}, body) as ${responseTypeName(op, ir)}`);
  }

  // With both error models the body decides the class, a 401 included.
  if (op.hasOAuthError && !picksErrorByBody(ir)) {
    // A 401 body that is empty or not the OAuth form is the plain error with the status code.
    lines.push('      case 401: {');
    lines.push('        const body = await errorBody(response);');
    lines.push('        throw typeof body?.error === "string" ? new OAuthError(body.error) : new Error(`HTTP ${response.status}`);');
    lines.push('      }');
  }

  lines.push('      default:');
  if (hasApiErrorModel(ir)) {
    lines.push('        throw await errorFromResponse(response);');
  } else {
    lines.push('        throw new Error(`HTTP ${response.status}`);');
  }
  lines.push('    }');
}

function collectRecordKeys(ir: IR): Set<string> {
  const keys = new Set<string>();
  for (const m of ir.models) {
    for (const f of m.fields) {
      if (f.type.kind === 'record') {
        keys.add(f.name);
        keys.add(snakeToCamel(f.name));
      }
    }
  }
  return keys;
}

/**
 * Fields of request bodies that take any JSON: what is inside belongs to the
 * caller, so it goes out with the keys it has. Only requests: a free-form field
 * of a response is read with its keys in camelCase, as it always was.
 */
function collectFreeFormKeys(ir: IR): Set<string> {
  const models = new Map(ir.models.map((m) => [m.name, m]));
  const keys = new Set<string>();
  const seen = new Set<string>();
  const visit = (ft: IRFieldType | undefined): void => {
    if (!ft) return;
    if (ft.ref) visitModel(ft.ref);
    visit(ft.items);
    visit(ft.valueType);
    ft.members?.forEach(visit);
  };
  const visitModel = (name: string): void => {
    const model = models.get(name);
    if (!model || seen.has(name)) return;
    seen.add(name);
    for (const f of model.fields) {
      if (f.type.kind === 'record' && f.type.valueType?.primitive === 'any') {
        keys.add(f.name);
        keys.add(snakeToCamel(f.name));
      }
      visit(f.type);
    }
  };
  for (const service of ir.services) {
    for (const op of service.operations) {
      if (op.requestBody?.schemaRef) visitModel(op.requestBody.schemaRef);
    }
  }
  return keys;
}

function hasDirectCustomUnionField(model: IRModel, customUnionNames: Set<string>): boolean {
  return model.fields.some((field) =>
    (field.type.kind === 'union' || field.type.kind === 'model')
    && !!field.type.ref
    && customUnionNames.has(field.type.ref),
  );
}

function renderTransformExpr(
  ft: IRFieldType,
  mode: 'deserialize' | 'serialize',
  valueName: string,
  customUnionNames: Set<string>,
): string {
  const typeFn = mode === 'deserialize' ? 'deserializeType' : 'serializeType';
  const valueFn = mode === 'deserialize' ? 'deserialize' : 'serialize';
  const arrayFn = mode === 'deserialize' ? 'deserializeArray' : 'serializeArray';
  const recordFn = mode === 'deserialize' ? 'deserializeRecordWith' : 'serializeRecordWith';

  switch (ft.kind) {
    case 'model':
    case 'union':
      // A value union takes the member of the JSON kind the value has.
      if (ft.kind === 'union' && ft.valueUnion && ft.members) {
        const list = ft.members.find((m) => m.kind === 'array');
        const object = ft.members.find((m) => m.kind === 'model');
        let expr = `${valueFn}(${valueName})`;
        if (object) {
          expr = `(${valueName} !== null && typeof ${valueName} === "object" && !Array.isArray(${valueName}) ? ${renderTransformExpr(object, mode, valueName, customUnionNames)} : ${expr})`;
        }
        if (list) expr = `(Array.isArray(${valueName}) ? ${renderTransformExpr(list, mode, valueName, customUnionNames)} : ${expr})`;
        return expr;
      }
      if (ft.ref && customUnionNames.has(ft.ref)) return `${valueFn}(${valueName})`;
      return ft.ref ? `${typeFn}(${JSON.stringify(ft.ref)}, ${valueName})` : `${valueFn}(${valueName})`;
    case 'array':
      return `${arrayFn}(${valueName}, (item) => ${renderTransformExpr(ft.items!, mode, 'item', customUnionNames)})`;
    case 'record':
      return `${recordFn}(${valueName}, (entryValue) => ${renderTransformExpr(ft.valueType!, mode, 'entryValue', customUnionNames)})`;
    default:
      return `${valueFn}(${valueName})`;
  }
}

function emitObjectTransform(
  lines: string[],
  name: string,
  fields: IRField[],
  mode: 'deserialize' | 'serialize',
  hasRecords: boolean,
  customUnionNames: Set<string>,
): void {
  const fnName = `${mode}${name}`;
  const fallback = mode === 'deserialize'
    ? hasRecords
      ? '[ck, RECORD_KEYS.has(ck) ? deserializeRecordWith(v, deserialize) : deserialize(v)]'
      : '[ck, deserialize(v)]'
    : hasRecords
      ? '[camelToSnake(k), RECORD_KEYS.has(k) ? serializeRecordWith(v, serialize) : serialize(v)]'
      : '[camelToSnake(k), serialize(v)]';

  lines.push(`function ${fnName}(obj: unknown): unknown {`);
  lines.push(`  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return ${mode}(obj);`);
  lines.push('  return Object.fromEntries(');
  lines.push('    Object.entries(obj)');
  if (mode === 'serialize') lines.push('      .filter(([, v]) => v !== undefined)');
  lines.push('      .map(([k, v]) => {');
  if (mode === 'deserialize') {
    lines.push('        const ck = snakeToCamel(k);');
    lines.push('        switch (ck) {');
    for (const field of fields) {
      const sdkName = fieldSdkName(field);
      lines.push(`          case ${JSON.stringify(sdkName)}:`);
      lines.push(`            return [ck, ${renderTransformExpr(field.type, mode, 'v', customUnionNames)}];`);
    }
  } else {
    lines.push('        switch (k) {');
    for (const field of fields) {
      const sdkName = fieldSdkName(field);
      lines.push(`          case ${JSON.stringify(sdkName)}:`);
      lines.push(`            return [camelToSnake(k), ${renderTransformExpr(field.type, mode, 'v', customUnionNames)}];`);
    }
  }
  lines.push('          default:');
  lines.push(`            return ${fallback};`);
  lines.push('        }');
  lines.push('      }),');
  lines.push('  );');
  lines.push('}');
  lines.push('');
}

function emitCustomUnionTransforms(_lines: string[], _ir: IR): void {}

function generateUtils(ir: IR): string {
  const recordKeys = collectRecordKeys(ir);
  const customUnionNames = new Set(ir.unions.filter((u) => u.unionDeserializer).map((u) => u.name));
  const targetModels = ir.models.filter((m) => hasDirectCustomUnionField(m, customUnionNames));

  const lines: string[] = [
    'function snakeToCamel(str: string): string {',
    '  const camel = str.replace(/[-_]([a-zA-Z])/g, (_, c) => c.toUpperCase());',
    '  return camel.charAt(0).toLowerCase() + camel.slice(1);',
    '}',
    '',
    'function camelToSnake(str: string): string {',
    '  return str',
    '    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")',
    '    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")',
    '    .toLowerCase();',
    '}',
    '',
  ];
  const hasRecords = recordKeys.size > 0;
  if (hasRecords) {
    const keyList = [...recordKeys].map((k) => JSON.stringify(k)).join(', ');
    lines.push(`const RECORD_KEYS = new Set([${keyList}]);`);
    lines.push('');
  }
  const freeFormKeys = collectFreeFormKeys(ir);
  const serializeRecord = 'RECORD_KEYS.has(k) ? serializeRecordWith(v, serialize) : serialize(v)';
  if (freeFormKeys.size > 0) {
    const keyList = [...freeFormKeys].map((k) => JSON.stringify(k)).join(', ');
    lines.push('/** Request fields that take any JSON: it goes out as it is. */');
    lines.push(`const FREE_FORM_KEYS = new Set([${keyList}]);`);
    lines.push('');
  }
  lines.push('function deserializeArray(obj: unknown, mapItem: (item: unknown) => unknown): unknown {');
  lines.push('  return Array.isArray(obj) ? obj.map(mapItem) : deserialize(obj);');
  lines.push('}');
  lines.push('');
  lines.push('function serializeArray(obj: unknown, mapItem: (item: unknown) => unknown): unknown {');
  lines.push('  return Array.isArray(obj) ? obj.map(mapItem) : serialize(obj);');
  lines.push('}');
  lines.push('');
  lines.push('function deserializeRecordWith(obj: unknown, mapValue: (value: unknown) => unknown): unknown {');
  lines.push('  if (obj !== null && typeof obj === "object" && !Array.isArray(obj)) {');
  lines.push('    return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, mapValue(v)]));');
  lines.push('  }');
  lines.push('  return deserialize(obj);');
  lines.push('}');
  lines.push('');
  lines.push('function serializeRecordWith(obj: unknown, mapValue: (value: unknown) => unknown): unknown {');
  lines.push('  if (obj !== null && typeof obj === "object" && !Array.isArray(obj)) {');
  lines.push('    return Object.fromEntries(');
  lines.push('      Object.entries(obj)');
  lines.push('        .filter(([, v]) => v !== undefined)');
  lines.push('        .map(([k, v]) => [k, mapValue(v)]),');
  lines.push('    );');
  lines.push('  }');
  lines.push('  return serialize(obj);');
  lines.push('}');
  lines.push('');
  lines.push(
    'export function deserialize(obj: unknown): unknown {',
    '  if (Array.isArray(obj)) return obj.map(deserialize);',
    '  if (obj !== null && typeof obj === "object") {',
    '    return Object.fromEntries(',
    hasRecords
      ? '      Object.entries(obj).map(([k, v]) => {\n        const ck = snakeToCamel(k);\n        return [ck, RECORD_KEYS.has(ck) ? deserializeRecordWith(v, deserialize) : deserialize(v)];\n      }),' 
      : '      Object.entries(obj).map(([k, v]) => [snakeToCamel(k), deserialize(v)]),',
    '    );',
    '  }',
    '  return obj;',
    '}',
    '',
    'export function serialize(obj: unknown): unknown {',
    '  if (Array.isArray(obj)) return obj.map(serialize);',
    '  if (obj !== null && typeof obj === "object") {',
    '    return Object.fromEntries(',
    '      Object.entries(obj)',
    '        .filter(([, v]) => v !== undefined)',
    hasRecords
      ? `        .map(([k, v]) => [camelToSnake(k), ${freeFormKeys.size > 0 ? `FREE_FORM_KEYS.has(k) ? v : ${serializeRecord}` : serializeRecord}]),`
      : '        .map(([k, v]) => [camelToSnake(k), serialize(v)]),',
    '    );',
    '  }',
    '  return obj;',
    '}',
    '',
  );

  for (const model of targetModels) {
    emitObjectTransform(lines, model.name, model.fields, 'deserialize', hasRecords, customUnionNames);
  }

  emitCustomUnionTransforms(lines, ir);

  lines.push('const TYPE_DESERIALIZERS: Record<string, (obj: unknown) => unknown> = {');
  for (const model of targetModels) lines.push(`  ${JSON.stringify(model.name)}: deserialize${model.name},`);
  lines.push('};');
  lines.push('');
  lines.push('export function deserializeType(type: string, obj: unknown): unknown {');
  lines.push('  return (TYPE_DESERIALIZERS[type] ?? deserialize)(obj);');
  lines.push('}');
  lines.push('');
  lines.push('export function serializeType(_type: string, obj: unknown): unknown {');
  lines.push('  return serialize(obj);');
  lines.push('}');
  if (hasFormBody(ir)) {
    lines.push('');
    lines.push('/** A form body (`application/x-www-form-urlencoded`) from a serialized request: empty fields are left out. */');
    lines.push('export function toFormBody(value: Record<string, unknown>): URLSearchParams {');
    lines.push('  const form = new URLSearchParams();');
    lines.push('  for (const [key, item] of Object.entries(value)) {');
    lines.push('    if (item !== undefined && item !== null) form.set(key, String(item));');
    lines.push('  }');
    lines.push('  return form;');
    lines.push('}');
  }

  return [...lines,
    '',
    'const MAX_RETRIES = 3;',
    '// Only the daily chat limit and the hour-long ban wait longer than a minute.',
    'const MAX_RETRY_AFTER_MS = 60_000;',
    'const RETRYABLE_5XX = new Set([500, 502, 503, 504]);',
    '// A 5xx says nothing about whether the server already applied the request.',
    '// These methods are safe to repeat. A retried POST or PATCH could apply',
    '// twice: POST /messages would send the message again, and the API has no',
    '// idempotency key. 429 is safe for any method: the request was rejected',
    '// before it was processed.',
    'const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "OPTIONS", "PUT", "DELETE"]);',
    '',
    '// Retry-After is a minimum, not an estimate: waiting less lands the retry',
    '// inside a window that is still closed. Jitter only upwards.',
    'function jitter(delay: number): number {',
    '  return delay * (1 + Math.random() * 0.25);',
    '}',
    '',
    '// A 504 with the code `timeout` is a search the server stopped because the',
    '// query is too heavy: the same query would time out again, so it goes back',
    '// to the caller at once. A 504 from a proxy has no such code and is retried.',
    '// The body is read from a clone, so the caller can still read it.',
    'async function isQueryTimeout(response: Response): Promise<boolean> {',
    '  if (response.status !== 504) return false;',
    '  try {',
    '    const body = (await response.clone().json()) as { errors?: unknown } | null;',
    '    const errors = body?.errors;',
    '    return Array.isArray(errors) && errors.some((error) => (error as { code?: unknown } | null)?.code === "timeout");',
    '  } catch {',
    '    return false;',
    '  }',
    '}',
    '',
    'export async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {',
    '  const method = (init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();',
    '  for (let attempt = 0; ; attempt++) {',
    '    const response = await fetch(input, init);',
    '    if (response.status === 429 && attempt < MAX_RETRIES) {',
    '      const header = response.headers.get("retry-after");',
    '      const retryAfterMs = header ? Number(header) * 1000 : NaN;',
    '      // A long pause is the daily chat limit or an hour-long ban. Retrying it',
    '      // is pointless, and an early retry doubles the pause: hand the response',
    '      // back so the caller can schedule the work itself.',
    '      if (Number.isFinite(retryAfterMs) && retryAfterMs > MAX_RETRY_AFTER_MS) {',
    '        return response;',
    '      }',
    '      const delay = Number.isFinite(retryAfterMs) ? retryAfterMs : 1000 * Math.pow(2, attempt);',
    '      await new Promise((r) => setTimeout(r, jitter(delay)));',
    '      continue;',
    '    }',
    '    if (',
    '      RETRYABLE_5XX.has(response.status) &&',
    '      IDEMPOTENT_METHODS.has(method) &&',
    '      attempt < MAX_RETRIES &&',
    '      !(await isQueryTimeout(response))',
    '    ) {',
    '      const delay = 1000 * (attempt + 1);',
    '      await new Promise((r) => setTimeout(r, jitter(delay)));',
    '      continue;',
    '    }',
    '    return response;',
    '  }',
    '}',
    '',
  ].join('\n');
}

// ── Examples ──────────────────────────────────────────────────────────

function tsLiteral(
  ft: IRFieldType,
  ir: IR,
  models: Map<string, IRModel>,
  visited: Set<string> = new Set(),
  indent: number = 0,
): string {
  if (ft.example !== undefined) {
    if (ft.kind === 'primitive') {
      if ((ft.primitive === 'integer' || ft.primitive === 'number') && typeof ft.example === 'number') return String(ft.example);
      if (ft.primitive === 'boolean' && typeof ft.example === 'boolean') return String(ft.example);
      if (ft.primitive === 'string' && typeof ft.example === 'string') return JSON.stringify(ft.example);
    }
    if (ft.kind === 'enum' && typeof ft.example === 'string') {
      const e = ir.enums.find((en) => en.name === ft.ref);
      const member = e?.members.find((m) => m.value === ft.example);
      if (e && member) return `${e.name}.${enumMemberName(member.value)}`;
    }
  }
  switch (ft.kind) {
    case 'primitive': {
      if (ft.primitive === 'integer' || ft.primitive === 'number') return ft.primitive === 'integer' ? '123' : '1.5';
      if (ft.primitive === 'boolean') return 'true';
      if (ft.primitive === 'any') return '{}';
      if (ft.primitive === 'string') {
        if (ft.format === 'date-time') return '"2024-01-01T00:00:00Z"';
        if (ft.format === 'date') return '"2024-01-01"';
      }
      return '"example"';
    }
    case 'enum': {
      const e = ir.enums.find((en) => en.name === ft.ref);
      if (e && e.members.length > 0) {
        return `${e.name}.${enumMemberName(e.members[0].value)}`;
      }
      return `${ft.ref ?? 'unknown'}`;
    }
    case 'model': {
      const u = ir.unions.find((un) => un.name === ft.ref);
      if (u && u.memberRefs.length > 0) {
        return tsModelLiteral(u.memberRefs[0], ir, models, visited, indent);
      }
      return tsModelLiteral(ft.ref ?? 'unknown', ir, models, visited, indent);
    }
    case 'array':
      return `[${tsLiteral(ft.items!, ir, models, visited, indent)}]`;
    case 'record':
      return `{ key: ${tsLiteral(ft.valueType!, ir, models, visited, indent)} }`;
    case 'union': {
      if (ft.valueUnion && ft.members) return tsLiteral(ft.members[0], ir, models, visited, indent);
      const u = ir.unions.find((un) => un.name === ft.ref);
      if (u && u.memberRefs.length > 0) {
        return tsModelLiteral(u.memberRefs[0], ir, models, visited, indent);
      }
      return `${ft.ref ?? 'unknown'}`;
    }
    case 'literal':
      return `"${ft.literalValue}"`;
    case 'binary':
      return 'new Blob([])';
  }
}

function tsModelLiteral(
  modelName: string,
  ir: IR,
  models: Map<string, IRModel>,
  visited: Set<string>,
  indent: number = 0,
): string {
  if (visited.has(modelName)) return '{}';
  const model = models.get(modelName);
  if (!model || model.fields.length === 0) return '{}';

  const nextVisited = new Set(visited);
  nextVisited.add(modelName);

  const isCyclic = (f: IRField) =>
    f.type.kind === 'model' && f.type.ref != null && nextVisited.has(f.type.ref);
  const fields = model.fields.filter(
    (f) => (f.type.kind !== 'binary' || f.required) && !(isCyclic(f) && (!f.required || f.nullable)),
  );
  if (fields.length === 0) return '{}';

  const multiLine = fields.length > 2;
  const childIndent = indent + 1;
  const pad = '  '.repeat(childIndent);
  const closePad = '  '.repeat(indent);

  const entries = fields.map((f) => {
    const name = fieldSdkName(f);
    const value = tsLiteral(f.type, ir, models, nextVisited, childIndent);
    return `${name}: ${value}`;
  });

  const hasMultiLineChild = entries.some((e) => e.includes('\n'));
  if (multiLine || hasMultiLineChild) {
    return `{\n${entries.map((e) => `${pad}${e}`).join(',\n')}\n${closePad}}`;
  }
  return `{ ${entries.join(', ')} }`;
}

function tsFingerprint(
  ft: IRFieldType,
  ir: IR,
  models: Map<string, IRModel>,
  visited: Set<string> = new Set(),
): string {
  switch (ft.kind) {
    case 'primitive':
      return tsPrimitive(ft);
    case 'enum':
      return ft.ref ?? 'unknown';
    case 'model': {
      const model = models.get(ft.ref!);
      if (!model || visited.has(ft.ref!)) return ft.ref ?? 'unknown';
      return tsModelFingerprint(model, ir, models, visited);
    }
    case 'array':
      return `${tsFingerprint(ft.items!, ir, models, visited)}[]`;
    case 'record':
      return `Record<string, ${tsFingerprint(ft.valueType!, ir, models, visited)}>`;
    case 'union':
      if (ft.valueUnion && ft.members) return ft.members.map((m) => tsFingerprint(m, ir, models, visited)).join(' | ');
      return ft.ref ?? 'unknown';
    case 'literal':
      return 'string';
    case 'binary':
      return 'Blob';
  }
}

function tsModelFingerprint(
  model: IRModel,
  ir: IR,
  models: Map<string, IRModel>,
  visited: Set<string>,
): string {
  const nextVisited = new Set(visited);
  nextVisited.add(model.name);

  const fields = model.fields.map((f) => {
    const name = fieldSdkName(f);
    const type = tsFingerprint(f.type, ir, models, nextVisited);
    const opt = !f.required ? '?' : '';
    const nul = f.nullable ? ' | null' : '';
    return `${name}${opt}: ${type}${nul}`;
  });

  return `${model.name}({ ${fields.join(', ')} })`;
}

function tsBuildOutputFingerprint(
  op: IROperation,
  ir: IR,
  models: Map<string, IRModel>,
): string | null {
  const resp = op.successResponse;
  if (resp.isRedirect) return 'string';
  if (resp.isBinary) return 'Blob';
  if (!resp.hasBody) return null;

  if (resp.isList && resp.responseRef) {
    const rt = ir.responses.find((r) => r.name === resp.responseRef);
    if (rt) {
      const parts: string[] = [];
      parts.push(`data: ${rt.dataRef}[]`);
      if (rt.metaRef) {
        const opt = rt.metaIsRequired ? '' : '?';
        parts.push(`meta${opt}: ${rt.metaRef}`);
      }
      return `${rt.name}({ ${parts.join(', ')} })`;
    }
  }

  // A single object with meta: both sides spelled out, the object as an unwrapped method shows it.
  if (resp.isSingleWithMeta && resp.responseRef) {
    const rt = ir.responses.find((r) => r.name === resp.responseRef);
    if (rt) {
      const fp = (ref: string): string => {
        const model = models.get(ref);
        return model ? tsModelFingerprint(model, ir, models, new Set()) : ref;
      };
      const parts: string[] = [`data: ${fp(rt.dataRef)}`];
      if (rt.metaRef) {
        const opt = rt.metaIsRequired ? '' : '?';
        parts.push(`meta${opt}: ${fp(rt.metaRef)}`);
      }
      return `${rt.name}({ ${parts.join(', ')} })`;
    }
  }

  if (resp.dataRef) {
    const model = models.get(resp.dataRef);
    if (model) return tsModelFingerprint(model, ir, models, new Set());
    return resp.dataRef;
  }

  return 'unknown';
}

function tsBuildOperationExample(
  op: IROperation,
  ir: IR,
  models: Map<string, IRModel>,
  serviceProp: string,
  inlineAsObject: Set<string> = new Set(),
): { usage: string; output: string | null; imports: string[] } {
  const args: { name: string; value: string }[] = [];
  const imports = new Set<string>();

  if (op.externalUrl) {
    args.push({ name: op.externalUrl, value: '"https://example.com"' });
  }

  for (const p of op.pathParams) {
    args.push({ name: p.sdkName, value: tsLiteral(p.type, ir, models) });
    for (const r of collectTypeRefs(p.type, ir, models)) imports.add(r);
  }

  if (op.requestBody) {
    const rb = op.requestBody;
    const body = bodyExample(rb, ir, models);
    if (shouldUnwrapBody(rb) && rb.unwrapField) {
      const sdkName = snakeToCamel(rb.unwrapField.name);
      args.push({ name: sdkName, value: tsLiteral(body.type, body.ir, body.models) });
      for (const r of collectTypeRefs(body.type, body.ir, body.models)) imports.add(r);
    } else if (rb.schemaRef) {
      args.push({ name: 'request', value: tsLiteral(body.type, body.ir, body.models) });
      for (const r of collectTypeRefs(body.type, body.ir, body.models)) imports.add(r);
    }
  }

  // Query params become a single object argument
  const queryEntries: { name: string; value: string }[] = [];
  for (const p of op.queryParams) {
    queryEntries.push({ name: p.sdkName, value: tsLiteral(p.type, ir, models) });
    for (const r of collectTypeRefs(p.type, ir, models)) imports.add(r);
  }

  // Build declarations and call arguments
  const declarations: string[] = [];
  const callArgs: string[] = [];

  for (const { name, value } of args) {
    if (value.includes('{') || value.includes('[')) {
      const typeName = name === 'request' && op.requestBody?.schemaRef
        ? op.requestBody.schemaRef
        : null;
      const typeAnnotation = typeName ? `: ${typeName}` : '';
      declarations.push(`const ${name}${typeAnnotation} = ${value}`);
      callArgs.push(name);
    } else {
      callArgs.push(value);
    }
  }

  if (queryEntries.length > 0) {
    const multiLine = queryEntries.length > 2;
    if (multiLine) {
      const inner = queryEntries.map((e) => `  ${e.name}: ${e.value}`).join(',\n');
      callArgs.push(`{\n${inner}\n}`);
    } else {
      const inner = queryEntries.map((e) => `${e.name}: ${e.value}`).join(', ');
      callArgs.push(`{ ${inner} }`);
    }
  }

  const output = tsBuildOutputFingerprint(op, ir, models);
  // Every method returns a Promise: without await the example would hand back the Promise, not the data.
  const rawCall = `await client.${serviceProp}.${op.methodName}(${callArgs.join(', ')})`;
  const call = output ? `const response = ${rawCall}` : rawCall;
  const usage = declarations.length > 0
    ? [...declarations, call].join('\n')
    : call;

  // A nested object written inline in types.ts has no exported name to import.
  return { usage, output, imports: [...imports].filter((name) => !inlineAsObject.has(name)).sort() };
}

function generateExamples(ir: IR): string {
  const models = buildModelIndex(ir);
  const inlineAsObject = buildInlineAsObjectSet(ir);
  const result: Record<string, object> = {};

  result['Client_Init'] = {
    usage: 'const client = new PachcaClient("YOUR_TOKEN")',
    imports: ['PachcaClient'],
  };

  for (const svc of ir.services) {
    if (svc.deprecated) continue; // backward-compat alias service — document new names only
    const serviceProp = tagToProperty(svc.tag);
    for (const op of svc.operations) {
      if (op.isAlias) continue; // alias op — documented under its new service
      const ex = tsBuildOperationExample(op, ir, models, serviceProp, inlineAsObject);
      const entry: Record<string, unknown> = { usage: ex.usage };
      if (ex.output) entry.output = ex.output;
      if (ex.imports.length > 0) entry.imports = ex.imports;
      const named = namedBodyExamples(op, (o) => tsBuildOperationExample(o, ir, models, serviceProp, inlineAsObject));
      if (named) entry.examples = named;
      result[op.operationId] = entry;
      if (op.methodName === 'getWebhookEvents' && op.successResponse.dataRef === 'WebhookEvent') {
        result[`${op.operationId}_pollWebhookEvents`] = {
          usage: `for await (const event of client.${serviceProp}.pollWebhookEvents({ intervalMs: 5_000 })) {\n  console.log(event)\n}`,
        };
        result[`${op.operationId}_pollWebhookPayloads`] = {
          usage: `for await (const payload of client.${serviceProp}.pollWebhookPayloads({ intervalMs: 5_000 })) {\n  console.log(payload)\n}`,
        };
      }
    }
  }

  return JSON.stringify(result, null, 2) + '\n';
}

// ── Main ─────────────────────────────────────────────────────────────

export class TypeScriptGenerator implements LanguageGenerator {
  readonly dirName = 'ts';

  generate(sharedIr: IR, options?: GenerateOptions): GeneratedFile[] {
    const ir = withPrimitiveData(sharedIr, (ft) => tsType(ft, { allModels: new Map(), inlineAsObject: new Set() }));
    const files: GeneratedFile[] = [];
    files.push({ path: 'types.ts', content: generateTypes(ir) });
    const client = generateClient(ir);
    files.push({ path: 'client.ts', content: client.content });
    if (client.needsUtils) files.push({ path: 'utils.ts', content: generateUtils(ir) });
    if (options?.examples) {
      files.push({ path: 'examples.json', content: generateExamples(ir) });
    }
    return files;
  }
}
