# Conventions

## Code Style

- Use TypeScript for maintained framework code and tests.
- Use `import`/`export` syntax.
- Keep helpers small and focused.
- Prefer explicit interfaces for stable response shapes.
- Use `Record<string, unknown>` for uncertain response payloads.

## Test Style

- Test files end in `.spec.ts`.
- Test titles start with a stable case id, such as `TC-SAMPLE-001`.
- Use `@functional` and `@smoke` tags where useful.
- Use the shared `api` fixture for normal requests.
- Use the `authApi` fixture only for login-based authenticated examples.

## Safety

- Keep real credentials in `.env`, CI variables, or a secret manager.
- Do not commit tokens, passwords, private hostnames, customer data, or production payloads.
- Keep sample data synthetic and generic.
