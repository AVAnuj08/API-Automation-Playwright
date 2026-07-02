# Graphify Semantic Staging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stage a real Graphify semantic extraction in a parallel repo-local output path while preserving the current AST-only `graphify-out/` baseline unchanged.

**Architecture:** Use the existing local Graphify runtime at `./.venv/bin/graphify` and run a native `extract` into `graphify-semantic-out/graphify-out/` instead of altering the checked-in baseline directory. Verify success by checking the staged manifest for non-empty `semantic_hash` values and the staged graph for inferred semantic relations beyond structural `contains` edges; add a short rerun note only if the staged command path works cleanly.

**Tech Stack:** Graphify CLI, local Python 3 for verification snippets, Markdown docs

---

### Task 1: Record the staging workflow

**Files:**
- Create: `docs/superpowers/specs/2026-07-02-graphify-semantic-staging-design.md`
- Create: `docs/superpowers/plans/2026-07-02-graphify-semantic-staging.md`

- [ ] **Step 1: Confirm the approved design document exists**

Run: `sed -n '1,220p' docs/superpowers/specs/2026-07-02-graphify-semantic-staging-design.md`
Expected: the spec describes preserving `graphify-out/` and staging semantic output in `graphify-semantic-out/graphify-out/`

- [ ] **Step 2: Confirm the local Graphify runtime is available**

Run: `./.venv/bin/graphify --help`
Expected: help output includes the `extract <path>` command

- [ ] **Step 3: Confirm the baseline graph is AST-only before extraction**

Run: `python3 -c "import json; m=json.load(open('graphify-out/manifest.json')); print(any(bool(v.get('semantic_hash')) for v in m.values()))"`
Expected: `False`

- [ ] **Step 4: Commit the planning artifacts**

```bash
git add docs/superpowers/specs/2026-07-02-graphify-semantic-staging-design.md docs/superpowers/plans/2026-07-02-graphify-semantic-staging.md
git commit -m "docs: plan graphify semantic staging"
```

### Task 2: Run semantic extraction into a parallel folder

**Files:**
- Create: `graphify-semantic-out/graphify-out/`
- Modify: `graphify-semantic-out/graphify-out/manifest.json`
- Modify: `graphify-semantic-out/graphify-out/graph.json`

- [ ] **Step 1: Create the parent staging directory**

Run: `mkdir -p graphify-semantic-out`
Expected: command exits successfully with no output

- [ ] **Step 2: Run Graphify semantic extraction into the staging directory**

Run: `./.venv/bin/graphify extract . --out graphify-semantic-out`
Expected: Graphify writes a fresh semantic graph under `graphify-semantic-out/graphify-out/`

- [ ] **Step 3: Verify the staged manifest exists**

Run: `test -f graphify-semantic-out/graphify-out/manifest.json && echo ok`
Expected: `ok`

- [ ] **Step 4: Verify the staged graph exists**

Run: `test -f graphify-semantic-out/graphify-out/graph.json && echo ok`
Expected: `ok`

- [ ] **Step 5: Commit the staged semantic output if generation succeeds and is intended to be tracked**

```bash
git add graphify-semantic-out
git commit -m "feat: stage graphify semantic extraction"
```

### Task 3: Verify semantic enrichment and baseline preservation

**Files:**
- Modify: `graphify-semantic-out/graphify-out/manifest.json`
- Modify: `graphify-semantic-out/graphify-out/graph.json`
- Verify: `graphify-out/manifest.json`
- Verify: `graphify-out/graph.json`

- [ ] **Step 1: Check for non-empty semantic hashes in the staged manifest**

Run: `python3 -c "import json; m=json.load(open('graphify-semantic-out/graphify-out/manifest.json')); print(sum(1 for v in m.values() if v.get('semantic_hash')))" `
Expected: prints a number greater than `0`

- [ ] **Step 2: Check for non-structural relations in the staged graph**

Run: `python3 -c "import json; g=json.load(open('graphify-semantic-out/graphify-out/graph.json')); rels=sorted({l.get('relation') for l in g.get('links', []) if l.get('relation')}); print([r for r in rels if r != 'contains'][:20])"`
Expected: prints at least one relation other than `contains`

- [ ] **Step 3: Confirm the baseline manifest remains AST-only**

Run: `python3 -c "import json; m=json.load(open('graphify-out/manifest.json')); print(any(bool(v.get('semantic_hash')) for v in m.values()))"`
Expected: `False`

- [ ] **Step 4: Compare baseline and staged manifests at a high level**

Run: `python3 -c "import json; a=json.load(open('graphify-out/manifest.json')); b=json.load(open('graphify-semantic-out/graphify-out/manifest.json')); print(len(a), len(b))"`
Expected: prints two counts showing the staged run produced a comparable manifest size

- [ ] **Step 5: Commit the verified semantic staging work**

```bash
git add graphify-semantic-out
git commit -m "chore: verify graphify semantic staging"
```

### Task 4: Add a minimal rerun note if the staged command path is stable

**Files:**
- Modify: `README-suite.md`

- [ ] **Step 1: Write the failing documentation check by locating the Graphify section**

Run: `rg -n "graphify|Graphify" README-suite.md`
Expected: either an existing section to extend or no matches, which means a short new section is needed

- [ ] **Step 2: Add the minimal rerun note**

```md
## Graphify semantic staging

To preserve the baseline AST graph in `graphify-out/`, run semantic extraction into the parallel staging folder:

```bash
./.venv/bin/graphify extract . --out graphify-semantic-out
```

The semantic build is written to `graphify-semantic-out/graphify-out/`.
```

- [ ] **Step 3: Verify the documentation text is present**

Run: `rg -n "graphify-semantic-out|graphify extract" README-suite.md`
Expected: matches the added rerun note

- [ ] **Step 4: Commit the documentation update**

```bash
git add README-suite.md
git commit -m "docs: add graphify semantic staging note"
```

## Self-Review

- Spec coverage: the plan covers preservation of the baseline, native semantic extraction, verification of semantic hashes and relations, and optional rerun documentation.
- Placeholder scan: no `TODO`, `TBD`, or hand-wavy verification steps remain.
- Type consistency: all paths consistently use `graphify-semantic-out/graphify-out/` as the staged output location.
