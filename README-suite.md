# Suite Runbook

## Local Commands

```bash
npm run check
npm test
npm run test:smoke
npm run test:functional
```

## Reports

| Report | Path |
| --- | --- |
| HTML | `playwright-report/` |
| JUnit XML | `reports/playwright/junit.xml` |
| JSON | `reports/playwright/results.json` |

## Notes

The checked-in tests target a public placeholder API. Replace the sample specs and docs when connecting the framework to your own service.
