# Ready and Done

The gates every piece of work passes in this repo. Agents check these before they start building and before they call work finished. Edit the lists to fit the project; keep them short enough that people actually use them.

## Definition of Ready (before implementation starts)

A feature, change, or ticket is ready when:

- [ ] There is an approved spec (`docs/specs/<slug>.spec.md`) or plan (`docs/plans/<slug>.plan.md`) that covers it
- [ ] Each ticket has acceptance criteria someone other than the author could check
- [ ] Anything with UI has a design brief (`docs/design/<slug>.design.md`) or an explicit "no design needed" note in the spec
- [ ] Open questions are answered, or listed as out of scope
- [ ] Blocking tickets are done

**Exception:** a bug fix with a reproduction does not need a spec. The repro is the spec.

## Definition of Done (before a PR is merged)

- [ ] Acceptance criteria met and checked off
- [ ] Tests added or updated at the seams named in the spec; the repo's test command passes
- [ ] Lint and typecheck commands from `AGENTS.md` pass
- [ ] `/code-review` run against the diff, and its findings resolved or explained
- [ ] For user-facing features: `/acceptance-check` run against the spec's user stories
- [ ] Docs, `CONTEXT.md`, or ADRs updated when behaviour, terms, or decisions changed
- [ ] PR description links the spec or ticket and says how it was verified
