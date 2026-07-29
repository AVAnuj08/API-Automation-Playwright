'use strict';

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const TESTS_DIR = path.join(REPO_ROOT, 'tests');
const OUTPUT_PATH = path.join(REPO_ROOT, 'docs', 'api-documentation', 'api-automation-test-doc.md');
const TEST_FILE_PATTERN = /\.(spec\.ts|js)$/;
const TEST_TITLE_PATTERN = /test(?:\.(?:skip|only|fixme|fail))?\(\s*(["'`])([\s\S]*?)\1\s*,/g;
const CASE_ID_PATTERN = /^((?:[A-Z]+-)?TC-[A-Z0-9-]+)\s*:\s*(.+)$/;
const TAG_PATTERN = /@[A-Za-z0-9_-]+/g;
const TITLE_ENDPOINT_PATTERN = /\b(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s+([^\s]+)/;
const BODY_ENDPOINT_PATTERN = /(?:\.|(?:\bctx\b\s*\.\s*)|(?:\bapi\b\s*\.\s*)|(?:\btestUser\.api\b\s*\.\s*))(?:rawGet|get|post|put|patch|delete)\(\s*(["'`])([^"'`\n]+)\1/;

/**
 * - Author: Anuj
 * - Date: 07 July 2026
 *
 * - Summary: Recursively collect automated test files.
 *
 * - Description:
 * - This function walks the tests directory and returns files that match maintained
 * - Playwright spec naming patterns used by the API automation framework.
 *
 * - Usage:
 * - Used by main before parsing test titles.
 * - Keep the file filter aligned with TEST_FILE_PATTERN when adding new spec types.
 */
function walk(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(entryPath));
      continue;
    }

    if (TEST_FILE_PATTERN.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files;
}

/**
 * - Author: Anuj
 * - Date: 07 July 2026
 *
 * - Summary: Derive a service name from a test file path.
 *
 * - Description:
 * - This function maps both tests/<service>/... and tests/functional/<service>/...
 * - layouts into one normalized service key for the generated coverage document.
 *
 * - Usage:
 * - Used for grouping parsed test cases by service.
 * - Keep mappings simple so the generated document reflects repository structure.
 */
function normalizeServiceName(filePath) {
  const relativePath = path.relative(TESTS_DIR, filePath);
  const segments = relativePath.split(path.sep);
  const rawService = segments[0] === 'functional' && segments[1] ? segments[1] : segments[0];

  return rawService.replace(/-service$/, '');
}

function formatServiceHeading(serviceName) {
  return serviceName
    .split('-')
    .map((part) => {
      if (part.toLowerCase() === 'ai') {
        return 'AI';
      }

      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function escapeMarkdownCell(value) {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
}

/**
 * - Author: Anuj
 * - Date: 07 July 2026
 *
 * - Summary: Extract structured automated test cases from one spec file.
 *
 * - Description:
 * - This parser reads Playwright test titles, keeps titles that begin with a TC case
 * - id, extracts tags, and infers an API endpoint from the title or test body.
 *
 * - Usage:
 * - Used by main for every discovered spec file.
 * - Keep test titles in the TC-... format so automation coverage is documented.
 */
function parseTestCases(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const matches = [...source.matchAll(TEST_TITLE_PATTERN)];
  const cases = [];

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const title = match[2].trim();
    const caseIdMatch = title.match(CASE_ID_PATTERN);

    if (!caseIdMatch) {
      continue;
    }

    const caseId = caseIdMatch[1];
    const detail = caseIdMatch[2].trim();
    const tags = detail.match(TAG_PATTERN) ?? [];
    const description = detail.replace(TAG_PATTERN, '').replace(/\s{2,}/g, ' ').trim();
    const titleEndpointMatch = description.match(TITLE_ENDPOINT_PATTERN);
    const titleMethod = titleEndpointMatch?.[1];
    const titleEndpoint = titleEndpointMatch?.[2];
    const bodyStart = match.index + match[0].length;
    const bodyEnd = index + 1 < matches.length ? matches[index + 1].index : source.length;
    const body = source.slice(bodyStart, bodyEnd);
    const bodyEndpoint = body.match(BODY_ENDPOINT_PATTERN)?.[2];

    cases.push({
      service: normalizeServiceName(filePath),
      caseId,
      description,
      tags: tags.join(' ') || '-',
      method: titleMethod ?? '-',
      endpoint: titleEndpoint ?? bodyEndpoint ?? '-',
    });
  }

  return cases;
}

function compareCases(a, b) {
  return a.caseId.localeCompare(b.caseId, undefined, { numeric: true }) || a.description.localeCompare(b.description);
}

function countAutomatedApis(cases) {
  return new Set(cases.map((testCase) => `${testCase.method} ${testCase.endpoint}`)).size;
}

/**
 * - Author: Anuj
 * - Date: 07 July 2026
 *
 * - Summary: Render the generated API automation coverage markdown.
 *
 * - Description:
 * - This function groups parsed test cases by service, builds a summary table, and
 * - renders one detailed markdown table per service.
 *
 * - Usage:
 * - Used by main before writing docs/api-documentation/api-automation-test-doc.md.
 * - Regenerate the document after adding or changing automated test coverage.
 */
function renderDocument(cases) {
  const groupedCases = new Map();

  for (const testCase of cases) {
    if (!groupedCases.has(testCase.service)) {
      groupedCases.set(testCase.service, []);
    }

    groupedCases.get(testCase.service).push(testCase);
  }

  const services = [...groupedCases.keys()].sort((left, right) => left.localeCompare(right));
  const lines = [
    '# API Automation Test Doc',
    '',
    '> Auto-generated from automated Playwright API tests.',
    '> Run `npm run generate:api-automation-test-doc` to refresh this file after adding or updating test coverage.',
    '',
  ];

  if (services.length === 0) {
    lines.push('No automated test cases with structured test case IDs were found.');
    return `${lines.join('\n')}\n`;
  }

  lines.push('## Automated API Coverage Summary');
  lines.push('');
  lines.push('| Service | Automated APIs Count | Automated Test Cases Count |');
  lines.push('| --- | --- | --- |');

  let totalApiCount = 0;

  for (const service of services) {
    const serviceCases = groupedCases.get(service);
    const apiCount = countAutomatedApis(serviceCases);
    totalApiCount += apiCount;
    lines.push(`| ${escapeMarkdownCell(formatServiceHeading(service))} | ${apiCount} | ${serviceCases.length} |`);
  }

  lines.push(`| Total | ${totalApiCount} | ${cases.length} |`);
  lines.push('');

  for (const service of services) {
    const serviceCases = groupedCases.get(service).sort(compareCases);

    lines.push(`## ${formatServiceHeading(service)}`);
    lines.push('');
    lines.push('| Test Case ID | Test Case Description/Title | Tag | API Endpoint |');
    lines.push('| --- | --- | --- | --- |');

    for (const testCase of serviceCases) {
      lines.push(
        `| ${escapeMarkdownCell(testCase.caseId)} | ${escapeMarkdownCell(testCase.description)} | ${escapeMarkdownCell(testCase.tags)} | ${escapeMarkdownCell(testCase.endpoint)} |`,
      );
    }

    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

/**
 * - Author: Anuj
 * - Date: 07 July 2026
 *
 * - Summary: Generate the API automation test documentation artifact.
 *
 * - Description:
 * - This script entrypoint discovers spec files, parses structured test-case titles,
 * - renders markdown coverage, and writes the generated document under docs.
 *
 * - Usage:
 * - Run through npm run generate:api-automation-test-doc or the existing test scripts.
 * - The script is also executed by the GitLab smoke pipeline before tests run.
 */
function main() {
  const testFiles = walk(TESTS_DIR);
  const cases = testFiles.flatMap(parseTestCases);
  const output = renderDocument(cases);

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, output, 'utf8');

  console.log(`Generated ${path.relative(REPO_ROOT, OUTPUT_PATH)} with ${cases.length} test case entries.`);
}

main();
