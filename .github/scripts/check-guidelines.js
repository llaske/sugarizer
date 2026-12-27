'use strict';

const config = require('../guideline-bot.json');
const {
  BOT_MARKER,
  isExemptAuthor,
  extractIssueRefs,
  evaluateLinkedIssues,
  matchDeprecatedActivity,
  checkBaseBranch,
  buildPrComment,
  buildDeprecatedIssueComment,
} = require('./guideline-rules.js');

async function hasExistingBotComment(github, owner, repo, issueNumber) {
  const comments = await github.paginate(github.rest.issues.listComments, {
    owner,
    repo,
    issue_number: issueNumber,
    per_page: 100,
  });
  return comments.some(
    (comment) => typeof comment.body === 'string' && comment.body.includes(BOT_MARKER)
  );
}

async function fetchValidIssues(github, owner, repo, refNumbers, core) {
  const validIssues = [];

  for (const num of refNumbers) {
    try {
      const { data } = await github.rest.issues.get({
        owner,
        repo,
        issue_number: num,
      });

      if (data.pull_request) {
        core.info(`Referenced #${num} is a pull request, not an issue, skipping.`);
        continue;
      }

      validIssues.push(data);
    } catch (err) {
      if (err && err.status === 404) {
        core.info(`Referenced #${num} does not exist (404), skipping.`);
        continue;
      }
      core.warning(`Failed to fetch #${num}: ${err && err.message ? err.message : err}`);
    }
  }

  return validIssues;
}

async function handleIssue({ github, context, core }, botConfig) {
  const issue = context.payload.issue;
  if (!issue) return;

  if (isExemptAuthor(issue.user, issue.author_association, botConfig)) {
    core.info(`Skipping issue #${issue.number} from maintainer or bot.`);
    return;
  }

  const { owner, repo } = context.repo;
  if (await hasExistingBotComment(github, owner, repo, issue.number)) {
    core.info(`Bot comment already exists on issue #${issue.number}, skipping.`);
    return;
  }

  const activity = matchDeprecatedActivity(issue.title, issue.body, botConfig);
  if (!activity) {
    core.info(`No deprecated activity detected on issue #${issue.number}.`);
    return;
  }

  const body = buildDeprecatedIssueComment({
    author: issue.user.login,
    activity,
    config: botConfig,
  });

  await github.rest.issues.createComment({
    owner,
    repo,
    issue_number: issue.number,
    body,
  });
  core.info(`Posted deprecated activity comment for "${activity.name}" on issue #${issue.number}.`);
}

async function handlePullRequest({ github, context, core }, botConfig) {
  const pr = context.payload.pull_request;
  if (!pr) return;

  if (isExemptAuthor(pr.user, pr.author_association, botConfig)) {
    core.info(`Skipping PR #${pr.number} from maintainer or bot.`);
    return;
  }

  const { owner, repo } = context.repo;
  if (await hasExistingBotComment(github, owner, repo, pr.number)) {
    core.info(`Bot comment already exists on PR #${pr.number}, skipping.`);
    return;
  }

  const fullRepo = `${owner}/${repo}`;
  const refNumbers = extractIssueRefs(`${pr.title || ''}\n${pr.body || ''}`, fullRepo);
  const validIssues = await fetchValidIssues(github, owner, repo, refNumbers, core);

  const issueCheck = evaluateLinkedIssues(validIssues, botConfig);
  const branchCheck = checkBaseBranch(pr.base && pr.base.ref, botConfig);

  const body = buildPrComment({
    author: pr.user.login,
    issueCheck,
    branchCheck,
    config: botConfig,
  });

  if (!body) {
    core.info(`PR #${pr.number} meets contribution guidelines.`);
    return;
  }

  await github.rest.issues.createComment({
    owner,
    repo,
    issue_number: pr.number,
    body,
  });
  core.info(`Posted guideline comment on PR #${pr.number}.`);
}

async function run({ github, context, core }, botConfig = config) {
  try {
    if (context.eventName === 'issues') {
      await handleIssue({ github, context, core }, botConfig);
    } else if (context.eventName === 'pull_request_target') {
      await handlePullRequest({ github, context, core }, botConfig);
    } else {
      core.info(`Unsupported event: ${context.eventName}`);
    }
  } catch (err) {
    core.warning(`Contribution guideline bot error: ${err && err.message ? err.message : err}`);
  }
}

module.exports = run;