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

  const subject = `${serviceName} QA ${summary.status} - ${summary.totalTests} tests`;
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
        const errorMessage = findErrorMessage(results);

        rows.push({
          serviceName,
          testSuite: deriveSuiteName(fileName, parentTitles),
          testCaseName: [...parentTitles, spec.title].filter(Boolean).join(' › '),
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

function findErrorMessage(results) {
  for (const result of [...results].reverse()) {
    if (Array.isArray(result.errors) && result.errors.length) {
      const messages = result.errors
        .map((error) => error.message || error.value)
        .filter(Boolean)
        .map(cleanErrorMessage);
      if (messages.length) {
        return messages.join(' | ');
      }
    }

    if (result.error?.message || result.error?.value) {
      return cleanErrorMessage(result.error.message || result.error.value);
    }
  }

  return '';
}

function cleanErrorMessage(message) {
  return String(message)
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('at '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sumDurations(results) {
  return results.reduce((total, result) => total + (Number(result.duration) || 0), 0);
}

function summarizeRows(rows, serviceName, report) {
  const failedRows = rows.filter(isRealFailureRow);
  const artifactHealth = report.artifactHealth;
  const summary = {
    serviceName,
    totalTests: rows.length,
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

function renderEmailHtml(summary, rows, options) {
  const reportKind = process.env.REPORT_KIND || process.env.TEST_REPORT_KIND || 'smoke';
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
    moduleRows: buildModuleRows(rows),
    jobRows: buildModuleRows(rows).map((row) => ({ ...row, name: path.basename(row.name) || row.name })),
    failedTests: rows.filter(isRealFailureRow).map(rowToDisplayTest),
    flakyTests: rows.filter((row) => row.flaky).map(rowToDisplayTest),
    retriedPassing: [],
    setAsideItems: rows.filter(isSetAsideFailureRow).map(rowToSetAsideItem),
    slowTests: buildSlowTests(rows),
    csvFileName: options.csvFileName,
    csvRowCount: rows.length,
  };
  const subject = `${summary.serviceName} QA ${summary.status}`;
  const statusBg = report.status === 'Passed' ? COLOR.pass : COLOR.fail;
  const artifactHealthHtml = renderArtifactHealth(report.artifactHealth);
  const moduleTableHtml = renderModuleTable(report.moduleRows);
  const jobTableHtml = renderJobTable(report.jobRows);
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

        <tr><td style="padding:24px 22px 0 22px;">
          <h3 style="margin:0 0 12px 0;font-size:16px;color:${COLOR.text};">Module job summary</h3>
          ${jobTableHtml}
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
  const align = label === 'Module' || label === 'Duration' ? 'left' : 'center';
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

    current.total++;
    current.durationMs += row.durationMs;
    if (row.flaky) {
      current.flaky++;
    } else if (row.status === 'passed') {
      current.passed++;
    } else if (isRealFailureRow(row)) {
      current.failed++;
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

function renderJobTable(jobRows) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid ${COLOR.border};border-radius:8px;overflow:hidden;">
    <thead><tr>
      ${['Slice', 'Passed', 'Failed', 'Flaky', 'Duration'].map(tableHeader).join('')}
    </tr></thead>
    <tbody>
      ${jobRows.map((row, index) => {
        const bg = index % 2 === 0 ? COLOR.card : COLOR.zebra;
        const border = index === 0 ? '' : `border-top:1px solid ${COLOR.border};`;
        const failedStyle = row.failed > 0 ? `color:${COLOR.fail};font-weight:700;` : `color:${COLOR.text};`;
        const flakyStyle = row.flaky > 0 ? `color:${COLOR.flaky};font-weight:600;` : `color:${COLOR.text};`;

        return `<tr style="background:${bg};">
          <td style="padding:10px 12px;font-size:13px;${border}color:${COLOR.text};">${escapeHtml(row.name)}</td>
          <td align="center" style="padding:10px 12px;font-size:13px;${border}color:${COLOR.text};">${row.passed}</td>
          <td align="center" style="padding:10px 12px;font-size:13px;${border}${failedStyle}">${row.failed}</td>
          <td align="center" style="padding:10px 12px;font-size:13px;${border}${flakyStyle}">${row.flaky}</td>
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
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;">
    ${slowTests.map((test, index) => `
      <tr><td style="padding:6px 0;font-size:13px;color:${COLOR.text};${index > 0 ? `border-top:1px solid ${COLOR.border};` : ''}">
        <span style="display:inline-block;background:${COLOR.zebra};color:${COLOR.text};font-size:12px;font-weight:600;padding:2px 8px;border-radius:4px;font-family:Menlo,Consolas,monospace;margin-right:8px;">${escapeHtml(test.duration)}</span>
        ${test.tcId ? `<code style="background:${COLOR.zebra};color:${COLOR.muted};font-size:11px;padding:2px 6px;border-radius:4px;margin-right:6px;">${escapeHtml(test.tcId)}</code>` : ''}
        <span style="color:${COLOR.muted};font-size:12px;">[${escapeHtml(test.module)}]</span>
        ${escapeHtml(test.title)}
      </td></tr>`).join('')}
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
  const normalized = normalizePath(testSuite);
  const withoutExtension = normalized.replace(/\.[jt]s$/, '');
  return path.basename(withoutExtension) || testSuite || 'unknown';
}

function extractTcId(value) {
  return String(value || '').match(/\bTC-[A-Z]+-\d+\b/)?.[0]
    || String(value || '').match(/\bBP-TC-\d+\b/)?.[0]
    || '';
}

function removeTcId(value) {
  return String(value || '').replace(/\b(TC-[A-Z]+-\d+|BP-TC-\d+):?\s*/g, '').trim();
}

function truncateText(value, maxLength) {
  const text = String(value || '');
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function isFailureStatus(status) {
  return ['failed', 'timedOut', 'interrupted'].includes(status);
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

function connect(config) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(new Error(`SMTP connection failed: ${error.message}`));
    const socket = config.port === 465
      ? tls.connect({ host: config.host, port: config.port, servername: config.host }, () => resolve(socket))
      : net.connect({ host: config.host, port: config.port }, () => resolve(socket));

    socket.once('error', onError);
  });
}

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
