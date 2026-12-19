// The submit-scenario action's reading and writing: what the issue says, and the texts that go to GitHub. Everything
// passes through files in the action's working folder, so the issue's text never meets a shell.
//
//   request.mjs number <event.json>       the number of the issue the event is about
//   request.mjs read <dir>                issue.json's state, number, file, request.yml, author, trusted and flagged
//   request.mjs count <dir>               how many of pulls.json are the author's open requests
//   request.mjs refuse <dir>              comment.md from result.json's problems
//   request.mjs accept <dir>              id, title and the pull request's body.md from result.json

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [command, ...args] = process.argv.slice(2);
const dir = args.at(-1);
const write = (name, text) => writeFileSync(path.join(dir, name), text);
const readText = (name) => readFileSync(path.join(dir, name), 'utf8');
const result = () => JSON.parse(readText('result.json'));
/** The pull request body's first line, which says whose request it is. */
const marker = (author) => `<!-- simpright-scenario author=${author} `;

/** The text under a form field's heading, up to the next field's ('' when it's missing or left empty). */
function field(body, label, next) {
  const [, rest = ''] = body.split(`### ${label}\n`);
  const text = (next ? rest.split(`\n### ${next}\n`)[0] : rest).trim();
  return text === '_No response_' ? '' : text;
}

/** The text without the code fences around it: the form's, and one the author may have pasted inside it. */
function unfenced(text) {
  const inner = /^(`{3,})[^\n]*\n([\s\S]*?)\n?\1\s*$/.exec(text)?.[2];
  return inner === undefined ? text : unfenced(inner.trim());
}

/**
 * The scenario's name for the pull request's title, which lands in the merge commit: without what GitHub acts on there,
 * such as "Fixes #3", a mention or a link.
 */
const inert = (text) => text.replace(/#(?=\d)/g, 'no. ').replace(/\bGH-(?=\d)/gi, 'GH ').replace(/@(?=\w)/g, '@ ').replace(/https?:\/\//gi, '');

if (command === 'number') {
  console.log(Number(JSON.parse(readFileSync(args[0], 'utf8')).issue.number));
} else if (command === 'read') {
  const issue = JSON.parse(readText('issue.json'));
  write('state', issue.state);
  const body = (issue.body ?? '').replace(/\r\n/g, '\n');
  write('number', String(Number(issue.number)));
  // One line, as a path is. simpright-scenarios add checks it.
  write('file', field(body, 'Scenario file', 'Scenario').split('\n')[0].trim());
  write('request.yml', `${unfenced(field(body, 'Scenario'))}\n`);
  write('author', String(issue.user?.login ?? '').replace(/[^\w[\]-]/g, ''));
  // Who can push to the repository anyway: no limit on their requests.
  write('trusted', String(['OWNER', 'MEMBER', 'COLLABORATOR'].includes(issue.author_association)));
  write('flagged', String((issue.labels ?? []).some((label) => label.name === 'needs-info')));
} else if (command === 'count') {
  const mine = marker(readText('author'));
  // A branch of this repository: anyone can name a fork's branch and write its pull request's text.
  const open = JSON.parse(readText('pulls.json')).filter((pull) => !pull.isCrossRepository && pull.headRefName.startsWith('scenario/') && pull.body.startsWith(mine));
  console.log(open.length);
} else if (command === 'refuse') {
  const list = result().problems.map((problem) => `- ${problem.replace(/\s+/g, ' ')}`).join('\n');
  // A fence longer than any in the text, so the request's words stay text (a mention in them notifies nobody).
  const fence = '`'.repeat(Math.max(3, ...(list.match(/`+/g) ?? []).map((run) => run.length + 1)));
  write('comment.md', `This scenario can't be added yet:\n\n${fence}text\n${list}\n${fence}\n\nEdit the issue to fix it: it's checked again when you save.\n`);
} else if (command === 'accept') {
  const { id, name, layer, file, newFile, newArea } = result().added;
  const skill = `simpright-qa-implement-${layer}-scenarios`;
  write('id', id);
  write('title', `Add scenario ${id}: ${inert(name)}`.slice(0, 200));
  write(
    'body.md',
    [
      `${marker(readText('author'))}issue=${readText('number')} -->`,
      `A manual scenario, requested in #${readText('number')}.`,
      '',
      `- **File:** \`${file}\`${newFile ? ', a new suite' : ''}`,
      ...(newArea ? [`- **New area:** \`${newArea}\`, added to \`ids.areas\` in \`simpright.yml\``] : []),
      '',
      'It passed `simpright-scenarios validate`. GitHub runs the checks of a pull request that a workflow opened once someone with write access chooses **Approve workflows to run**, below.',
      // The QA agents' skill, when the project has it (simpright.yml parts.agents).
      ...(existsSync(`.claude/skills/${skill}`) ? ['', `Once it's merged, automate it in Claude Code with \`/${skill} ${id}\`.`] : []),
      '',
    ].join('\n'),
  );
} else {
  throw new Error(`Unknown command '${command}'.`);
}
