'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../guideline-bot.json');
const run = require('./check-guidelines.js');
const {
  BOT_MARKER,
  isExemptAuthor,
  extractIssueRefs,
  classifyLinkedIssue,
  evaluateLinkedIssues,
  matchDeprecatedActivity,
  checkBaseBranch,
  buildPrComment,
  buildDeprecatedIssueComment,
} = require('./guideline-rules.js');

const REPO = 'llaske/sugarizer';

test('extractIssueRefs detects plain issue references', () => {
  const body = 'The bug described in issue #42 is fixed';
  assert.deepEqual(extractIssueRefs(body, REPO), [42]);
});

test('extractIssueRefs detects closing keyword, URL, and qualified reference', () => {
  const body = [
    'Fixes #10',
    'See https://github.com/llaske/sugarizer/issues/11',
    'Related to llaske/sugarizer#12',
    'Ignores other/repo#99 and https://github.com/other/repo/issues/88',
  ].join('\n');
  assert.deepEqual(extractIssueRefs(body, REPO), [10, 11, 12]);
});

test('extractIssueRefs returns empty array when no issue is referenced', () => {
  assert.deepEqual(
    extractIssueRefs('Fix layout alignment in activity toolbar', REPO),
    []
  );
  assert.deepEqual(
    extractIssueRefs('Add Japanese locale translations', REPO),
    []
  );
});

test('extractIssueRefs ignores references inside code blocks and HTML comments', () => {
  const body = [
    '<!-- Fixes #123 -->',
    'Inline code: `#456`',
    '```text',
    'Example issue reference #789',
    '```',
  ].join('\n');
  assert.deepEqual(extractIssueRefs(body, REPO), []);
});

test('classifyLinkedIssue handles label groups and priority', () => {
  assert.equal(
    classifyLinkedIssue({ number: 1, state: 'open', labels: [] }, config).status,
    'not_approved_yet'
  );
  assert.equal(
    classifyLinkedIssue({ number: 2, state: 'open', labels: [{ name: 'bug' }] }, config).status,
    'ok'
  );
  assert.equal(
    classifyLinkedIssue(
      { number: 3, state: 'open', labels: [{ name: 'documentation' }] },
      config
    ).status,
    'ok'
  );
  assert.equal(
    classifyLinkedIssue(
      { number: 4, state: 'open', labels: [{ name: 'bug' }, { name: 'to be release' }] },
      config
    ).status,
    'already_fixed'
  );
  assert.equal(
    classifyLinkedIssue({ number: 5, state: 'open', labels: [{ name: 'question' }] }, config)
      .status,
    'pending'
  );
  assert.equal(
    classifyLinkedIssue({ number: 6, state: 'open', labels: [{ name: 'wontfix' }] }, config)
      .status,
    'rejected'
  );
});

test('evaluateLinkedIssues passes if at least one linked issue is approved', () => {
  const res = evaluateLinkedIssues(
    [
      { number: 1, state: 'open', labels: [] },
      { number: 2, state: 'open', labels: [{ name: 'enhancement' }] },
    ],
    config
  );
  assert.equal(res.status, 'ok');
  assert.equal(res.issueNumber, 2);
});

test('checkBaseBranch flags master and accepts dev', () => {
  assert.equal(checkBaseBranch('master', config).ok, false);
  assert.equal(checkBaseBranch('dev', config).ok, true);
});

test('matchDeprecatedActivity matches deprecated titles and body keywords accurately', () => {
  const sprintMath = matchDeprecatedActivity(
    'Sprint Math: wrong answer choices shown',
    '',
    config
  );
  assert.equal(sprintMath && sprintMath.name, 'Sprint Math');

  const gtd = matchDeprecatedActivity('Bug in Get Things Done', '', config);
  assert.equal(gtd && gtd.name, 'GetThingsDone');

  const lol = matchDeprecatedActivity('Last One Loses crash', '', config);
  assert.equal(lol && lol.name, 'LastOneLoses');

  const turtle = matchDeprecatedActivity('Turtle Blocks JS bug', '', config);
  assert.equal(turtle && turtle.name, 'TurtleBlocksJS');

  const markdownInTitle = matchDeprecatedActivity('Bug in Markdown', '', config);
  assert.equal(markdownInTitle && markdownInTitle.name, 'Markdown');

  const markdownPlain = matchDeprecatedActivity('Markdown', '', config);
  assert.equal(markdownPlain && markdownPlain.name, 'Markdown');

  const markdownInBody = matchDeprecatedActivity(
    'Export button broken',
    'Steps to reproduce: open Markdown and click export.',
    config
  );
  assert.equal(markdownInBody && markdownInBody.name, 'Markdown');
});

test('isExemptAuthor skips maintainers, collaborators, and bots', () => {
  assert.equal(isExemptAuthor({ login: 'llaske', type: 'User' }, 'OWNER', config), true);
  assert.equal(isExemptAuthor({ login: 'someone', type: 'User' }, 'COLLABORATOR', config), true);
  assert.equal(isExemptAuthor({ login: 'dependabot[bot]', type: 'Bot' }, 'NONE', config), true);
  assert.equal(isExemptAuthor({ login: 'contributor', type: 'User' }, 'NONE', config), false);
});

test('buildPrComment formats PR comments for each issue label status and base branch', () => {
  const missingOnly = buildPrComment({
    author: 'alice',
    issueCheck: { status: 'missing_issue', issueNumber: null },
    branchCheck: { ok: true, baseRef: 'dev', targetBranch: 'dev' },
    config,
  });
  assert.ok(missingOnly.startsWith(BOT_MARKER));
  assert.match(missingOnly, /doesn't reference an issue/);
  assert.doesNotMatch(missingOnly, /Please make sure the issue this PR fixes/);

  const unapproved = buildPrComment({
    author: 'alice',
    issueCheck: { status: 'not_approved_yet', issueNumber: 2 },
    branchCheck: { ok: true, baseRef: 'dev', targetBranch: 'dev' },
    config,
  });
  assert.match(unapproved, /The linked issue hasn't been confirmed/);
  assert.doesNotMatch(unapproved, /#2/);

  const closedIssue = buildPrComment({
    author: 'alice',
    issueCheck: { status: 'already_fixed', label: 'closed', issueNumber: 10 },
    branchCheck: { ok: true, baseRef: 'dev', targetBranch: 'dev' },
    config,
  });
  assert.match(closedIssue, /#10, which is already closed\.$/);
  assert.doesNotMatch(closedIssue, /next release/);

  const toBeRelease = buildPrComment({
    author: 'alice',
    issueCheck: { status: 'already_fixed', label: 'to be release', issueNumber: 11 },
    branchCheck: { ok: true, baseRef: 'dev', targetBranch: 'dev' },
    config,
  });
  assert.match(toBeRelease, /#11, which has already been fixed by another contributor\.$/);

  const combined = buildPrComment({
    author: 'alice',
    issueCheck: { status: 'missing_issue', issueNumber: null },
    branchCheck: { ok: false, baseRef: 'master', targetBranch: 'dev' },
    config,
  });
  assert.ok(combined.startsWith(BOT_MARKER));
  assert.match(combined, /doesn't reference an issue/);
  assert.match(combined, /targets `master`/);
});

test('buildDeprecatedIssueComment formats notice with bot marker', () => {
  const comment = buildDeprecatedIssueComment({
    author: 'alice',
    activity: { name: 'Pomodoro' },
    config,
  });
  assert.ok(comment.startsWith(BOT_MARKER));
  assert.match(comment, /\*\*Pomodoro\*\* is a deprecated activity/);
});

test('check-guidelines ignores PR refs, handles 404 issue numbers, and avoids duplicate comments', async () => {
  const posted = [];
  const core = { info() { }, warning() { } };

  const makeGithub = (issuesByNumber, existingComments = []) => ({
    paginate: async () => existingComments,
    rest: {
      issues: {
        listComments: async () => ({ data: existingComments }),
        get: async ({ issue_number }) => {
          if (!(issue_number in issuesByNumber)) {
            const err = new Error('Not Found');
            err.status = 404;
            throw err;
          }
          return { data: issuesByNumber[issue_number] };
        },
        createComment: async (params) => {
          posted.push(params);
        },
      },
    },
  });

  // Case 1: PR references an issue with the "bug" label and another PR, so no comment is posted
  await run(
    {
      github: makeGithub({
        10: { number: 10, state: 'open', labels: [{ name: 'bug' }] },
        11: { number: 11, state: 'closed', labels: [], pull_request: {} },
      }),
      context: {
        eventName: 'pull_request_target',
        repo: { owner: 'llaske', repo: 'sugarizer' },
        payload: {
          pull_request: {
            number: 20,
            title: 'Fix activity bug',
            body: 'Fixes #10 (replaces earlier PR #11).',
            user: { login: 'contrib', type: 'User' },
            author_association: 'NONE',
            base: { ref: 'dev' },
          },
        },
      },
      core,
    },
    config
  );
  assert.equal(posted.length, 0);

  // Case 2: PR references only a non existent issue (404), treated as a missing issue
  await run(
    {
      github: makeGithub({}),
      context: {
        eventName: 'pull_request_target',
        repo: { owner: 'llaske', repo: 'sugarizer' },
        payload: {
          pull_request: {
            number: 21,
            title: 'Some fix',
            body: 'Fixes #99999',
            user: { login: 'contrib', type: 'User' },
            author_association: 'NONE',
            base: { ref: 'dev' },
          },
        },
      },
      core,
    },
    config
  );
  assert.equal(posted.length, 1);
  assert.match(posted[0].body, /doesn't reference an issue/);

  // Case 3: Reopened PR with an existing bot comment, so no duplicate comment is posted
  await run(
    {
      github: makeGithub({}, [{ body: `${BOT_MARKER}\nAlready commented` }]),
      context: {
        eventName: 'pull_request_target',
        repo: { owner: 'llaske', repo: 'sugarizer' },
        payload: {
          pull_request: {
            number: 21,
            title: 'Some fix',
            body: 'Fixes #99999',
            user: { login: 'contrib', type: 'User' },
            author_association: 'NONE',
            base: { ref: 'dev' },
          },
        },
      },
      core,
    },
    config
  );
  assert.equal(posted.length, 1);
});