const fs = require('node:fs');

const scenarios = [
  {
    type: 'positive',
    title: 'enrolls eligible learners and queues ineligible/full requests',
    scenario: 'Enroll an eligible learner and queue an ineligible learner',
    testdata: 'Advanced capacity 1; qualified learner completed intro; newcomer has not.',
    expected: 'Qualified learner is enrolled; newcomer is waitlisted at position 1.'
  },
  {
    type: 'positive',
    title: 'drop promotes the first eligible FIFO learner and skips but retains ineligible entries',
    scenario: 'Drop promotes the first eligible learner in FIFO order',
    testdata: 'Queue: blocked learner, then qualified2; qualified learner drops.',
    expected: 'qualified2 is promoted; blocked remains first on the waitlist.'
  },
  {
    type: 'positive',
    title: 'a skipped learner keeps position and can become eligible before later promotion',
    scenario: 'Retained learner can qualify and be promoted later',
    testdata: 'Blocked learner stays queued after skip, then completes intro before next seat opens.',
    expected: 'Blocked learner is promoted and removed from the waitlist.'
  },
  {
    type: 'positive',
    title: 'supports zero capacity and independent course queues',
    scenario: 'Zero capacity and per-course queue isolation',
    testdata: 'Advanced course capacity 0; learner is eligible; intro has a separate queue.',
    expected: 'Learner is waitlisted; no enrollment is created; intro queue stays empty.'
  },
  {
    type: 'positive',
    title: 'does not leak mutable internal state through snapshots',
    scenario: 'Course snapshot does not expose mutable internal state',
    testdata: 'Mutate the enrolled array returned by getCourse.',
    expected: 'A subsequent snapshot contains only the actual enrolled learner.'
  },
  {
    type: 'positive',
    title: 'normalizes prerequisite and completion identifiers',
    scenario: 'Normalize prerequisite and completion IDs',
    testdata: 'Prerequisite and completed course IDs contain surrounding spaces.',
    expected: 'Trimmed IDs match; the learner is enrolled in the advanced course.'
  },
  {
    type: 'negative',
    title: 'prevents duplicate active and queued requests without mutation',
    scenario: 'Reject duplicate enrollment and duplicate waitlist requests',
    testdata: 'Request enrollment twice for one learner, and waitlisting twice for another.',
    expected: 'Both repeated requests raise DUPLICATE; waitlist state remains unchanged.'
  },
  {
    type: 'negative',
    title: 'returns null if nobody waiting is eligible',
    scenario: 'Do not promote when all waiting learners lack prerequisites',
    testdata: 'Drop the enrolled learner while the only waitlisted learner lacks intro.',
    expected: 'drop returns null; ineligible learner remains on the waitlist.'
  },
  {
    type: 'negative',
    title: 'validates capacity, prerequisites, identifiers, entities and drop state',
    scenario: 'Reject invalid capacity, IDs, missing entities, and invalid drop',
    testdata: 'Negative capacity; unknown prerequisite/completed course/course/learner; blank ID; duplicate course; drop when not enrolled.',
    expected: 'Requests raise INVALID_REQUEST, NOT_FOUND, DUPLICATE, or NOT_ENROLLED as appropriate.'
  },
  {
    type: 'negative',
    title: 'rejects null registration input',
    scenario: 'Reject null course and learner registration inputs',
    testdata: 'Pass null to addCourse and addLearner.',
    expected: 'Both operations raise INVALID_REQUEST.'
  }
];

function escapeCell(value) {
  return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
}

let assertions = [];
let reportReadError = null;
try {
  const result = JSON.parse(fs.readFileSync('test-results.json', 'utf8'));
  assertions = (result.testResults ?? []).flatMap(file => file.assertionResults ?? []);
} catch (error) {
  reportReadError = error.code === 'ENOENT' ? 'Jest did not produce a result file.' : 'Jest result file could not be read.';
}

const getActual = scenario => {
  if (process.env.INSTALL_OUTCOME !== 'success') return 'NOT RUN — dependency installation failed or was skipped.';
  if (process.env.BUILD_OUTCOME !== 'success') return 'NOT RUN — TypeScript build failed or was skipped.';
  if (process.env.JEST_OUTCOME === 'skipped') return 'NOT RUN — Jest step was skipped.';
  if (reportReadError) return `NO RESULT — ${reportReadError}`;
  const assertion = assertions.find(item => item.fullName?.endsWith(scenario.title));
  if (!assertion) return 'NO RESULT — scenario was not found in Jest output.';
  if (assertion.status === 'passed') return 'PASS — Jest assertions passed.';
  if (assertion.status === 'pending' || assertion.status === 'todo' || assertion.status === 'disabled') return 'NOT RUN — Jest marked this scenario pending.';
  return 'FAIL — see Jest output in the job log.';
};

const groups = [
  ['positive', 'Positive scenarios'],
  ['negative', 'Negative scenarios']
];

let markdown = '# Test scenario results\n\n';
for (const [type, heading] of groups) {
  markdown += `## ${heading}\n\n`;
  markdown += '| S.No | Scenario | Testdata | Expected result | Actual Result |\n';
  markdown += '| ---: | --- | --- | --- | --- |\n';
  scenarios.filter(scenario => scenario.type === type).forEach((scenario, index) => {
    const columns = [index + 1, scenario.scenario, scenario.testdata, scenario.expected, getActual(scenario)];
    markdown += `| ${columns.map(escapeCell).join(' | ')} |\n`;
  });
  markdown += '\n';
}

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
} else {
  process.stdout.write(markdown);
}
