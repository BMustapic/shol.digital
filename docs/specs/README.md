# Specs

Durable product and engineering specs (PRD-class). The source of truth for what gets built.

- `<slug>.spec.md`, written by `/to-spec`. Reads `docs/discovery/` and `docs/design/` when they exist.
- `<slug>.acceptance.md`, written by `/acceptance-check` after the feature is built

A spec is approved when the client or product owner says so in the PR or ticket that adds it. Implementation starts only after that (see `docs/agents/ready-and-done.md`).
