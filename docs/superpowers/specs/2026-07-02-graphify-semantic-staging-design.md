# Graphify Semantic Staging Design

Date: 2026-07-02

## Goal

Add real Graphify semantic extraction for this repository while preserving the current AST-only baseline in `graphify-out/`.

## Current State

- `graphify-out/` exists as the current baseline graph output.
- `graphify-out/manifest.json` currently contains empty `semantic_hash` values across tracked files, which is the working indicator that the baseline is AST-only.
- The local Graphify runtime is available at `./.venv/bin/graphify`.
- The repo guidance expects Graphify workflows to remain usable after updates.

## Decision

We will stage semantic extraction in a parallel output location first instead of overwriting `graphify-out/`.

## Recommended Output Shape

- Keep the current baseline unchanged at `graphify-out/`.
- Generate a separate semantic build in a stable repo-local path:
  - `graphify-semantic-out/graphify-out/`

This keeps the generated folder in Graphify's native layout while making the intent obvious.

## Approach

1. Run Graphify semantic extraction against the repository root using the local binary.
2. Direct output to a parallel repo-local directory so the generated result lands at:
   - `graphify-semantic-out/graphify-out/`
3. Do not copy or mutate the existing AST output.
4. Compare the staged semantic manifest and graph against the baseline.

## Verification

The staged run is considered successful only if all of the following are true:

- `graphify-semantic-out/graphify-out/manifest.json` exists.
- At least some `semantic_hash` values are non-empty.
- The staged graph contains semantic or inferred relations beyond structural `contains` edges.
- The baseline `graphify-out/` remains unchanged.

## Constraints

- Prefer Graphify-native generation over custom post-processing.
- Keep the solution additive and reversible.
- Avoid destructive cleanup of current graph outputs.
- Because semantic extraction may require an LLM backend, execution may depend on available environment credentials or network approval.

## Risks

### Missing backend configuration

If no supported backend credentials are available, semantic extraction may fail before producing semantic hashes.

### Network restrictions

If the backend call is blocked by the sandbox, the extraction will need escalated approval.

### Large corpus cost

The repository includes very large markdown files under `docs/test-cases/`, so semantic extraction may take longer or need tuned concurrency.

## Implementation Notes

- Start with Graphify's native `extract` command instead of `update`, because `update` is AST-only.
- Prefer a clean staged directory over mixing copied baseline artifacts with semantic output.
- Add a short rerun note only if the staged workflow succeeds and the command path is stable enough to document.

## Out Of Scope

- Replacing the baseline `graphify-out/`
- Normalizing the staged folder name away from Graphify's native nested output during the first pass
- Adding custom semantic enrichment code outside Graphify
