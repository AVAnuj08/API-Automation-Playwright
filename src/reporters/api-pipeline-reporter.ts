import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';
import { formatDuration } from '../core/api-logger';

type TestOutcome = ReturnType<TestCase['outcome']>;

interface SummaryCounts {
  passed: number;
  failed: number;
  skipped: number;
  flaky: number;
  timedOut: number;
  expectedFailed: number;
  unexpectedPassed: number;
}

interface TestCaseLabel {
  id: string;
  description: string;
}

interface ApiEndpointInfo {
  method?: string;
  path: string;
}

/**
 * - Author: Anuj
 * - Date: 15 July 2026
 *
 * - Summary: Custom Playwright reporter for compact API pipeline logs.
 *
 * - Description:
 * - This reporter prints a run header, per-test status lines, failure diagnostics,
 * - recent API/auth calls for failed tests, and a final summary suitable for CI logs.
 * - It keeps detailed HTML/JUnit/JSON artifacts separate from concise terminal output.
 *
 * - Usage:
 * - Registered in playwright.config.ts alongside HTML, JUnit, and JSON reporters.
 * - Used automatically by Playwright test runs in local and GitLab execution.
 */
class ApiPipelineReporter implements Reporter {
  private suite?: Suite;
  private startedAt = Date.now();
  private readonly recentApiLogs = new Map<TestResult, string[]>();
  private readonly apiFailureLogs = new Map<TestResult, string[]>();

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Print run metadata when Playwright starts.
   *
   * - Description:
   * - This hook captures the active suite, start time, project names, base URLs,
   * - worker count, and retry policy for the current test run.
   *
   * - Usage:
   * - Invoked by Playwright before test execution begins.
   * - Helps CI users confirm which project/environment actually ran.
   */
  onBegin(config: FullConfig, suite: Suite): void {
    this.suite = suite;
    this.startedAt = Date.now();

    const activeProjectNames = suite.suites.map((child) => child.title).filter((title) => title.length > 0);
    const activeProjects = activeProjectNames.length
      ? config.projects.filter((project) => activeProjectNames.includes(project.name))
      : config.projects;
    const projectNames = activeProjectNames.join(', ') || config.projects.map((project) => project.name).join(', ') || 'default';
    const baseURLs = [...new Set(
      activeProjects
        .map((project) => project.use.baseURL)
        .filter((value): value is string => typeof value === 'string' && value.length > 0)
    )];
    const retries = [...new Set(activeProjects.map((project) => project.retries))].join(', ');

    console.log('=== BotPenguin API Test Run ===');
    console.log(`Project: ${projectNames}`);
    console.log(`Base URL: ${baseURLs.join(', ') || 'not configured'}`);
    console.log(`Workers: ${String(config.workers)}`);
    console.log(`Retries: ${retries || '0'}`);
    console.log(`Started: ${this.formatDate(new Date(this.startedAt))}`);
    console.log('');
  }

  onTestBegin(): void {
    // Keep terminal output centered on the final per-test result block.
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Mirror stdout and retain recent API/auth log lines per test result.
   *
   * - Description:
   * - This hook forwards normal stdout to the terminal and stores the last five
   * - framework API/AUTH log lines plus failed API response lines for each result.
   *
   * - Usage:
   * - Invoked by Playwright whenever a test writes to stdout.
   * - Stored log lines are printed later when a test fails.
   */
  onStdOut(chunk: string | Buffer, test?: TestCase, result?: TestResult): void {
    const text = chunk.toString();

    if (!test || !result) {
      process.stdout.write(text);
      return;
    }

    const passthroughLines: string[] = [];
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (/^\[(API|AUTH)\]\s+/.test(trimmed)) {
        const logs = this.recentApiLogs.get(result) ?? [];
        logs.push(trimmed);
        this.recentApiLogs.set(result, logs.slice(-5));
        continue;
      }

      if (/^\[FAIL\]\s*:\s*API Endpoint\s*:/.test(trimmed)) {
        const logs = this.apiFailureLogs.get(result) ?? [];
        logs.push(trimmed);
        this.apiFailureLogs.set(result, logs.slice(-5));
        continue;
      }

      if (trimmed) {
        passthroughLines.push(line);
      }
    }

    if (passthroughLines.length) {
      process.stdout.write(`${passthroughLines.join('\n')}\n`);
    }
  }

  onStdErr(chunk: string | Buffer): void {
    process.stderr.write(chunk);
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Print the final status line and diagnostics for one test.
   *
   * - Description:
   * - This hook classifies the Playwright result, prints duration and retry details,
   * - includes skip reasons, and emits failure diagnostics when the failure is real.
   *
   * - Usage:
   * - Invoked by Playwright after each test attempt completes.
   * - Keeps failure context close to the failing test in CI output.
   */
  onTestEnd(test: TestCase, result: TestResult): void {
    this.printResultBlock(test, result);
    console.log('');
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Print aggregate test-run counts and artifact locations.
   *
   * - Description:
   * - This hook calculates pass/fail/skip/flaky/timeout totals from the completed
   * - Playwright suite and prints known report artifact paths for review.
   *
   * - Usage:
   * - Invoked by Playwright once the run has completed.
   * - Use alongside generated HTML, JUnit, and JSON reports for full triage.
   */
  onEnd(result: FullResult): void {
    const counts = this.summaryCounts();
    const duration = formatDuration(result.duration || Date.now() - this.startedAt);

    console.log('=== Summary ===');
    console.log(`Passed: ${counts.passed}`);
    console.log(`Failed: ${counts.failed}`);
    console.log(`Skipped: ${counts.skipped}`);
    console.log(`Flaky: ${counts.flaky}`);
    console.log(`Timed out: ${counts.timedOut}`);
    console.log(`Expected failed: ${counts.expectedFailed}`);
    console.log(`Unexpected passed: ${counts.unexpectedPassed}`);
    console.log(`Duration: ${duration}`);
    console.log('HTML report: playwright-report/index.html');
    console.log('JUnit report: reports/playwright/junit.xml');
  }

  private statusLabel(test: TestCase, result: TestResult): string {
    if (test.expectedStatus === 'failed' && result.status === 'failed') {
      return 'XFAIL';
    }

    if (test.expectedStatus === 'failed' && result.status === 'passed') {
      return 'XPASS';
    }

    switch (result.status) {
      case 'passed':
        return 'PASS';
      case 'failed':
        return 'FAIL';
      case 'skipped':
        return 'SKIP';
      case 'timedOut':
        return 'TIME';
      case 'interrupted':
        return 'STOP';
    }
  }

  private printResultBlock(test: TestCase, result: TestResult): void {
    const testCase = this.parseTestCaseLabel(test);
    const endpoint = this.resolveEndpoint(test, result);
    const failureLine = this.latestApiFailure(result);

    console.log(`[Test Case] : ${testCase.id} | ${testCase.description}`);
    console.log(`[API Endpoint] : ${this.formatEndpoint(endpoint)}`);
    console.log(`[API Controller] : ${this.controllerName(endpoint.path)}`);
    console.log(this.formatResultLine(test, result, testCase.id, endpoint.path, failureLine));
  }

  private skipReason(test: TestCase, result: TestResult): string {
    const skip = [...result.annotations, ...test.annotations].find((annotation) => annotation.type === 'skip');
    return skip?.description || 'N/A';
  }

  private formatResultLine(
    test: TestCase,
    result: TestResult,
    testCaseId: string,
    endpointPath: string,
    failureLine?: string,
  ): string {
    if (result.status === 'skipped') {
      return `[SKIP] : ${testCaseId} - Skipped | Reason : ${this.skipReason(test, result)}`;
    }

    if (result.status === 'passed') {
      return `[PASS] : ${testCaseId} - Passed`;
    }

    if (test.expectedStatus === 'failed' && result.status === 'failed') {
      return `[PASS] : ${testCaseId} - Passed`;
    }

    if (failureLine) {
      return failureLine;
    }

    const message = this.cleanErrorMessage(result.error?.message ?? result.error?.value ?? result.status);
    return `[FAIL] : API Endpoint : ${endpointPath} | Error Message : ${message || result.status}`;
  }

  private parseTestCaseLabel(test: TestCase): TestCaseLabel {
    const title = test.title.replace(/\s+@\S+/g, '').trim();
    const match = title.match(/^([A-Z]+(?:-[A-Z0-9]+)+):\s*(.*)$/i);

    if (!match) {
      return {
        id: 'N/A',
        description: title || test.title,
      };
    }

    return {
      id: match[1],
      description: match[2].trim() || title,
    };
  }

  private resolveEndpoint(test: TestCase, result: TestResult): ApiEndpointInfo {
    const failurePath = this.latestApiFailurePath(result);
    const matchingFailureCall = failurePath ? this.latestApiCall(result, failurePath) : undefined;
    if (matchingFailureCall) {
      return matchingFailureCall;
    }

    const latestApiCall = this.latestApiCall(result);
    if (latestApiCall) {
      return latestApiCall;
    }

    if (failurePath) {
      return { path: failurePath };
    }

    const titleEndpoint = this.endpointFromTitle(test.title);
    if (titleEndpoint) {
      return titleEndpoint;
    }

    return { path: 'N/A' };
  }

  private latestApiCall(result: TestResult, path?: string): ApiEndpointInfo | undefined {
    const logs = this.recentApiLogs.get(result) ?? [];
    for (const log of [...logs].reverse()) {
      const match = log.match(/^\[API\]\s+([A-Z]+)\s+(.+?)\s+->/);
      if (!match) {
        continue;
      }

      if (path && match[2] !== path) {
        continue;
      }

      return {
        method: match[1],
        path: match[2],
      };
    }

    return undefined;
  }

  private endpointFromTitle(title: string): ApiEndpointInfo | undefined {
    const match = title.match(/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/[^\s,|)]+)/i);
    if (!match) {
      return undefined;
    }

    return {
      method: match[1].toUpperCase(),
      path: match[2],
    };
  }

  private latestApiFailure(result: TestResult): string | undefined {
    const logs = this.apiFailureLogs.get(result) ?? [];
    return logs[logs.length - 1];
  }

  private latestApiFailurePath(result: TestResult): string | undefined {
    const failure = this.latestApiFailure(result);
    return failure?.match(/^\[FAIL\]\s*:\s*API Endpoint\s*:\s*(.+?)\s*\|\s*Error Message\s*:/)?.[1];
  }

  private formatEndpoint(endpoint: ApiEndpointInfo): string {
    if (endpoint.path === 'N/A') {
      return 'N/A';
    }

    return endpoint.method ? `${endpoint.method} ${endpoint.path}` : endpoint.path;
  }

  private controllerName(path: string): string {
    if (!path || path === 'N/A') {
      return 'N/A';
    }

    const pathname = this.pathWithoutQuery(path);
    return pathname.split('/').filter(Boolean)[0] || 'N/A';
  }

  private pathWithoutQuery(path: string): string {
    try {
      if (/^https?:\/\//i.test(path)) {
        return new URL(path).pathname;
      }
    } catch {
      return path;
    }

    return path.split('?')[0];
  }

  private cleanErrorMessage(message: string): string {
    const cleaned = message
      .replace(/\u001b\[[0-9;]*m/g, '')
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('at '))
      .filter((line) => !/^Error:\s*expect\(/i.test(line.trim()))
      .join('\n')
      .trim();

    return cleaned
      .replace(/^Error:\s*/, '')
      .trim() || cleaned;
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Calculate final status counts from the Playwright suite.
   *
   * - Description:
   * - This helper walks all tests and classifies expected failures, unexpected passes,
   * - flaky tests, timeouts, skipped tests, and ordinary pass/fail outcomes.
   *
   * - Usage:
   * - Called by onEnd before printing the final summary.
   * - Mirrors Playwright outcome semantics while keeping pipeline output readable.
   */
  private summaryCounts(): SummaryCounts {
    const counts: SummaryCounts = {
      passed: 0,
      failed: 0,
      skipped: 0,
      flaky: 0,
      timedOut: 0,
      expectedFailed: 0,
      unexpectedPassed: 0,
    };

    for (const test of this.allTests()) {
      const outcome: TestOutcome = test.outcome();

      if (outcome === 'skipped') {
        counts.skipped++;
        continue;
      }

      if (outcome === 'flaky') {
        counts.flaky++;
        continue;
      }

      if (outcome === 'expected') {
        if (test.expectedStatus === 'failed') {
          counts.expectedFailed++;
          continue;
        }

        counts.passed++;
        continue;
      }

      if (test.expectedStatus === 'failed') {
        counts.unexpectedPassed++;
        continue;
      }

      const lastResult = test.results[test.results.length - 1];
      if (lastResult?.status === 'timedOut') {
        counts.timedOut++;
      } else {
        counts.failed++;
      }
    }

    return counts;
  }

  private allTests(): TestCase[] {
    const tests: TestCase[] = [];
    const visit = (suite: Suite): void => {
      tests.push(...suite.tests);
      for (const child of suite.suites) {
        visit(child);
      }
    };

    if (this.suite) {
      visit(this.suite);
    }

    return tests;
  }

  private formatDate(date: Date): string {
    const pad = (value: number): string => String(value).padStart(2, '0');

    return [
      date.getFullYear(),
      '-',
      pad(date.getMonth() + 1),
      '-',
      pad(date.getDate()),
      ' ',
      pad(date.getHours()),
      ':',
      pad(date.getMinutes()),
      ':',
      pad(date.getSeconds()),
    ].join('');
  }
}

export default ApiPipelineReporter;
