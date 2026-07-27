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

  onTestBegin(test: TestCase, result: TestResult): void {
    const retry = result.retry > 0 ? ` | retry=${result.retry}` : '';
    console.log(`[RUN ] ${this.testTitle(test)}${retry}`);
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Mirror stdout and retain recent API/auth log lines per test result.
   *
   * - Description:
   * - This hook forwards normal stdout to the terminal and stores the last five
   * - framework API/AUTH log lines for each running test result.
   *
   * - Usage:
   * - Invoked by Playwright whenever a test writes to stdout.
   * - Stored log lines are printed later when a test fails.
   */
  onStdOut(chunk: string | Buffer, test?: TestCase, result?: TestResult): void {
    const text = chunk.toString();
    process.stdout.write(text);

    if (!test || !result) {
      return;
    }

    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!/^\[(API|AUTH)\]/.test(trimmed)) {
        continue;
      }

      const logs = this.recentApiLogs.get(result) ?? [];
      logs.push(trimmed);
      this.recentApiLogs.set(result, logs.slice(-5));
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
    const label = this.statusLabel(test, result);
    const retry = result.retry > 0 ? ` | retry=${result.retry}` : '';
    console.log(`[${label}] ${this.testTitle(test)} | ${formatDuration(result.duration)}${retry}`);

    if (result.status === 'skipped') {
      this.printSkipReason(test, result);
    }

    if (this.shouldPrintFailureDetails(test, result)) {
      this.printFailure(test, result);
    }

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

  private testTitle(test: TestCase): string {
    return test.title;
  }

  private printSkipReason(test: TestCase, result: TestResult): void {
    const skip = [...result.annotations, ...test.annotations].find((annotation) => annotation.type === 'skip');
    if (skip?.description) {
      console.log(`Reason: ${skip.description}`);
    }
  }

  private shouldPrintFailureDetails(test: TestCase, result: TestResult): boolean {
    if (test.expectedStatus === 'failed' && result.status === 'failed') {
      return false;
    }

    return result.status === 'failed' || result.status === 'timedOut' || result.status === 'interrupted';
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Print concise failure diagnostics for a failed test result.
   *
   * - Description:
   * - This helper removes noisy stack frames from the error message, prints the test
   * - file location, and appends recent API/auth call metadata captured from stdout.
   *
   * - Usage:
   * - Called by onTestEnd for failed, timed-out, or interrupted tests.
   * - Keeps tokens and passwords out of the log by relying on sanitized API logs.
   */
  private printFailure(test: TestCase, result: TestResult): void {
    const message = result.error?.message ?? result.error?.value;

    if (message) {
      console.log('');
      console.log('Reason:');
      console.log(this.cleanErrorMessage(message));
    }

    console.log('');
    console.log('Location:');
    console.log(`${test.location.file}:${test.location.line}`);

    const logs = this.recentApiLogs.get(result);
    if (logs?.length) {
      console.log('');
      console.log('Recent API calls:');
      for (const log of logs) {
        console.log(log.replace(/^\[(API|AUTH)\]\s*/, ''));
      }
    }
  }

  private cleanErrorMessage(message: string): string {
    return message
      .replace(/\u001b\[[0-9;]*m/g, '')
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('at '))
      .join('\n')
      .trim();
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
