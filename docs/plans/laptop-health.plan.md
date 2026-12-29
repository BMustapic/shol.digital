---
todos:
  - id: record-backups
    status: completed
    content: Record in the database when the nightly backup worked or failed, with tests
  - id: send-health
    status: completed
    content: Add the laptop's health to every sync answer, with tests
  - id: save-on-phone
    status: completed
    content: Save the last known health on the phone, with tests
  - id: show
    status: completed
    content: Show the health in Settings and a warning on Home
  - id: check
    status: completed
    content: Check in the Arch Linux check on GitHub that a failed backup reaches the phone
  - id: docs
    status: completed
    content: Describe the warnings and what to do in the README
name: Laptop health in the app
overview: Show the last good backup in Settings and warn about failed backups and low disk space.
isProject: false
---

# Show whether the laptop and its backups are working

Issue: [#12](https://github.com/BMustapic/shol.digital/issues/12). Build after #32. It doesn't depend on the other plans.

## Approach

**Recording.** The backup runs as root, and a USB drive may not be readable for the server. So the server
can't look at the files itself. `command_backup` writes the result to the `meta` table instead: the time
of the last good backup, or that the last one failed. Only a backup without a folder argument counts,
because a copy made by hand doesn't show that the nightly one works. SQLite gives files that root creates
to the owner of the database, so the server can still open it. The check on GitHub proves that.

**Sending.** Every sync answer gets a new field:
`health: { lastBackupAt, warnings: ["backup_failed", "backup_old", "disk_low"] }`. Older apps ignore it.
The server decides about warnings, so the limits are in one place:

- `backup_failed`: the last nightly backup failed or was stopped. The server marks it as failed before it
  starts, and removes the mark when it worked.
- `backup_old`: no good backup for more than 2 days. Before the first backup, the time counts from the
  installation, or from the first update to this version.
- `disk_low`: less than 2 GB free on the disk with the database.

**On the phone.** The app saves the last health it got and when. Without a connection, Settings shows it
with "As of 29 December, 15:05". It leaves this out for the first minute. With an older server there is no `health`, and nothing is shown.

**Where.** The "Home server" card in Settings always shows the last good backup. A warning also shows on
Home, because few people open Settings. Tapping it opens Settings, which says what to do on the laptop.

Design: no brief needed. It adds lines to an existing card and one small card on Home.

## Files

| Path | Change |
| ---- | ------ |
| `server/server.py` | Record backups, add `health` to `sync()`, keep the recorded times in `command_restore` |
| `server/test_server.py` | Good, failed, old and missing backup, low disk space and a restore |
| `src/lib/api.ts`, `src/lib/types.ts` | The optional `health` field |
| `src/lib/household.ts` | Save and publish it |
| `src/lib/health-text.ts` and a test | Texts for each warning and for its age |
| `src/app/(tabs)/settings.tsx`, `src/app/(tabs)/index.tsx` | Show it |
| `.github/workflows/ci.yml` | After the backup that must fail, the sync answer has `backup_failed`. After the next good one, it doesn't |
| `README.md` | What each warning means |

## Steps

1. `record-backups`: a restore keeps the current times, or an old copy would cause a false warning. It
   prepares everything in a copy first, so stopping it halfway changes nothing or everything.
2. `send-health`: read the disk space with `shutil.disk_usage`, from Python's standard library.
3. `save-on-phone`: store it with the other device fields. The phone's database version stays the same.
4. `show`: add the lines in Settings and the card on Home.
5. `check`: extend the "Back up" step on GitHub.
6. `docs`: add the warnings to the table "If something doesn't work".

## Out of scope

- A notification when a backup fails. It can follow after [#22](https://github.com/BMustapic/shol.digital/issues/22).
- A warning that the laptop is off. The phone can't tell that from not being at home.
- Checking what is inside a backup, disk errors and Arch Linux updates.
