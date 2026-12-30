// The setup's look at an app's start page (test-ids.mjs, as apply wrote it into the project), on a page of our own: the
// live demo app answered the script with a 403 on GitHub's runners. From the project's root: node start-page.mjs

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';

const SCRIPT = '.claude/skills/simpright-setup/scripts/test-ids.mjs';
// Drawn by a script after the page has loaded, as many apps do.
const PAGE = `<!doctype html><title>Shop</title><main></main>
<script>
  setTimeout(() => {
    document.querySelector('main').innerHTML = '<a data-qa="cart"></a><a data-qa="menu"></a><input data-testid="search">';
  }, 300);
</script>`;
const EXPECTED = 'data-qa on 2 element(s), data-testid on 1 element(s)';

const server = createServer((_, response) => response.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  const run = spawn(process.execPath, [SCRIPT, `${url}?token=secret`], { stdio: ['ignore', 'pipe', 'inherit'] });
  let output = '';
  run.stdout.on('data', (chunk) => (output += chunk));
  run.on('close', (code) => {
    server.close();
    console.log(output.trim());
    if (code !== 0 || output.trim() !== `${url}: ${EXPECTED}`) {
      console.error(`Expected ${url}: ${EXPECTED} (exit code ${code})`);
      process.exitCode = 1;
    }
  });
});
