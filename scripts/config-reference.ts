// Writes docs/simpright-yml.md, the reference of simpright.yml, from the schema the simpright package ships
// (packages/simpright/simpright.schema.json): a section per top-level key with what uses it, and a table of its keys
// (type, whether it's required, the default, the description). The schema is the source: after a change to it, run
// `npm run docs:build`. test/config-reference.test.ts fails when the committed page isn't what this writes, and when a
// key has no description of its own.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = fileURLToPath(new URL('..', import.meta.url));
export const SCHEMA_FILE = path.join(KIT, 'packages/simpright/simpright.schema.json');
export const REFERENCE_FILE = path.join(KIT, 'docs/simpright-yml.md');

/** The part of JSON Schema that simpright.schema.json uses. */
export interface JsonSchema {
  title?: string;
  description?: string;
  type?: string | string[];
  enum?: unknown[];
  const?: unknown;
  default?: unknown;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  additionalProperties?: boolean | JsonSchema;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  $ref?: string;
  definitions?: Record<string, JsonSchema>;
}

/** What uses each top-level key: the commands and parts that read it. */
const USED_BY: Record<string, string> = {
  template: '`simpright doctor` (the core files against the template at this tag) and `simpright init` (the template files it may change).',
  project: 'the QA agents (`project.conventions`) and `simpright doctor` (the files exist).',
  paths:
    '`@simpright/scenarios`, `@simpright/portal`, `simpright init` (it moves the folders outside the core), `simpright apply` (the scenario and bug folders, `paths.wiki`), `simpright doctor` (the paths exist) and the QA agents.',
  commands: 'the QA agents, `simpright apply` (`typecheck` and `validateScenarios` in the `verify` job) and `simpright doctor` (`inspectUi` with the page inspector).',
  ids: '`@simpright/scenarios` (the file names, the IDs, the next free ones), `@simpright/portal` (the Test Cases and Bugs pages) and the QA agents.',
  roles: "`@simpright/scenarios` (a scenario's `role`), `simpright init` and the QA agents.",
  agents: 'the QA agents (with `parts.agents`), `@simpright/scenarios` (`agents.<layer>.knownIssue`) and `simpright doctor` (the exemplars exist).',
  parts: "`simpright apply` (what it writes), `simpright doctor` (the parts' rules) and `@simpright/portal` (its pages, `parts.wiki`).",
  core: '`simpright doctor` (what the core files import, and the files against the template).',
  ci: '`simpright apply` (the workflows, `.github/dependabot.yml`) and `simpright doctor`.',
  runs: "`simpright apply` (one caller workflow per run), `simpright doctor` (the runs against their workflows) and `@simpright/portal` (the dashboard's runs and trends).",
  portal: "`@simpright/portal` (the pages' text, the health cards) and `simpright doctor`.",
};

/** The name a map's key stands for in a key path, by the map's own path. */
const MAP_KEY: Record<string, string> = { 'ids.layers': '<layer>', 'ids.fileNames': '<layer>' };

interface Row {
  key: string;
  type: string;
  required: boolean;
  description: string;
}

/** The schema behind `$ref`s, merged with the referring schema's own fields (which win). */
function resolve(schema: JsonSchema, root: JsonSchema): JsonSchema {
  let current = schema;
  while (current.$ref) {
    const name = current.$ref.replace('#/definitions/', '');
    const { $ref: _ref, ...own } = current;
    current = { ...root.definitions?.[name], ...own };
  }
  return current;
}

/** A value in Markdown code. */
const code = (value: unknown) => `\`${String(JSON.stringify(value)).replaceAll('"', '')}\``;

/** The type of a key, in words. */
function typeText(schema: JsonSchema, root: JsonSchema): string {
  if (schema.$ref === '#/definitions/path') return 'path';
  if (schema.$ref === '#/definitions/code') return 'code (capitals)';
  const s = resolve(schema, root);
  if (s.const !== undefined) return code(s.const);
  if (s.enum) return s.enum.map(code).join(' | ');
  const alternatives = s.oneOf ?? s.anyOf;
  if (alternatives) return alternatives.map((alt) => typeText(alt, root)).join(' or ');
  if (s.type === 'array') return s.items ? `list of ${plural(typeText(s.items, root))}` : 'list';
  if (s.type === 'object') return typeof s.additionalProperties === 'object' && !s.properties ? 'map' : 'object';
  return Array.isArray(s.type) ? s.type.join(' or ') : (s.type ?? 'any');
}

function plural(type: string): string {
  if (type === 'path') return 'paths';
  if (type === 'object') return 'objects';
  if (/^(string|integer|number|boolean)$/.test(type)) return `${type}s`;
  return type;
}

/** The rows of every key under `schema`, depth first, in the schema's order. Collects keys without a description. */
function rows(schema: JsonSchema, at: string, root: JsonSchema, missing: string[], into: Row[] = []): Row[] {
  const s = resolve(schema, root);
  const objects = [s, ...(s.oneOf ?? []), ...(s.anyOf ?? [])].map((alt) => resolve(alt, root)).filter((alt) => alt.properties);
  for (const object of objects) {
    for (const [name, child0] of Object.entries(object.properties ?? {})) {
      const child = resolve(child0, root);
      const key = `${at}.${name}`;
      // The key's own description: a referenced definition's generic text ("Relative to the repo root.") doesn't count.
      if (!child0.description) missing.push(key);
      const parts = [child0.description ?? ''];
      if (child.default !== undefined) parts.push(`Default: ${code(child.default)}.`);
      into.push({ key, type: typeText(child0, root), required: object.required?.includes(name) ?? false, description: parts.join(' ').trim() });
      rows(child, key, root, missing, into);
      if (child.items) rows(child.items, `${key}[]`, root, missing, into);
      if (typeof child.additionalProperties === 'object') {
        const entry = MAP_KEY[key] ?? '<name>';
        const value = resolve(child.additionalProperties, root);
        if (value.properties) rows(value, `${key}.${entry}`, root, missing, into);
        else into.push({ key: `${key}.${entry}`, type: typeText(child.additionalProperties, root), required: false, description: '' });
      }
    }
  }
  return into;
}

/** Escapes `<` and `>` outside code spans, so GitHub doesn't take `<layer>` for an HTML tag. */
function prose(text: string): string {
  return text
    .split(/(`[^`]*`)/)
    .map((part) => (part.startsWith('`') ? part : part.replaceAll('<', '&lt;').replaceAll('>', '&gt;')))
    .join('');
}

/** Escapes what a Markdown table cell can't hold. */
const cell = (text: string) => prose(text).replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ');

/** The reference page for `schema`. Throws when a key has no description, or a top-level key no USED_BY line. */
export function renderConfigReference(schema: JsonSchema): string {
  const missing: string[] = [];
  const lines = [
    '<!-- Generated by scripts/config-reference.ts from packages/simpright/simpright.schema.json: change the schema, then run npm run docs:build. -->',
    '',
    '# `simpright.yml`',
    '',
    prose(`${schema.description ?? ''} Tests never read it: their config is \`src/envs/<ENV>.json\` and \`.env\`.`),
    '',
    'Its schema ships in the [`simpright`](../packages/simpright) package, and every command checks the file against it. Point your editor at it with a first line:',
    '',
    '```yaml',
    '# yaml-language-server: $schema=./node_modules/simpright/simpright.schema.json',
    '```',
    '',
    `Required at the top: ${(schema.required ?? []).map((key) => `\`${key}\``).join(', ')}. A key the schema doesn't list is refused, and a key that moved in a kit release stops every command with one line saying where it went (the [CHANGELOG](../CHANGELOG.md) has each release's steps).`,
    '',
    "This page is generated from the schema. What each part does with its keys is on the part's page, listed in the [README](../README.md).",
  ];
  for (const [key, top0] of Object.entries(schema.properties ?? {})) {
    const top = resolve(top0, schema);
    const usedBy = USED_BY[key];
    if (!usedBy) missing.push(`${key} (no USED_BY line in scripts/config-reference.ts)`);
    if (!top0.description) missing.push(key);
    const type = typeText(top0, schema);
    const kind = `${/^[aeiou]/.test(type) ? 'An' : 'A'} ${type}${schema.required?.includes(key) ? ', required' : ''}.`;
    lines.push('', `## \`${key}\``, '', prose(`${kind} ${top0.description ?? ''}`.trim()), '', `Used by ${usedBy ?? ''}`);
    const table = [...rows(top, key, schema, missing), ...(top.items ? rows(top.items, `${key}[]`, schema, missing) : [])];
    if (table.length > 0) {
      lines.push('', '| Key | Type | Required | Description |', '|---|---|---|---|');
      for (const row of table) lines.push(`| \`${row.key}\` | ${cell(row.type)} | ${row.required ? 'yes' : ''} | ${cell(row.description)} |`);
    }
  }
  if (missing.length > 0) throw new Error(`simpright.schema.json: no description for ${missing.join(', ')}`);
  return `${lines.join('\n')}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(REFERENCE_FILE, renderConfigReference(JSON.parse(readFileSync(SCHEMA_FILE, 'utf8')) as JsonSchema));
  console.log(`Wrote ${path.relative(KIT, REFERENCE_FILE)}`);
}
