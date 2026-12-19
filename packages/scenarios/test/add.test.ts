// simpright-scenarios add on a copy of the sample project: what a request may do to its files, and what it may not.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readConfig } from 'simpright/config';
import { parse } from 'yaml';
import { KIT, sampleProject, type Project } from '../../../test/helpers.ts';
import { addScenario } from '../src/add.ts';
import { validateScenarios } from '../src/validate.ts';

const CLI = path.join(KIT, 'packages/scenarios/dist/cli.js');
const CART_FILE = 'test-scenarios/ui/cart/add-to-cart.yml';
const NEW_FILE = 'test-scenarios/ui/cart/remove-from-cart.yml';

let project: Project;
beforeEach(() => {
  project = sampleProject();
});
afterEach(() => project.dispose());

/** A request's YAML, as the Submit Scenario page writes it. */
const request = (scenario = '', suite = 'Remove from cart') =>
  `suite: ${suite}\ntags: ["@cart"]\nscenarios:\n  - id: UI-006\n    name: Removing the last product empties the cart\n    status: manual\n${scenario || '    steps:\n      - Remove the product.\n      - Verify the cart is empty.\n'}`;

/** Every file of the project with its text, to see that nothing changed. */
function snapshot(): Map<string, string> {
  const files = (readdirSync(project.root, { recursive: true, withFileTypes: true }) as { isFile(): boolean; parentPath: string; name: string }[]).filter((entry) => entry.isFile() && !entry.parentPath.includes('node_modules'));
  return new Map(files.map((entry) => [path.join(entry.parentPath, entry.name), readFileSync(path.join(entry.parentPath, entry.name), 'utf8')]));
}

/** The request is refused with problems that match, and no file or folder is left behind. */
function refused(file: string, yaml: string, ...expected: RegExp[]) {
  const before = snapshot();
  const { added, problems, projectProblems } = addScenario(project.root, { file, yaml });
  assert.equal(added, undefined);
  assert.deepEqual(projectProblems, []);
  assert.equal(problems.length, expected.length, problems.join('\n'));
  expected.forEach((pattern, i) => assert.match(problems[i]!, pattern));
  assert.deepEqual(snapshot(), before, 'the files are as they were');
}

const valid = () => assert.deepEqual(validateScenarios(project.root, readConfig(project.root)).problems, []);

describe('simpright-scenarios add', () => {
  it('adds the scenario at the end of an existing suite, and keeps the rest of the file byte for byte', () => {
    const before = project.read(CART_FILE);
    const eol = before.includes('\r\n') ? '\r\n' : '\n';
    const result = addScenario(project.root, { file: CART_FILE, yaml: request('', 'Another name') });
    assert.deepEqual(result.added, { id: 'UI-006', name: 'Removing the last product empties the cart', layer: 'ui', file: CART_FILE, newFile: false });
    const after = project.read(CART_FILE);
    assert.ok(after.startsWith(before), "the suite's own name, tags and scenarios stay");
    assert.equal(
      after.slice(before.length),
      ['  - id: UI-006', '    name: Removing the last product empties the cart', '    status: manual', '    steps:', '      - Remove the product.', '      - Verify the cart is empty.', ''].join(eol),
    );
    valid();
  });

  for (const eol of ['\n', '\r\n']) {
    it(`keeps ${JSON.stringify(eol)} line endings, another indentation, and a file without a final newline`, () => {
      const text = ['suite: Cart page', 'tags: ["@cart"]', 'scenarios:', '# the cart', '- id: UI-010', '  name: Something', '  status: manual', '  steps:', '  - Verify something.'].join(eol);
      project.write(NEW_FILE, text);
      const { added } = addScenario(project.root, { file: NEW_FILE, yaml: request() });
      assert.equal(added?.id, 'UI-011');
      const after = project.read(NEW_FILE);
      assert.ok(after.startsWith(`${text}${eol}- id: UI-011${eol}  name: `), after);
      assert.equal(after.split('\n').length - 1, after.split(eol).length - 1, 'one kind of line ending');
      valid();
    });
  }

  it('writes a new suite with the schema comment and the tag of its area', () => {
    const { added } = addScenario(project.root, { file: NEW_FILE, yaml: request().replace('@cart', '@smoke') });
    assert.equal(added?.newFile, true);
    assert.ok(project.read(NEW_FILE).startsWith('# yaml-language-server: $schema=../../../node_modules/@simpright/scenarios/schemas/scenarios.schema.json\nsuite: Remove from cart\ntags: ["@cart"]\nscenarios:\n  - id: UI-006\n'));
    const api = 'test-scenarios/api/products/post-products.yml';
    assert.equal(addScenario(project.root, { file: api, yaml: request('', 'Products API') }).added?.id, 'API-0006');
    assert.match(project.read(api), /tags: \["@products-api"\]/);
    valid();
  });

  it('adds a new area to simpright.yml, in a list on one line or on many, with its comments', () => {
    const file = (area: string) => `test-scenarios/ui/${area}/buy-one.yml`;
    project.edit('simpright.yml', 'areas: [products, cart]', 'areas: [products, cart]   # the folders, as on the site');
    assert.equal(addScenario(project.root, { file: file('gift-cards'), yaml: request() }).added?.newArea, 'gift-cards');
    assert.match(project.read('simpright.yml'), /areas: \[products, cart, gift-cards\] {3}# the folders, as on the site\r?\n/);
    valid();
    project.edit('simpright.yml', '  areas: [products, cart, gift-cards]   # the folders, as on the site\n', '  areas:\n    - products\n    - cart # the cart page\n    - gift-cards # new\n');
    addScenario(project.root, { file: file('orders'), yaml: request('', 'Orders') });
    assert.match(project.read('simpright.yml'), /\r?\n {4}- gift-cards # new\r?\n {4}- orders\r?\n {2}bugs:/);
    valid();
  });

  it('takes the next free ID, and none that another request holds', () => {
    const { added } = addScenario(project.root, { file: NEW_FILE, yaml: request(), taken: ['UI-006', 'UI-007', 'API-0006'] });
    assert.equal(added?.id, 'UI-008');
  });

  it('keeps every text as it was typed', () => {
    const texts = ['Click "Add to cart": it\'s there', '# not a comment', '- a dash', 'a # b: c', '{ "a": [1] }', '*star* &and !bang %', 'true', '12', '`$(whoami)` ${{ github.token }}', 'Emoji 🛒 and é', '@someone', '? what'];
    const yaml = `suite: "S: 1"\nscenarios:\n  - name: ${JSON.stringify(texts[0])}\n    ref: [US-1, "docs/a.md#AC2"]\n    role: guest\n    preconditions: ${JSON.stringify(texts)}\n    steps: ${JSON.stringify([...texts, 'Verify it.'])}\n`;
    assert.ok(addScenario(project.root, { file: NEW_FILE, yaml }).added);
    const { suite, scenarios } = parse(project.read(NEW_FILE)) as { suite: string; scenarios: Record<string, unknown>[] };
    assert.equal(suite, 'S: 1');
    assert.deepEqual(scenarios[0], { id: 'UI-006', name: texts[0], ref: ['US-1', 'docs/a.md#AC2'], status: 'manual', role: 'guest', preconditions: texts, steps: [...texts, 'Verify it.'] });
    valid();
  });

  it('puts a text of several lines on one', () => {
    addScenario(project.root, { file: NEW_FILE, yaml: request('    steps:\n      - |\n        Remove\n        the product.\n      - Verify the cart is empty.\n') });
    assert.match(project.read(NEW_FILE), /\n {6}- Remove the product\.\n/);
  });

  it('refuses a path outside the scenario folders', () => {
    for (const file of ['../outside.yml', 'test-scenarios/ui/../../x.yml', 'test-scenarios/ui/cart/sub/x.yml', 'tests/ui/cart/x.yml', 'test-scenarios/mobile/cart/x.yml', 'test-scenarios/ui/cart/x.txt', '']) {
      refused(file, request(), /^The file must be test-scenarios\/<layer>\/<tag>\/<name>\.yml/);
    }
    refused('test-scenarios/ui/../x.yml', request(), /^The tag's name must be lower-case words/);
    refused('test-scenarios/ui/cart/..yml', request(), /^The file's name "\." must be lower-case words/);
    refused('test-scenarios/api/products/list-products.yml', request(), /^The file's name "list-products" must match \^\(get\|post\|put\|patch\|delete\)-products/);
  });

  it('refuses a request that is no scenario', () => {
    refused(NEW_FILE, 'a: [', /^The scenario isn't valid YAML: /);
    for (const yaml of ['', 'text', 'scenarios: []', 'scenarios: [1]', `${request()}  - name: Another\n    steps: [Verify it.]\n`]) refused(NEW_FILE, yaml, /^The request needs `scenarios` with exactly one scenario\.$/);
    refused(NEW_FILE, request('    steps:\n      - Remove the product.\n'), /^steps must have at least one step that starts with 'Verify '$/);
    refused(NEW_FILE, request('    preconditions: [Verify it.]\n    steps: [Verify it.]\n'), /^preconditions\/0 must not start with 'Verify ': a check is a step$/);
    refused(NEW_FILE, 'suite: Cart\nscenarios:\n  - name: ""\n', /^ must have required property 'steps'$|^must have required property 'steps'$/, /^name must NOT have fewer than 1 characters$/);
    refused(NEW_FILE, request().replace('suite: Remove from cart\n', ''), /^A new suite needs its name/);
  });

  it("refuses what a request can't set, a role the project doesn't have, and a name the suite has", () => {
    refused(NEW_FILE, request('    automatedIn: tests/x.spec.ts\n    tags: ["@smoke"]\n    steps: [Verify it.]\n'), /^automatedIn: a request can't set it/, /^tags: a request can't set it/);
    refused(NEW_FILE, request('    role: root\n    steps: [Verify it.]\n'), /^role root isn't one of default, guest \(simpright\.yml roles\)$/);
    refused('test-scenarios/ui/gifts/buy.yml', request('    role: root\n    steps: [Verify it.]\n'), /^role root isn't one of/);
    assert.ok(!existsSync(path.join(project.root, 'test-scenarios/ui/gifts')), "the new area's folder is gone too");
    refused(CART_FILE, request().replace('Removing the last product empties the cart', 'adding a product shows it in the cart'), /^UI-004 in this suite already has the name "Adding a product shows it in the cart"\.$/);
  });

  it("doesn't blame the request for a project that was invalid before", () => {
    project.write('test-scenarios/ui/cart/broken.yml', 'suite: Broken\n');
    const result = addScenario(project.root, { file: NEW_FILE, yaml: request() });
    assert.equal(result.added, undefined);
    assert.deepEqual(result.problems, []);
    assert.match(result.projectProblems.join('\n'), /broken\.yml: \/ must have required property/);
    assert.ok(!existsSync(path.join(project.root, NEW_FILE)));
  });

  it('has exit codes for added, a wrong request, usage and an invalid project', () => {
    const run = (...args: string[]) => spawnSync(process.execPath, [CLI, 'add', '--root', project.root, ...args], { encoding: 'utf8' });
    const file = path.join(project.root, 'request.yml');
    project.write('request.yml', request('    steps: [Remove it.]\n'));
    const wrong = run('--file', NEW_FILE, '--request', file);
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /nothing was added:\n {2}- steps must have at least one step/);
    project.write('request.yml', request());
    const added = run('--file', NEW_FILE, '--request', file, '--taken', 'UI-006', '--json');
    assert.equal(added.status, 0, added.stderr);
    assert.equal((JSON.parse(added.stdout) as { added: { id: string } }).added.id, 'UI-007');
    assert.equal(run('--file', NEW_FILE).status, 2);
    assert.equal(spawnSync(process.execPath, [CLI, 'validate', '--root', project.root, '--json'], { encoding: 'utf8' }).status, 2, "another command doesn't take its options");
    project.write('test-scenarios/ui/cart/broken.yml', 'suite: Broken\n');
    assert.equal(run('--file', NEW_FILE, '--request', file).status, 3);
  });
});
