// The reference of simpright.yml (docs/simpright-yml.md) is generated from the schema by scripts/config-reference.ts:
// the committed page must be what the schema gives now, and every key must have a description.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { REFERENCE_FILE, SCHEMA_FILE, renderConfigReference, type JsonSchema } from '../scripts/config-reference.ts';

const schema = JSON.parse(readFileSync(SCHEMA_FILE, 'utf8')) as JsonSchema;

describe('the simpright.yml reference', () => {
  it('is what the schema gives (npm run docs:build writes it)', () => {
    const committed = readFileSync(REFERENCE_FILE, 'utf8').replaceAll('\r\n', '\n');
    assert.equal(committed, renderConfigReference(schema), 'docs/simpright-yml.md is out of date: run npm run docs:build');
  });

  it('fails for a key without a description', () => {
    const changed = structuredClone(schema);
    delete changed.properties!.ci!.properties!.node!.description;
    assert.throws(() => renderConfigReference(changed), /no description for ci\.node/);
  });

  it('lists every key of the schema', () => {
    const page = renderConfigReference(schema);
    for (const key of ['template', 'paths.scenarios', 'ids.layers.<layer>.prefix', 'agents.liveApi.writes', 'parts.coverage.package', 'runs[].workflow', 'portal.healthThreshold.ui']) {
      assert.ok(page.includes(`\`${key}\``), `${key} is in the page`);
    }
  });
});
