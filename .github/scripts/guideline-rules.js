'use strict';

const BOT_MARKER = '<!-- sugarizer-guideline-bot -->';
const MAX_ISSUE_REFS = 5;
const EXEMPT_ASSOCIATIONS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isExemptAuthor(user, authorAssociation, config = {}) {
  if (!user) return false;
  const login = (user.login || '').toLowerCase();
  if (user.type === 'Bot' || login.endsWith('[bot]')) return true;
  if (EXEMPT_ASSOCIATIONS.has(authorAssociation)) return true;

  const maintainers = (config.maintainers || []).map((m) => m.toLowerCase());
  return maintainers.includes(login);
}

function stripIgnoredText(text) {
  if (!text) return '';
  return String(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function extractIssueRefs(text, repo = '') {
  const cleaned = stripIgnoredText(text);
  if (!cleaned) return [];

  const expectedRepo = repo ? repo.toLowerCase() : '';
  const refs = [];
  const seen = new Set();

  const pattern =
    /https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/issues\/(\d+)\b|(?<![A-Za-z0-9_.-])([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)(?![A-Za-z0-9])|(?<![A-Za-z0-9_&/])#(\d+)(?![A-Za-z0-9])/gi;

  let match;
  while ((match = pattern.exec(cleaned)) !== null) {
    let issueNum = null;

    if (match[3]) {
      const urlRepo = `${match[1]}/${match[2]}`.toLowerCase();
      if (!expectedRepo || urlRepo === expectedRepo) {
        issueNum = Number(match[3]);
      }
    } else if (match[5]) {
      const qualRepo = match[4].toLowerCase();
      if (!expectedRepo || qualRepo === expectedRepo) {
        issueNum = Number(match[5]);
      }
    } else if (match[6]) {
      issueNum = Number(match[6]);
    }

    if (issueNum && Number.isInteger(issueNum) && issueNum > 0 && !seen.has(issueNum)) {
      seen.add(issueNum);
      refs.push(issueNum);
      if (refs.length >= MAX_ISSUE_REFS) break;
    }
  }

  return refs;
}

function findMatchingLabel(issueLabels, configuredLabels = []) {
  const labelSet = new Set(
    (issueLabels || []).map((label) =>
      (typeof label === 'string' ? label : label && label.name ? label.name : '').toLowerCase()
    )
  );
  return configuredLabels.find((name) => labelSet.has(name.toLowerCase())) || null;
}

function classifyLinkedIssue(issue, config = {}) {
  const issueNumber = issue.number;
  const labels = issue.labels || [];

  const rejected = findMatchingLabel(labels, config.rejectedLabels);
  if (rejected) {
    return { status: 'rejected', label: rejected, issueNumber };
  }

  const pending = findMatchingLabel(labels, config.pendingLabels);
  if (pending) {
    return { status: 'pending', label: pending, issueNumber };
  }

  const alreadyFixed = findMatchingLabel(labels, config.alreadyFixedLabels);
  if (alreadyFixed) {
    return { status: 'already_fixed', label: alreadyFixed, issueNumber };
  }

  if (issue.state === 'closed') {
    if (issue.state_reason === 'not_planned') {
      return { status: 'rejected', label: 'not_planned', issueNumber };
    }
    return { status: 'already_fixed', label: 'closed', issueNumber };
  }

  const approved = findMatchingLabel(labels, config.approvalLabels);
  if (approved) {
    return { status: 'ok', label: approved, issueNumber };
  }

  return { status: 'not_approved_yet', label: null, issueNumber };
}

function evaluateLinkedIssues(issues, config = {}) {
  if (!issues || issues.length === 0) {
    return { status: 'missing_issue', label: null, issueNumber: null };
  }

  const results = issues.map((issue) => classifyLinkedIssue(issue, config));
  const approved = results.find((res) => res.status === 'ok');
  return approved || results[0];
}

function matchesTitlePrefix(title, term) {
  const escaped = escapeRegex(term);
  const regex = new RegExp(`^(?:\\[${escaped}\\]|${escaped}\\s*:|${escaped}\\s+activity\\b)`, 'i');
  return regex.test(title.trim());
}

function matchesWord(text, term) {
  const escaped = escapeRegex(term);
  const regex = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i');
  return regex.test(text);
}

function matchDeprecatedActivity(title, body, config = {}) {
  const safeTitle = String(title || '');
  const combined = `${safeTitle}\n${String(body || '')}`;

  for (const activity of config.deprecatedActivities || []) {
    const prefixTerms = [activity.name, ...(activity.titlePrefixOnly || [])].filter(Boolean);
    if (prefixTerms.some((term) => matchesTitlePrefix(safeTitle, term))) {
      return activity;
    }

    const titleKeywords = activity.titleKeywords || [];
    if (titleKeywords.some((kw) => matchesWord(safeTitle, kw))) {
      return activity;
    }

    const keywords = activity.keywords || [];
    if (keywords.some((kw) => matchesWord(combined, kw))) {
      return activity;
    }
  }

  return null;
}

function checkBaseBranch(baseRef, config = {}) {
  const targetBranch = config.targetBranch || 'dev';
  if (!baseRef || baseRef === targetBranch) {
    return { ok: true, baseRef: baseRef || targetBranch, targetBranch };
  }
  return { ok: false, baseRef, targetBranch };
}

function buildIssueSection(issueCheck, contributingUrl) {
  if (!issueCheck || issueCheck.status === 'ok') return null;

  const num = issueCheck.issueNumber;
  switch (issueCheck.status) {
    case 'missing_issue':
      return `This pull request doesn't reference an issue. As described in our [contribution guidelines](${contributingUrl}), every PR must be linked to an approved issue.`;

    case 'not_approved_yet':
      return `The linked issue hasn't been confirmed by a maintainer yet. As described in our [contribution guidelines](${contributingUrl}), please wait for a maintainer to approve the issue before opening a PR.`;

    case 'pending':
      return `This PR references #${num}, which is still under discussion (\`${issueCheck.label}\`). Please wait for a maintainer to confirm it before opening a PR (see our [contribution guidelines](${contributingUrl})).`;

    case 'rejected': {
      const label = (issueCheck.label || '').toLowerCase();
      if (label === 'duplicate') {
        return `This PR references #${num}, which was marked as a duplicate. Please link the original issue instead (see our [contribution guidelines](${contributingUrl})).`;
      }
      if (label === 'invalid') {
        return `This PR references #${num}, which was marked as invalid, so a fix is not expected (see our [contribution guidelines](${contributingUrl})).`;
      }
      if (label === 'wontfix') {
        return `This PR references #${num}, which maintainers decided not to fix (\`wontfix\`). See our [contribution guidelines](${contributingUrl}) for details.`;
      }
      return `This PR references #${num}, which was closed as not planned, so a fix is not expected (see our [contribution guidelines](${contributingUrl})).`;
    }

    case 'already_fixed':
      if ((issueCheck.label || '').toLowerCase() === 'closed') {
        return `This PR references #${num}, which is already closed.`;
      }
      return `This PR references #${num}, which has already been fixed by another contributor.`;

    default:
      return null;
  }
}

function buildBranchSection(branchCheck) {
  if (!branchCheck || branchCheck.ok) return null;

  const note =
    branchCheck.baseRef === 'master'
      ? ' (`master` only contains released versions)'
      : '';

  return `This PR targets \`${branchCheck.baseRef}\`, but contributions must target the **\`${branchCheck.targetBranch}\`** branch${note}. Please click **Edit** next to the PR title and change the base branch to \`${branchCheck.targetBranch}\`.`;
}

function buildPrComment({ author, issueCheck, branchCheck, config = {} }) {
  const contributingUrl =
    config.contributingUrl || 'https://github.com/llaske/sugarizer/blob/dev/CONTRIBUTING.md';

  const sections = [
    buildIssueSection(issueCheck, contributingUrl),
    buildBranchSection(branchCheck),
  ].filter(Boolean);

  if (sections.length === 0) return null;

  return [
    BOT_MARKER,
    `👋 Thanks for your contribution, @${author}!`,
    '',
    sections.join('\n\n---\n\n'),
  ].join('\n');
}

function buildDeprecatedIssueComment({ author, activity, config = {} }) {
  if (!activity) return null;
  const contributingUrl =
    config.contributingUrl || 'https://github.com/llaske/sugarizer/blob/dev/CONTRIBUTING.md';

  return [
    BOT_MARKER,
    `👋 Thanks for reporting this, @${author}!`,
    '',
    `**${activity.name}** is a deprecated activity and is no longer actively maintained, so issues and pull requests for it are unlikely to be accepted. Please consider contributing to another activity instead. See the [contribution guidelines](${contributingUrl}) for details.`,
  ].join('\n');
}

module.exports = {
  BOT_MARKER,
  MAX_ISSUE_REFS,
  isExemptAuthor,
  stripIgnoredText,
  extractIssueRefs,
  classifyLinkedIssue,
  evaluateLinkedIssues,
  matchDeprecatedActivity,
  checkBaseBranch,
  buildPrComment,
  buildDeprecatedIssueComment,
};