# Notes for coding agents

Shol.Digital is a household expense tracker: an Expo Router app built for the **web only** and installed as a PWA,
plus a small Python server on a home laptop. See README.md for the layout and commands.

- Expo and React Native change between releases. Check the installed version's types or the docs for
  the SDK in `package.json` instead of relying on memory.
- The server uses only Python's standard library and Arch Linux packages, so `pacman -Syu` updates
  everything that the server needs. Keep it that way. A person runs it, because nothing updates by itself.
- The app must keep working with no server: save locally first, sync afterwards.
- Sync rules live in both `src/lib/household.ts` and `server/server.py`. Change them together.
  Phones update later than the server, so the server has to accept requests from older apps.
- The app was first called Expenses. `expenses.local`, the `expense-tracker` command, its folders and
  the database keep those names: changing the address would make every phone start over.
- Stored field names and category ids are already on people's phones. Don't rename them.
- In storage and in the sync messages `expenses` holds income too; `kind` tells them apart.
- Entries made from a series get an id built from the series and the date (`occurrenceId`), so two
  phones never create duplicates. Changing that function would duplicate everyone's history.
- When adding synced fields: add the column to `ADDED_COLUMNS` in the server, raise `VERSION` in
  `local-db.ts` if phones must fetch everything again, and keep older apps working (`version`).
- Before finishing, run `npm test`, `npm run test:server`, `npm run typecheck` and `npm run lint`.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Dev server | `npm start` |
| Test the app | `npm test` |
| Test the server | `npm run test:server` |
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` |
| Build the release | `npm run package` |

## Where docs live

| Folder | What | Written by |
| --- | --- | --- |
| `docs/discovery/` | Business analysis and stakeholder questionnaires | `/discovery`, `/to-questionnaire` |
| `docs/design/` | Design briefs (flows, screens and states) | `/design-brief` |
| `docs/specs/` | Specs and acceptance results | `/to-spec`, `/acceptance-check` |
| `docs/plans/` | Light plan files | `/plan` |
| `docs/adr/`, `CONTEXT.md` | Decisions and glossary (created when first needed) | `/grill-with-docs`, `/domain-modeling` |

## Agent skills

### Issue tracker

GitHub issues on `BMustapic/shol.digital`. The repo is public, so issues are public too. See
`docs/agents/issue-tracker.md`.

### Triage labels

The five default labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Ready and done

No feature work starts without an approved spec or plan. Bugs need a reproduction. See
`docs/agents/ready-and-done.md`.
