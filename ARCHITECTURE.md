# Architecture

This is a generic Playwright API automation starter.

```text
npm script
  -> Playwright runner
    -> playwright.config.ts
      -> environment configuration
      -> project selection
      -> reporters
    -> tests
      -> src/core/fixtures.ts
        -> ApiClient
          -> configured REST API
```

## Runtime Layers

| Layer | Responsibility |
| --- | --- |
| `playwright.config.ts` | Loads `.env`, configures timeouts, workers, reporters, projects, and `API_BASE_URL` |
| `src/core/client.ts` | Thin HTTP wrapper around Playwright `APIRequestContext` |
| `src/auth/auth-helper.ts` | Optional login helper for APIs that return bearer tokens |
| `src/core/fixtures.ts` | Shared `api` and `authApi` fixtures |
| `tests/` | Sample functional and smoke specs |

## Design Notes

- This framework is API-only.
- Tests use TypeScript and Playwright assertions.
- Product-specific endpoints, credentials, service names, and generated manual cases have been removed.
- The default API is a public placeholder so the framework can run as a starter project.
