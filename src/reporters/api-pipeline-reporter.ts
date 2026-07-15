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

class ApiPipelineReporter implements Reporter {
  private suite?: Suite;
  private startedAt = Date.now();
  private readonly recentApiLogs = new Map<TestResult, string[]>();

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
