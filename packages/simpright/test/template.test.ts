// The template's files and tags read from GitHub (src/template.ts): what is tried again, and what isn't.

import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import { fetchTemplateFile, newestTemplateTag } from '../src/template.ts';
import { skipWaits } from './waits.ts';

/** Reads a template file from a fetch that gives `answers` in turn: how it ended, the requests made and the waits between them. */
async function read(t: TestContext, answers: (Response | Error)[]): Promise<{ text?: string; error?: string; requests: number; waits: number[] }> {
  const waits = skipWaits(t);
  let requests = 0;
  const fetchFile = (async () => {
    const answer = answers[requests++] ?? assert.fail('one request too many');
    if (answer instanceof Error) throw answer;
    return answer;
  }) as typeof fetch;
  try {
    return { text: await fetchTemplateFile('v1.0.0', 'README.md', fetchFile), requests, waits };
  } catch (error) {
    return { error: (error as Error).message, requests, waits };
  }
}

const busy = () => new Response('', { status: 503, statusText: 'Backend.max_conn reached' });
const README = 'https://raw.githubusercontent.com/Zaytsman/SimpRightTemplate/refs/tags/v1.0.0/README.md';

describe('reading the template from GitHub', () => {
  it('tries again after a server error and after a failed connection', async (t) => {
    assert.deepEqual(await read(t, [busy(), new TypeError('fetch failed'), new Response('one\r\ntwo\r\n')]), { text: 'one\ntwo\n', requests: 3, waits: [500, 1500] });
  });

  it('gives up after three more tries, with the last answer', async (t) => {
    assert.deepEqual(await read(t, [busy(), busy(), busy(), busy()]), { error: `${README}: 503 Backend.max_conn reached`, requests: 4, waits: [500, 1500, 3000] });
  });

  it("doesn't try again for a file that isn't there, a refusal or a timeout", async (t) => {
    assert.deepEqual(await read(t, [new Response('', { status: 404 })]), { text: undefined, requests: 1, waits: [] });
    assert.deepEqual(await read(t, [new Response('', { status: 403, statusText: 'Forbidden' })]), { error: `${README}: 403 Forbidden`, requests: 1, waits: [] });
    assert.deepEqual(await read(t, [new DOMException('timed out', 'TimeoutError')]), { error: 'timed out', requests: 1, waits: [] });
  });

  it("does the same for GitHub's API", async (t) => {
    skipWaits(t);
    const answers = [busy(), Response.json([{ name: 'v1.2.0' }, { name: 'v1.10.0' }, { name: 'v2.0.0' }])];
    assert.equal(await newestTemplateTag(1, (async () => answers.shift()) as unknown as typeof fetch), 'v1.10.0');
    await assert.rejects(newestTemplateTag(1, (async () => new Response('', { status: 404 })) as typeof fetch), /tags\?per_page=100: 404 Not Found$/);
  });
});
