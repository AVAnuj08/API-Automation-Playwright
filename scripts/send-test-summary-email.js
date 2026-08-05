const fs = require('fs');
const net = require('net');
const path = require('path');
const tls = require('tls');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

if (process.env.SMTP_CREDS && fs.existsSync(process.env.SMTP_CREDS)) {
  dotenv.config({ path: process.env.SMTP_CREDS, override: true, quiet: true });
}

const ROOT_DIR = path.resolve(__dirname, '..');
const RESULTS_JSON_PATH = path.join(ROOT_DIR, 'reports', 'playwright', 'results.json');
const EMAIL_REPORT_DIR = path.join(ROOT_DIR, 'reports', 'email');

const REQUIRED_SMTP_ENV = [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USERNAME',
  'SMTP_PASSWORD',
  'SMTP_FROM_EMAIL',
  'SMTP_TO_EMAILS',
];

const COLOR = {
  bg: '#f3f4f6',
  card: '#ffffff',
  text: '#111827',
  muted: '#6b7280',
  border: '#e5e7eb',
  zebra: '#f9fafb',
  headerBg: '#1f2937',
  headerText: '#ffffff',
  pass: '#059669',
  passSoft: '#d1fae5',
  fail: '#dc2626',
  failSoft: '#fee2e2',
  flaky: '#d97706',
  flakySoft: '#fef3c7',
  warn: '#b45309',
  warnSoft: '#fef3c7',
  neutralBar: '#6b7280',
};

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Build and send the Playwright API test summary email.
 *
 * - Description:
 * - This script entrypoint validates SMTP configuration, loads Playwright JSON
 * - results, filters rows for SERVICE_NAME, writes CSV/HTML artifacts, builds a MIME
 * - email, and sends it through the configured SMTP server.
 *
 * - Usage:
 * - Run through npm run send:test-summary-email from the GitLab email job.
 * - Set EMAIL_DRY_RUN=1 to generate artifacts without sending SMTP email.
 */
function main() {
  const smtpConfig = validateSmtpConfig(process.env);
  const serviceName = requireEnv('SERVICE_NAME');
  const runAt = new Date();
  const report = loadPlaywrightReport(RESULTS_JSON_PATH);
  const rows = collectTestRows(report, serviceName);

  if (rows.length === 0 && report.artifactHealth.isComplete) {
    throw new Error(`No test results found for SERVICE_NAME=${serviceName}. Check that the pipeline ran this service and generated ${relativePath(RESULTS_JSON_PATH)}.`);
  }

  fs.mkdirSync(EMAIL_REPORT_DIR, { recursive: true });

  const summary = summarizeRows(rows, serviceName, report);
  const csvFileName = `${safeFileName(serviceName)}-test-results.csv`;
  const csvPath = path.join(EMAIL_REPORT_DIR, csvFileName);
  const htmlPath = path.join(EMAIL_REPORT_DIR, `${safeFileName(serviceName)}-test-summary.html`);
  const csv = toCsv(rows);
  const html = renderEmailHtml(summary, rows, {
    csvFileName,
    runAt,
    serviceName,
  });

  fs.writeFileSync(csvPath, csv, 'utf8');
  fs.writeFileSync(htmlPath, html, 'utf8');

  const subject = buildEmailSubject(summary, report);
  const message = buildMimeMessage({
    from: smtpConfig.from,
    to: smtpConfig.to,
    subject,
    html,
    attachment: {
      fileName: csvFileName,
      content: csv,
      contentType: 'text/csv',
    },
  });

  console.log(`Prepared email summary for ${serviceName}: total=${summary.totalTests}, passed=${summary.passedCount}, failed=${summary.failedCount}, flaky=${summary.flakyCount}`);
  console.log(`CSV attachment written to ${relativePath(csvPath)} with ${rows.length} rows.`);
  console.log(`HTML email preview written to ${relativePath(htmlPath)}.`);

  if (process.env.EMAIL_DRY_RUN === '1') {
    console.log('EMAIL_DRY_RUN=1; skipped SMTP send.');
    return Promise.resolve();
  }

  console.log(`Sending summary email to ${smtpConfig.to.length} recipient(s) through ${smtpConfig.host}:${smtpConfig.port}.`);

  return sendMail(smtpConfig, message)
    .then(() => {
      console.log('Test summary email sent successfully.');
    });
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`${name} is required.`);
  }

  return value.trim();
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Validate SMTP environment variables and normalize recipients.
 *
 * - Description:
 * - This function ensures all required SMTP settings are present, verifies the port,
 * - and splits SMTP_TO_EMAILS into a clean recipient list.
 *
 * - Usage:
 * - Called before any email artifact is built or sent.
 * - Keep validation early so CI fails with actionable configuration errors.
 */
function validateSmtpConfig(env) {
  const missing = REQUIRED_SMTP_ENV.filter((name) => !env[name] || env[name].trim() === '');
  if (missing.length) {
    throw new Error(`Missing required SMTP environment variable(s): ${missing.join(', ')}`);
  }

  const port = Number(env.SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid TCP port number.');
  }

  const to = env.SMTP_TO_EMAILS
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (to.length === 0) {
    throw new Error('SMTP_TO_EMAILS must contain at least one recipient.');
  }

  return {
    host: env.SMTP_HOST.trim(),
    port,
    username: env.SMTP_USERNAME.trim(),
    password: env.SMTP_PASSWORD,
    from: env.SMTP_FROM_EMAIL.trim(),
    to,
  };
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Load Playwright JSON results with artifact-health metadata.
 *
 * - Description:
 * - This function reads reports/playwright/results.json when available and attaches
 * - health information used by the email summary to distinguish complete, missing,
 * - and parse-failed report artifacts.
 *
 * - Usage:
 * - Called by main before collecting service-specific test rows.
 * - Allows partial-result emails when artifacts are missing or malformed.
 */
function loadPlaywrightReport(filePath) {
  if (!fs.existsSync(filePath)) {
    return {
      suites: [],
      artifactHealth: {
        isComplete: false,
        receivedCount: 0,
        expectedCount: 1,
        missingJobs: [relativePath(filePath)],
        parseErrors: [],
      },
    };
  }

  try {
    return {
      ...JSON.parse(fs.readFileSync(filePath, 'utf8')),
      artifactHealth: {
        isComplete: true,
        receivedCount: 1,
        expectedCount: 1,
        missingJobs: [],
        parseErrors: [],
      },
    };
  } catch (error) {
    return {
      suites: [],
      artifactHealth: {
        isComplete: false,
        receivedCount: 1,
        expectedCount: 1,
        missingJobs: [],
        parseErrors: [`${relativePath(filePath)}: ${error.message}`],
      },
    };
  }
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Collect email/CSV rows for one service from Playwright results.
 *
 * - Description:
 * - This function walks the Playwright suite tree, filters specs by SERVICE_NAME,
 * - classifies each test result, calculates duration/retry/flaky data, and preserves
 * - the test file path for traceability.
 *
 * - Usage:
 * - Called by main after loading reports/playwright/results.json.
 * - Update this function when SERVICE_NAME support changes from single to multi-service.
 */
function collectTestRows(report, serviceName) {
  const rows = [];
  const suites = Array.isArray(report.suites) ? report.suites : [];

  for (const suite of suites) {
    visitSuite(suite, [], (spec, parentTitles, fileName) => {
      if (!isServiceFile(fileName, serviceName)) {
        return;
      }

      const tests = Array.isArray(spec.tests) ? spec.tests : [];
      for (const test of tests) {
        const results = Array.isArray(test.results) ? test.results : [];
        const lastResult = results[results.length - 1] ?? {};
        const retryCount = Math.max(0, ...results.map((result) => Number(result.retry) || 0), results.length - 1);
        const flaky = isFlakyTest(test, results);
        const status = classifyStatus(test, lastResult, flaky);
        const testCaseName = [...parentTitles, spec.title].filter(Boolean).join(' › ');
        const errorMessage = findResultMessage(test, testCaseName, status, results);

        rows.push({
          serviceName,
          testSuite: deriveSuiteName(fileName, parentTitles),
          testCaseName,
          status,
          durationMs: sumDurations(results),
          retryCount,
          flaky,
          errorMessage,
          file: fileName,
        });
      }
    });
  }

  return rows;
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Walk the nested Playwright suite tree.
 *
 * - Description:
 * - This helper traverses suites and child suites while preserving parent titles and
 * - file names so spec rows can be converted into readable email entries.
 *
 * - Usage:
 * - Used by collectTestRows.
 * - Keep traversal generic because Playwright JSON nesting can vary by project/file.
 */
function visitSuite(suite, parentTitles, onSpec) {
  const titlePath = suite.title ? [...parentTitles, suite.title] : parentTitles;
  const fileName = suite.file || '';

  for (const spec of Array.isArray(suite.specs) ? suite.specs : []) {
    onSpec(spec, titlePath, spec.file || fileName);
  }

  for (const child of Array.isArray(suite.suites) ? suite.suites : []) {
    visitSuite(child, titlePath, onSpec);
  }
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Check whether a Playwright result file belongs to a service.
 *
 * - Description:
 * - This helper maps SERVICE_NAME to supported test folder layouts, including smoke
 * - folders and functional service folders, then matches normalized file paths.
 *
 * - Usage:
 * - Used by collectTestRows before adding rows to the email report.
 * - Keep serviceToDirectory aligned with .gitlab-ci.yml service-folder mapping.
 */
function isServiceFile(fileName, serviceName) {
  const normalized = normalizePath(fileName);
  const serviceDir = serviceToDirectory(serviceName);
  const candidates = [
    `tests/${serviceDir}/`,
    `tests/functional/${serviceName}/`,
    `tests/functional/${serviceDir}/`,
  ];

  return candidates.some((candidate) => normalized.includes(candidate));
}

function serviceToDirectory(serviceName) {
  if (serviceName === 'user-service') {
    return 'user';
  }

  if (serviceName === 'inbox-service') {
    return 'inbox';
  }

  return serviceName.replace(/-service$/, '');
}

function normalizePath(value) {
  return String(value || '').replace(/\\/g, '/');
}

function deriveSuiteName(fileName, parentTitles) {
  const normalized = normalizePath(fileName);
  if (normalized) {
    return normalized;
  }

  return parentTitles.filter(Boolean).join(' / ') || 'unknown';
}

function isFlakyTest(test, results) {
  if (test.status === 'flaky' || test.outcome === 'flaky') {
    return true;
  }

  const hadFailedAttempt = results.some((result) => ['failed', 'timedOut', 'interrupted'].includes(result.status));
  const finalPassed = results[results.length - 1]?.status === 'passed';
  return hadFailedAttempt && finalPassed;
}

function classifyStatus(test, lastResult, flaky) {
  if (flaky) {
    return 'flaky';
  }

  if (test.status === 'skipped' || lastResult.status === 'skipped') {
    return 'skipped';
  }

  if (test.status === 'expected' && lastResult.status === 'passed') {
    return 'passed';
  }

  if (lastResult.status === 'passed') {
    return 'passed';
  }

  if (lastResult.status === 'timedOut') {
    return 'timedOut';
  }

  if (lastResult.status === 'interrupted') {
    return 'interrupted';
  }

  return 'failed';
}

function findResultMessage(test, testCaseName, status, results) {
  const testCaseId = extractTcId(testCaseName) || 'N/A';

  if (status === 'skipped') {
    return `[SKIP] : ${testCaseId} - Skipped | Reason : ${findSkipReason(test, results)}`;
  }

  if (!isFailureStatus(status)) {
    return '';
  }

  return findErrorMessage(results, testCaseName);
}

function findErrorMessage(results, testCaseName) {
  for (const result of [...results].reverse()) {
    const apiFailureMessage = findApiFailureMessage(result);
    if (apiFailureMessage) {
      return apiFailureMessage;
    }

    const endpointPath = findApiEndpointPath(result) || findApiEndpointPathFromTitle(testCaseName) || 'N/A';

    if (Array.isArray(result.errors) && result.errors.length) {
      const messages = result.errors
        .map((error) => error.message || error.value)
        .filter(Boolean)
        .map(cleanErrorMessage);
      if (messages.length) {
        return formatFailureMessage(endpointPath, messages.join(' | '));
      }
    }

    if (result.error?.message || result.error?.value) {
      return formatFailureMessage(endpointPath, cleanErrorMessage(result.error.message || result.error.value));
    }
  }

  return '';
}

function findSkipReason(test, results) {
  const annotations = [
    ...(Array.isArray(test.annotations) ? test.annotations : []),
    ...results.flatMap((result) => Array.isArray(result.annotations) ? result.annotations : []),
  ];
  const skip = annotations.find((annotation) => annotation.type === 'skip');
  return skip?.description || 'N/A';
}

function findApiFailureMessage(result) {
  const output = [...stdoutTextEntries(result.stdout), ...stdoutTextEntries(result.stderr)].join('\n');
  const failureLines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^\[FAIL\]\s*:\s*API Endpoint\s*:/.test(line));

  return failureLines[failureLines.length - 1] || '';
}

function findApiEndpointPath(result) {
  const output = [...stdoutTextEntries(result.stdout), ...stdoutTextEntries(result.stderr)].join('\n');
  const apiLines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^\[API\]\s+[A-Z]+\s+.+?\s+->/.test(line));
  const latestApiLine = apiLines[apiLines.length - 1] || '';

  return latestApiLine.match(/^\[API\]\s+[A-Z]+\s+(.+?)\s+->/)?.[1] || '';
}

function findApiEndpointPathFromTitle(title) {
  return String(title || '').match(/\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/[^\s,|)]+)/i)?.[1] || '';
}

function formatFailureMessage(endpointPath, message) {
  return `[FAIL] : API Endpoint : ${endpointPath || 'N/A'} | Error Message : ${message || 'N/A'}`;
}

function stdoutTextEntries(entries) {
  if (!Array.isArray(entries)) {
    return [];
  }

  return entries
    .map((entry) => {
      if (typeof entry === 'string') {
        return entry;
      }

      if (entry && typeof entry.text === 'string') {
        return entry.text;
      }

      return '';
    })
    .filter(Boolean);
}

function cleanErrorMessage(message) {
  const cleaned = String(message)
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('at '))
    .filter((line) => !/^Error:\s*expect\(/i.test(line.trim()))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned
    .replace(/^Error:\s*/, '')
    .trim() || cleaned;
}

function sumDurations(results) {
  return results.reduce((total, result) => total + (Number(result.duration) || 0), 0);
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Calculate high-level email summary counts for a service.
 *
 * - Description:
 * - This function counts passed, failed, flaky, and skipped tests, computes the
 * - non-skipped total and total duration, resolves pipeline status, and attaches
 * - artifact-health metadata.
 *
 * - Usage:
 * - Used by main before rendering HTML, CSV, and the email subject.
 * - Failed rows exclude expected failures and other set-aside outcomes.
 */
function summarizeRows(rows, serviceName, report) {
  const failedRows = rows.filter(isRealFailureRow);
  const executableRows = rows.filter((row) => !isSkippedRow(row));
  const artifactHealth = report.artifactHealth;
  const summary = {
    serviceName,
    totalTests: executableRows.length,
    passedCount: rows.filter((row) => row.status === 'passed').length,
    failedCount: failedRows.length,
    flakyCount: rows.filter((row) => row.flaky).length,
    skippedCount: rows.filter((row) => row.status === 'skipped').length,
    totalDurationMs: rows.reduce((total, row) => total + row.durationMs, 0),
    status: !artifactHealth.isComplete || failedRows.length > 0 ? 'Failed' : 'Passed',
    pipelineStatus: resolvePipelineStatus(failedRows),
    environment: resolveEnvironment(),
    reportUrl: resolveReportUrl(),
    artifactHealth,
    receivedArtifactCount: artifactHealth.receivedCount,
    expectedArtifactCount: artifactHealth.expectedCount,
  };

  return summary;
}

function resolvePipelineStatus(failedRows) {
  return process.env.CI_PIPELINE_STATUS
    || process.env.CI_JOB_STATUS
    || (failedRows.length > 0 ? 'failed' : 'passed');
}

function resolveEnvironment() {
  return process.env.E2_BASE_URL
    || process.env.API_BASE_URL
    || 'https://e2-api.botpenguin.com';
}

function resolveReportUrl() {
  if (process.env.PLAYWRIGHT_REPORT_URL) {
    return process.env.PLAYWRIGHT_REPORT_URL;
  }

  if (process.env.CI_PROJECT_URL && process.env.CI_COMMIT_REF_NAME) {
    return `${process.env.CI_PROJECT_URL}/-/jobs/artifacts/${encodeURIComponent(process.env.CI_COMMIT_REF_NAME)}/browse/playwright-report/?job=smoke-tests`;
  }

  return process.env.CI_PIPELINE_URL || process.env.CI_JOB_URL || '';
}

function buildEmailSubject(summary, report) {
  const reportKind = process.env.REPORT_KIND || process.env.TEST_REPORT_KIND || 'smoke';
  const artifactNote = report.artifactHealth?.isComplete ? '' : ', partial results';
  return `BP Customer Panel ${toTitleWords(reportKind)} Test Report - ${formatServiceLabel(summary.serviceName)}: ${summary.status} (${summary.totalTests} tests${artifactNote})`;
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Render the HTML body for the API test summary email.
 *
 * - Description:
 * - This function converts summary counts and test rows into the HTML report model,
 * - then renders KPI cards, module results, failures, flaky tests, slow tests, and
 * - artifact-health information for email recipients.
 *
 * - Usage:
 * - Called by main after rows are summarized.
 * - Keep this renderer data-driven so email layout changes do not affect test parsing.
 */
function renderEmailHtml(summary, rows, options) {
  const reportKind = process.env.REPORT_KIND || process.env.TEST_REPORT_KIND || 'smoke';
  const summaryRows = buildModuleRows(rows);
  const report = {
    status: summary.status,
    reportKind,
    heroLabel: reportKind === 'nightly' ? 'Nightly Run' : 'Smoke Run',
    subjectDate: formatDate(options.runAt),
    runAt: formatDateTime(options.runAt),
    baseUrl: summary.environment,
    duration: formatDuration(summary.totalDurationMs),
    durationSourceLabel: 'Playwright JSON results',
    artifactHealth: summary.artifactHealth,
    totals: {
      total: summary.totalTests,
      passed: summary.passedCount,
      failed: summary.failedCount,
      flaky: summary.flakyCount,
    },
    moduleRows: summaryRows.map((row) => ({ ...row, name: controllerNameFromSuite(row.name) })),
    failedTests: rows.filter(isRealFailureRow).map(rowToDisplayTest),
    flakyTests: rows.filter((row) => row.flaky).map(rowToDisplayTest),
    retriedPassing: [],
    setAsideItems: rows.filter(isSetAsideFailureRow).map(rowToSetAsideItem),
    slowTests: buildSlowTests(rows),
    csvFileName: options.csvFileName,
    csvRowCount: rows.length,
  };
  const subject = buildEmailSubject(summary, { artifactHealth: summary.artifactHealth });
  const statusBg = report.status === 'Passed' ? COLOR.pass : COLOR.fail;
  const artifactHealthHtml = renderArtifactHealth(report.artifactHealth);
  const moduleTableHtml = renderModuleTable(report.moduleRows);
  const failuresHtml = renderFailures(report.failedTests);
  const flakyHtml = renderFlaky(report.flakyTests);
  const retriedHtml = renderRetriedPassing(report.retriedPassing);
  const setAsideHtml = renderSetAside(report.setAsideItems);
  const slowestHtml = renderSlowest(report.slowTests);

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLOR.bg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${COLOR.text};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.bg};padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:${COLOR.card};border-radius:12px;overflow:hidden;border:1px solid ${COLOR.border};border-collapse:separate;">

        <tr><td bgcolor="${statusBg}" style="background:${statusBg};padding:24px 28px;color:#ffffff;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;font-weight:600;">BP Customer Panel | ${escapeHtml(report.heroLabel)}</div>
          <div style="font-size:30px;font-weight:700;margin-top:6px;line-height:1.15;">QA ${escapeHtml(report.status)}</div>
          <div style="font-size:14px;opacity:0.95;margin-top:2px;">${escapeHtml(report.subjectDate)} | ${escapeHtml(report.runAt)}</div>
        </td></tr>

        <tr><td style="padding:16px 16px 0 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              ${kpiCard('Total', report.totals.total, COLOR.neutralBar)}
              ${kpiCard('Passed', report.totals.passed, COLOR.pass)}
              ${kpiCard('Failed', report.totals.failed, COLOR.fail)}
              ${kpiCard('Flaky', report.totals.flaky, COLOR.flaky)}
            </tr>
          </table>
        </td></tr>

        <tr><td style="padding:10px 22px 0 22px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.zebra};border:1px solid ${COLOR.border};border-radius:8px;border-collapse:separate;">
            <tr><td style="padding:14px 16px;font-size:13px;color:${COLOR.text};line-height:1.6;">
              <div><span style="color:${COLOR.muted};font-weight:600;">Environment</span> &nbsp; ${escapeHtml(report.baseUrl)}</div>
              <div><span style="color:${COLOR.muted};font-weight:600;">Run at</span> &nbsp; ${escapeHtml(report.runAt)}</div>
              <div><span style="color:${COLOR.muted};font-weight:600;">Duration</span> &nbsp; ${escapeHtml(report.duration)}</div>
              ${report.reportKind === 'smoke' ? `<div><span style="color:${COLOR.muted};font-weight:600;">Duration source</span> &nbsp; ${escapeHtml(report.durationSourceLabel)}</div>` : ''}
            </td></tr>
          </table>
        </td></tr>

        <tr><td style="padding:16px 22px 0 22px;">${artifactHealthHtml}</td></tr>

        <tr><td style="padding:24px 22px 0 22px;">
          <h3 style="margin:0 0 12px 0;font-size:16px;color:${COLOR.text};">Per-module breakdown</h3>
          ${moduleTableHtml}
        </td></tr>

        <tr><td style="padding:24px 22px 0 22px;">
          <h3 style="margin:0 0 10px 0;font-size:16px;color:${COLOR.text};">Failures <span style="color:${COLOR.muted};font-weight:400;">(${report.totals.failed})</span></h3>
          ${failuresHtml}
        </td></tr>

        <tr><td style="padding:24px 22px 0 22px;">
          <h3 style="margin:0 0 10px 0;font-size:16px;color:${COLOR.text};">Flaky - passed on retry <span style="color:${COLOR.muted};font-weight:400;">(${report.flakyTests.length})</span></h3>
          ${flakyHtml}
        </td></tr>

        ${retriedHtml ? `<tr><td style="padding:24px 22px 0 22px;"><h3 style="margin:0 0 10px 0;font-size:16px;color:${COLOR.text};">Passed on retry <span style="color:${COLOR.muted};font-weight:400;">(${report.retriedPassing.length})</span></h3>${retriedHtml}</td></tr>` : ''}

        ${setAsideHtml ? `<tr><td style="padding:24px 22px 0 22px;">${setAsideHtml}</td></tr>` : ''}

        <tr><td style="padding:24px 22px 0 22px;">
          <h3 style="margin:0 0 10px 0;font-size:16px;color:${COLOR.text};">Top 10 slowest tests</h3>
          ${slowestHtml}
        </td></tr>

        <tr><td style="background:${COLOR.zebra};padding:18px 22px;font-size:12px;color:${COLOR.muted};border-top:1px solid ${COLOR.border};margin-top:24px;">
          Full per-test results attached as <code>${escapeHtml(report.csvFileName)}</code> (${report.csvRowCount} rows).
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function kpiCard(label, value, accentColor) {
  return `
    <td valign="top" width="25%" style="padding:6px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.card};border:1px solid ${COLOR.border};border-radius:8px;border-collapse:separate;">
        <tr><td bgcolor="${accentColor}" style="background:${accentColor};height:4px;line-height:4px;font-size:0;border-top-left-radius:8px;border-top-right-radius:8px;">&nbsp;</td></tr>
        <tr><td style="padding:14px 16px;">
          <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:${COLOR.muted};font-weight:600;">${escapeHtml(label)}</div>
          <div style="font-size:28px;font-weight:700;color:${COLOR.text};margin-top:4px;line-height:1.1;">${escapeHtml(String(value))}</div>
        </td></tr>
      </table>
    </td>`;
}

function tableHeader(label) {
  const align = ['Module', 'Controller', 'Duration', 'Test'].includes(label) ? 'left' : 'center';
  return `<th align="${align}" style="background:${COLOR.headerBg};color:${COLOR.headerText};padding:10px 12px;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(label)}</th>`;
}

function renderArtifactHealth(artifactHealth) {
  if (artifactHealth.isComplete) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.passSoft};border:1px solid ${COLOR.pass};border-radius:8px;border-collapse:separate;">
      <tr><td style="padding:12px 14px;font-size:13px;color:${COLOR.text};">
        <strong style="color:${COLOR.pass};">Report artifacts complete:</strong>
        ${artifactHealth.receivedCount}/${artifactHealth.expectedCount} expected JSON summaries were available.
      </td></tr>
    </table>`;
  }

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.warnSoft};border:1px solid ${COLOR.warn};border-left:4px solid ${COLOR.warn};border-radius:8px;border-collapse:separate;">
      <tr><td style="padding:14px 16px;color:${COLOR.text};">
        <div style="font-size:13px;font-weight:700;color:${COLOR.warn};text-transform:uppercase;letter-spacing:0.06em;">Incomplete report artifacts</div>
        <div style="font-size:13px;color:${COLOR.text};margin-top:6px;line-height:1.5;">
          Received ${artifactHealth.receivedCount}/${artifactHealth.expectedCount} expected JSON summaries.
          This email was sent with partial data.
        </div>
      </td></tr>
    </table>`;
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Aggregate test rows by module/controller for the email table.
 *
 * - Description:
 * - This helper groups rows by suite, totals pass/fail/flaky/skip counts, records slow
 * - tests, and determines the module status displayed in the email.
 *
 * - Usage:
 * - Used by renderEmailHtml before rendering the module summary table.
 * - Module names are later normalized to controller-style labels.
 */
function buildModuleRows(rows) {
  const bySuite = new Map();
  for (const row of rows) {
    const current = bySuite.get(row.testSuite) ?? {
      passed: 0,
      failed: 0,
      flaky: 0,
      total: 0,
      durationMs: 0,
    };

    current.durationMs += row.durationMs;
    if (row.flaky) {
      current.total++;
      current.flaky++;
    } else if (row.status === 'passed') {
      current.total++;
      current.passed++;
    } else if (isRealFailureRow(row)) {
      current.total++;
      current.failed++;
    } else if (!isSkippedRow(row)) {
      current.total++;
    }

    bySuite.set(row.testSuite, current);
  }

  return [...bySuite.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([suite, counts]) => ({
      name: suite,
      passed: counts.passed,
      failed: counts.failed,
      flaky: counts.flaky,
      total: counts.total,
      duration: formatDuration(counts.durationMs),
    }));
}

function renderModuleTable(moduleRows) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid ${COLOR.border};border-radius:8px;overflow:hidden;">
    <thead><tr>
      ${['Module', 'Passed', 'Failed', 'Flaky', 'Total', 'Duration'].map(tableHeader).join('')}
    </tr></thead>
    <tbody>
      ${moduleRows.map((row, index) => {
        const bg = index % 2 === 0 ? COLOR.card : COLOR.zebra;
        const border = index === 0 ? '' : `border-top:1px solid ${COLOR.border};`;
        const failedStyle = row.failed > 0 ? `color:${COLOR.fail};font-weight:700;` : `color:${COLOR.text};`;
        const flakyStyle = row.flaky > 0 ? `color:${COLOR.flaky};font-weight:600;` : `color:${COLOR.text};`;

        return `<tr style="background:${bg};">
          <td style="padding:10px 12px;font-size:13px;${border}color:${COLOR.text};font-weight:600;">${escapeHtml(row.name)}</td>
          <td align="center" style="padding:10px 12px;font-size:13px;${border}color:${COLOR.text};">${row.passed}</td>
          <td align="center" style="padding:10px 12px;font-size:13px;${border}${failedStyle}">${row.failed}</td>
          <td align="center" style="padding:10px 12px;font-size:13px;${border}${flakyStyle}">${row.flaky}</td>
          <td align="center" style="padding:10px 12px;font-size:13px;${border}color:${COLOR.text};">${row.total}</td>
          <td style="padding:10px 12px;font-size:13px;${border}color:${COLOR.muted};">${escapeHtml(row.duration)}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>`;
}

function renderSlowest(slowTests) {
  if (!slowTests.length) {
    return `<p style="color:${COLOR.muted};margin:0;">None.</p>`;
  }

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid ${COLOR.border};border-radius:8px;overflow:hidden;">
    <thead><tr>
      ${['Duration', 'TC ID', 'Controller', 'Test'].map(tableHeader).join('')}
    </tr></thead>
    <tbody>
    ${slowTests.map((test, index) => `
      <tr style="background:${index % 2 === 0 ? COLOR.card : COLOR.zebra};">
        <td style="padding:10px 12px;font-size:13px;${index > 0 ? `border-top:1px solid ${COLOR.border};` : ''}color:${COLOR.text};font-family:Menlo,Consolas,monospace;font-weight:700;white-space:nowrap;">${escapeHtml(test.duration)}</td>
        <td align="center" style="padding:10px 12px;font-size:12px;${index > 0 ? `border-top:1px solid ${COLOR.border};` : ''}color:${COLOR.muted};font-family:Menlo,Consolas,monospace;white-space:nowrap;">${escapeHtml(test.tcId || '-')}</td>
        <td style="padding:10px 12px;font-size:13px;${index > 0 ? `border-top:1px solid ${COLOR.border};` : ''}color:${COLOR.muted};white-space:nowrap;">${escapeHtml(test.module)}</td>
        <td style="padding:10px 12px;font-size:13px;${index > 0 ? `border-top:1px solid ${COLOR.border};` : ''}color:${COLOR.text};line-height:1.45;">${escapeHtml(test.title)}</td>
      </tr>`).join('')}
    </tbody>
  </table>`;
}

function renderFailures(failedTests) {
  if (!failedTests.length) {
    return `<p style="color:${COLOR.muted};margin:0;">No real failures.</p>`;
  }

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:4px solid ${COLOR.fail};background:${COLOR.card};border-radius:6px;border-collapse:separate;">
      <tr><td style="padding:4px 0;">
        ${failedTests.slice(0, 50).map((test) => `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid ${COLOR.border};">
            <tr><td style="padding:10px 14px;">
              <div>
                ${test.tcId ? `<span style="display:inline-block;background:${COLOR.failSoft};color:${COLOR.fail};font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;font-family:Menlo,Consolas,monospace;">${escapeHtml(test.tcId)}</span>` : ''}
                <span style="color:${COLOR.muted};font-size:12px;margin-left:8px;">[${escapeHtml(test.module)}]</span>
              </div>
              <div style="font-size:13px;color:${COLOR.text};margin-top:4px;">${escapeHtml(test.title)}</div>
              ${test.errorPreview ? `<div style="margin-top:6px;background:${COLOR.failSoft};border-radius:4px;padding:8px 10px;"><code style="color:${COLOR.fail};font-size:12px;font-family:Menlo,Consolas,monospace;">${escapeHtml(test.errorPreview)}</code></div>` : ''}
            </td></tr>
          </table>`).join('')}
      </td></tr>
    </table>`;
}

function renderFlaky(flakyTests) {
  if (!flakyTests.length) {
    return `<p style="color:${COLOR.muted};margin:0;">None.</p>`;
  }

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:4px solid ${COLOR.flaky};background:${COLOR.card};border-radius:6px;border-collapse:separate;">
      <tr><td style="padding:4px 0;">
        ${flakyTests.slice(0, 50).map((test) => `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid ${COLOR.border};">
            <tr><td style="padding:8px 14px;">
              <div>
                ${test.tcId ? `<span style="display:inline-block;background:${COLOR.flakySoft};color:${COLOR.flaky};font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;font-family:Menlo,Consolas,monospace;">${escapeHtml(test.tcId)}</span>` : ''}
                <span style="color:${COLOR.muted};font-size:12px;margin-left:8px;">[${escapeHtml(test.module)}]</span>
                <span style="color:${COLOR.muted};font-size:12px;margin-left:8px;">attempts: ${test.attempts}</span>
              </div>
              <div style="font-size:13px;color:${COLOR.text};margin-top:4px;">${escapeHtml(test.title)}</div>
            </td></tr>
          </table>`).join('')}
      </td></tr>
    </table>`;
}

function renderRetriedPassing(retriedPassing) {
  return retriedPassing.length
    ? `<ul style="padding-left:18px;margin:0;color:${COLOR.text};font-size:13px;">
      ${retriedPassing.slice(0, 30).map((test) => `
        <li style="margin:4px 0;">
          ${test.tcId ? `<code style="color:${COLOR.muted};">${escapeHtml(test.tcId)}</code> | ` : ''}
          <strong style="color:${COLOR.muted};">[${escapeHtml(test.module)}]</strong>
          ${escapeHtml(test.title)}
          <span style="color:${COLOR.muted};">(attempts: ${test.attempts})</span>
        </li>`).join('')}
    </ul>`
    : '';
}

function renderSetAside(setAsideItems) {
  return setAsideItems.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.flakySoft};border:1px solid ${COLOR.flaky};border-left:4px solid ${COLOR.flaky};border-radius:8px;border-collapse:separate;">
      <tr><td style="padding:14px 16px;">
        <div style="font-size:13px;font-weight:700;color:${COLOR.warn};text-transform:uppercase;letter-spacing:0.06em;">Set-aside ledger (${setAsideItems.length})</div>
        <ul style="padding-left:18px;margin:10px 0 0 0;color:${COLOR.text};font-size:13px;">
          ${setAsideItems.map((item) => `
            <li style="margin:4px 0;">
              <code style="background:${COLOR.card};color:${COLOR.warn};padding:1px 6px;border-radius:4px;font-size:12px;">${escapeHtml(item.tcId)}</code>
              ${item.module ? `<span style="color:${COLOR.muted};">[${escapeHtml(item.module)}]</span>` : ''}
              ${item.error ? `<br/><code style="color:${COLOR.warn};font-size:12px;">${escapeHtml(item.error)}</code>` : ''}
            </li>`).join('')}
        </ul>
      </td></tr>
    </table>`
    : '';
}

function buildSlowTests(rows) {
  return [...rows]
    .sort((left, right) => right.durationMs - left.durationMs)
    .slice(0, 10)
    .map((row) => ({
      ...rowToDisplayTest(row),
      duration: formatDuration(row.durationMs),
    }));
}

function rowToDisplayTest(row) {
  return {
    tcId: extractTcId(row.testCaseName),
    module: moduleNameFromSuite(row.testSuite),
    title: removeTcId(row.testCaseName),
    attempts: Math.max(1, row.retryCount + 1),
    errorPreview: truncateText(row.errorMessage, 300),
  };
}

function rowToSetAsideItem(row) {
  return {
    tcId: extractTcId(row.testCaseName) || row.status,
    module: moduleNameFromSuite(row.testSuite),
    error: truncateText(row.errorMessage || row.status, 300),
  };
}

function moduleNameFromSuite(testSuite) {
  return controllerNameFromSuite(testSuite);
}

function controllerNameFromSuite(testSuite) {
  const normalized = normalizePath(testSuite);
  const withoutExtension = path.basename(normalized).replace(/\.spec\.[jt]s$/, '').replace(/\.[jt]s$/, '');
  return toTitleWords(withoutExtension || testSuite || 'unknown');
}

function formatServiceLabel(serviceName) {
  return toTitleWords(String(serviceName || '').replace(/-service$/, ''));
}

function toTitleWords(value) {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function extractTcId(value) {
  return String(value || '').match(/\b[A-Z]+(?:-[A-Z0-9]+)+\b/)?.[0]
    || String(value || '').match(/\bBP-TC-\d+\b/)?.[0]
    || '';
}

function removeTcId(value) {
  return String(value || '').replace(/\b([A-Z]+(?:-[A-Z0-9]+)+|BP-TC-\d+):?\s*/g, '').trim();
}

function truncateText(value, maxLength) {
  const text = String(value || '');
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function isFailureStatus(status) {
  return ['failed', 'timedOut', 'interrupted'].includes(status);
}

function isSkippedRow(row) {
  return row.status === 'skipped';
}

function isSetAsideFailureRow(row) {
  if (!isFailureStatus(row.status)) {
    return false;
  }

  return /\b(ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ERR_NETWORK|socket hang up|network error|connect timeout|TLS|SSL)\b/i
    .test(row.errorMessage || '');
}

function isRealFailureRow(row) {
  return isFailureStatus(row.status) && !isSetAsideFailureRow(row);
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Convert collected test rows into a CSV attachment.
 *
 * - Description:
 * - This function emits the service name, suite, test case, status, duration, retry
 * - count, flaky flag, error message, and source file for each collected row.
 *
 * - Usage:
 * - Called by main to create the CSV file attached to the email.
 * - Keep columns stable because recipients may use this output for tracking.
 */
function toCsv(rows) {
  const headers = [
    'Service name',
    'Test suite',
    'Test case name',
    'Test status',
    'Execution duration',
    'Retry count',
    'Flaky status',
    'Error message or failure reason',
  ];
  const lines = [headers.map(csvCell).join(',')];

  for (const row of rows) {
    lines.push([
      row.serviceName,
      row.testSuite,
      row.testCaseName,
      row.status,
      formatDuration(row.durationMs),
      String(row.retryCount),
      row.flaky ? 'Yes' : 'No',
      row.errorMessage,
    ].map(csvCell).join(','));
  }

  return `${lines.join('\n')}\n`;
}

function csvCell(value) {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Build the MIME email message with HTML and CSV attachment.
 *
 * - Description:
 * - This helper creates a multipart MIME payload containing the HTML summary and a
 * - base64-encoded CSV attachment, with generated boundaries for each email.
 *
 * - Usage:
 * - Called by main immediately before SMTP send.
 * - Keep attachment content type text/csv for compatibility with email clients.
 */
function buildMimeMessage({ from, to, subject, html, attachment }) {
  const boundary = `bp-api-summary-${Date.now()}`;
  const encodedAttachment = Buffer.from(attachment.content, 'utf8')
    .toString('base64')
    .replace(/.{1,76}/g, '$&\r\n')
    .trim();

  return [
    `From: ${from}`,
    `To: ${to.join(', ')}`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    html,
    '',
    `--${boundary}`,
    `Content-Type: ${attachment.contentType}; name="${attachment.fileName}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${attachment.fileName}"`,
    '',
    encodedAttachment,
    '',
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Send the prepared MIME message through SMTP.
 *
 * - Description:
 * - This function performs the SMTP handshake, enforces encrypted transport before
 * - sending credentials, authenticates with AUTH LOGIN, writes recipients, sends the
 * - DATA payload, and closes the connection cleanly.
 *
 * - Usage:
 * - Called by main after the HTML and CSV report artifacts are generated.
 * - Use EMAIL_DRY_RUN=1 to skip this transport step during local validation.
 */
async function sendMail(config, message) {
  let socket = await connect(config);
  let reader = createSmtpReader(socket);

  await expectCode(reader, 220);
  await sendCommand(socket, reader, `EHLO ${smtpClientName()}`, [250]);

  if (config.port !== 465) {
    const ehloResponse = reader.lastResponse || '';
    if (!/STARTTLS/i.test(ehloResponse)) {
      throw new Error('SMTP server did not advertise STARTTLS; refusing to send credentials over an unencrypted connection.');
    }

    await sendCommand(socket, reader, 'STARTTLS', [220]);
    socket = await upgradeToTls(socket, config.host);
    reader = createSmtpReader(socket);
    await sendCommand(socket, reader, `EHLO ${smtpClientName()}`, [250]);
  }

  await sendCommand(socket, reader, 'AUTH LOGIN', [334]);
  await sendCommand(socket, reader, Buffer.from(config.username).toString('base64'), [334]);
  await sendCommand(socket, reader, Buffer.from(config.password).toString('base64'), [235]);
  await sendCommand(socket, reader, `MAIL FROM:<${config.from}>`, [250]);

  for (const recipient of config.to) {
    await sendCommand(socket, reader, `RCPT TO:<${recipient}>`, [250, 251]);
  }

  await sendCommand(socket, reader, 'DATA', [354]);
  socket.write(`${message}\r\n.\r\n`);
  await expectCode(reader, 250);
  await sendCommand(socket, reader, 'QUIT', [221]);
  socket.end();
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Open the SMTP socket connection.
 *
 * - Description:
 * - This helper creates either a TLS socket or a plain TCP socket depending on the
 * - configured port and resolves once the connection is ready for SMTP commands.
 *
 * - Usage:
 * - Used by sendMail before SMTP handshake and authentication.
 * - Port 465 uses implicit TLS; other ports start plain and may upgrade with STARTTLS.
 */
function connect(config) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(new Error(`SMTP connection failed: ${error.message}`));
    const socket = config.port === 465
      ? tls.connect({ host: config.host, port: config.port, servername: config.host }, () => resolve(socket))
      : net.connect({ host: config.host, port: config.port }, () => resolve(socket));

    socket.once('error', onError);
  });
}

/**
 * - Author: Anuj
 * - Date: 16 July 2026
 *
 * - Summary: Create a line-aware SMTP response reader.
 *
 * - Description:
 * - This helper buffers socket data and resolves SMTP responses only after complete
 * - response lines are available, including multi-line SMTP replies.
 *
 * - Usage:
 * - Used by sendMail to sequence SMTP commands safely.
 * - Keep response parsing strict so failed SMTP commands surface clear errors.
 */
function createSmtpReader(socket) {
  const pending = [];
  const waiting = [];
  let buffer = '';
  const reader = {
    lastResponse: '',
    read() {
      if (pending.length) {
        return Promise.resolve(pending.shift());
      }

      return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    },
  };

  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let response;
    while ((response = extractSmtpResponse(buffer))) {
      buffer = buffer.slice(response.length);
      reader.lastResponse = response;
      const waiter = waiting.shift();
      if (waiter) {
        waiter.resolve(response);
      } else {
        pending.push(response);
      }
    }
  });

  socket.on('error', (error) => {
    const waiter = waiting.shift();
    if (waiter) {
      waiter.reject(error);
    }
  });

  return reader;
}

function extractSmtpResponse(buffer) {
  const lines = buffer.split(/\r?\n/);
  if (!buffer.endsWith('\n')) {
    lines.pop();
  }

  if (!lines.length) {
    return null;
  }

  for (let index = 0; index < lines.length; index++) {
    if (/^\d{3}\s/.test(lines[index])) {
      return `${lines.slice(0, index + 1).join('\r\n')}\r\n`;
    }
  }

  return null;
}

async function sendCommand(socket, reader, command, expectedCodes) {
  socket.write(`${command}\r\n`);
  await expectCode(reader, expectedCodes);
}

async function expectCode(reader, expectedCodes) {
  const allowed = Array.isArray(expectedCodes) ? expectedCodes : [expectedCodes];
  const response = await reader.read();
  const code = Number(response.slice(0, 3));
  if (!allowed.includes(code)) {
    throw new Error(`Unexpected SMTP response ${code}: ${response.trim()}`);
  }
}

function upgradeToTls(socket, host) {
  return new Promise((resolve, reject) => {
    const secureSocket = tls.connect({ socket, servername: host }, () => resolve(secureSocket));
    secureSocket.once('error', reject);
  });
}

function smtpClientName() {
  return process.env.CI_SERVER_HOST || 'localhost';
}

function formatDuration(ms) {
  const value = Number(ms) || 0;
  if (value < 1000) {
    return `${Math.round(value)}ms`;
  }

  const seconds = value / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return `${minutes}m ${remainingSeconds}s`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: resolveTimeZone(),
  }).format(date).replace(',', '');
}

function formatDateTime(date) {
  const timeZone = resolveTimeZone();
  const formatted = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(date).replace(',', '');

  return `${formatted} ${timeZone}`;
}

function resolveTimeZone() {
  const fallback = 'Asia/Kolkata';
  const requested = process.env.TZ || fallback;

  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: requested }).format(new Date());
    return requested;
  } catch {
    return fallback;
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeFileName(value) {
  return String(value).replace(/[^a-zA-Z0-9._-]+/g, '-');
}

function relativePath(filePath) {
  return path.relative(ROOT_DIR, filePath);
}

main().catch((error) => {
  console.error(`Failed to send test summary email: ${error.message}`);
  process.exit(1);
});
