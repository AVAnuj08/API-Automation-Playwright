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
const TEMPLATE_PATH = path.join(__dirname, 'email', 'test-summary-template.html');

const REQUIRED_SMTP_ENV = [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USERNAME',
  'SMTP_PASSWORD',
  'SMTP_FROM_EMAIL',
  'SMTP_TO_EMAILS',
];

function main() {
  const smtpConfig = validateSmtpConfig(process.env);
  const serviceName = requireEnv('SERVICE_NAME');
  const runAt = new Date();
  const report = loadPlaywrightReport(RESULTS_JSON_PATH);
  const rows = collectTestRows(report, serviceName);

  if (rows.length === 0) {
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
    throw new Error(`Playwright JSON report is missing: ${relativePath(filePath)}`);
  }

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`Playwright JSON report is invalid: ${error.message}`);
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
  const failedRows = rows.filter((row) => ['failed', 'timedOut', 'interrupted'].includes(row.status));
  const summary = {
    serviceName,
    totalTests: rows.length,
    passedCount: rows.filter((row) => row.status === 'passed').length,
    failedCount: failedRows.length,
    flakyCount: rows.filter((row) => row.flaky).length,
    skippedCount: rows.filter((row) => row.status === 'skipped').length,
    totalDurationMs: rows.reduce((total, row) => total + row.durationMs, 0),
    status: failedRows.length > 0 ? 'FAILED' : 'PASSED',
    pipelineStatus: process.env.CI_PIPELINE_STATUS || (failedRows.length > 0 ? 'failed' : 'passed'),
    environment: process.env.E2_BASE_URL || 'https://e2-api.botpenguin.com',
    reportUrl: process.env.CI_PIPELINE_URL || process.env.CI_JOB_URL || '',
    receivedArtifactCount: report ? 1 : 0,
    expectedArtifactCount: 1,
  };

  return summary;
}

function renderEmailHtml(summary, rows, options) {
  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const subjectDate = formatDate(options.runAt);
  const values = {
    emailSubject: `${summary.serviceName} QA ${summary.status}`,
    statusColor: summary.failedCount > 0 ? '#dc2626' : summary.flakyCount > 0 ? '#d97706' : '#059669',
    runType: process.env.CI_PIPELINE_SOURCE || 'manual',
    status: summary.status,
    subjectDate,
    runAt: options.runAt.toISOString(),
    serviceName: summary.serviceName,
    environment: summary.environment,
    pipelineStatus: summary.pipelineStatus,
    duration: formatDuration(summary.totalDurationMs),
    reportLink: summary.reportUrl ? `<a href="${escapeHtml(summary.reportUrl)}" style="color:#2563eb;">${escapeHtml(summary.reportUrl)}</a>` : 'Not available',
    receivedArtifactCount: String(summary.receivedArtifactCount),
    expectedArtifactCount: String(summary.expectedArtifactCount),
    totalTests: String(summary.totalTests),
    passedCount: String(summary.passedCount),
    failedCount: String(summary.failedCount),
    flakyCount: String(summary.flakyCount),
    moduleRows: renderModuleRows(rows),
    failureRows: renderFailureRows(rows),
    flakyRows: renderFlakyRows(rows),
    slowestRows: renderSlowestRows(rows),
    csvFileName: options.csvFileName,
    csvRowCount: String(rows.length),
  };

  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? '');
}

function renderModuleRows(rows) {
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
    } else if (['failed', 'timedOut', 'interrupted'].includes(row.status)) {
      current.failed++;
    }

    bySuite.set(row.testSuite, current);
  }

  return [...bySuite.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([suite, counts]) => `
      <tr>
        <td style="padding:10px 12px;border-top:1px solid #e5e7eb;font-size:13px;">${escapeHtml(suite)}</td>
        <td align="center" style="padding:10px 12px;border-top:1px solid #e5e7eb;font-size:13px;">${counts.passed}</td>
        <td align="center" style="padding:10px 12px;border-top:1px solid #e5e7eb;font-size:13px;">${counts.failed}</td>
        <td align="center" style="padding:10px 12px;border-top:1px solid #e5e7eb;font-size:13px;">${counts.flaky}</td>
        <td align="center" style="padding:10px 12px;border-top:1px solid #e5e7eb;font-size:13px;">${counts.total}</td>
        <td style="padding:10px 12px;border-top:1px solid #e5e7eb;font-size:13px;">${formatDuration(counts.durationMs)}</td>
      </tr>`)
    .join('');
}

function renderFailureRows(rows) {
  const failed = rows.filter((row) => ['failed', 'timedOut', 'interrupted'].includes(row.status));
  if (!failed.length) {
    return '<div style="padding:10px 12px;font-size:13px;color:#059669;">No failed tests for this service.</div>';
  }

  return failed.map((row) => `
    <div style="padding:10px 12px;border-bottom:1px solid #fee2e2;font-size:13px;">
      <strong>${escapeHtml(row.testCaseName)}</strong>
      <div style="color:#6b7280;margin-top:3px;">${escapeHtml(row.testSuite)} · ${escapeHtml(row.status)} · ${formatDuration(row.durationMs)}</div>
      <div style="margin-top:5px;">${escapeHtml(row.errorMessage || 'No failure message captured.')}</div>
    </div>`).join('');
}

function renderFlakyRows(rows) {
  const flaky = rows.filter((row) => row.flaky);
  if (!flaky.length) {
    return '<div style="padding:10px 12px;font-size:13px;color:#6b7280;">No flaky tests for this service.</div>';
  }

  return flaky.map((row) => `
    <div style="padding:10px 12px;border-bottom:1px solid #fef3c7;font-size:13px;">
      <strong>${escapeHtml(row.testCaseName)}</strong>
      <div style="color:#6b7280;margin-top:3px;">${escapeHtml(row.testSuite)} · retries=${row.retryCount} · ${formatDuration(row.durationMs)}</div>
    </div>`).join('');
}

function renderSlowestRows(rows) {
  return [...rows]
    .sort((left, right) => right.durationMs - left.durationMs)
    .slice(0, 10)
    .map((row) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;font-size:13px;">${escapeHtml(row.testCaseName)}</td>
        <td align="right" style="padding:8px 0;border-bottom:1px solid #e5e7eb;font-size:13px;color:#6b7280;">${formatDuration(row.durationMs)}</td>
      </tr>`)
    .join('');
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
  return date.toISOString().slice(0, 10);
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
