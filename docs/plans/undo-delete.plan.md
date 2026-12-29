---
todos:
  - id: data
    status: completed
    content: Add undoDelete to the household data, with tests for synced, offline and recurring entries
  - id: bar
    status: completed
    content: Show a bar with Undo above the tabs after an entry is deleted
  - id: confirmation
    status: completed
    content: Remove the confirmation question for single entries
  - id: browser-check
    status: completed
    content: Check the bar in a browser on a narrow screen and with the keyboard
name: Undo a deleted entry
overview: Offer Undo for a few seconds after an entry is deleted, on every phone and also offline.
isProject: false
---

# Undo a deleted entry

Issue: [#13](https://github.com/BMustapic/shol.digital/issues/13). Build after #32. It doesn't depend on the other plans.

## Approach

**Data.** A deleted entry is already kept with `deleted: true`, so the other phones learn about it. Undo
sets it back to `false` with a later `updatedAt`. The normal rule that the latest edit wins then brings
back the same entry on every phone, whether or not the delete was synced. The server doesn't change.

**Entries of a series** work the same way. Their id stays the same, so no duplicate can appear.

**Bar.** After a delete, a bar above the tabs says "Entry deleted" with an Undo button for 8 seconds. For
an entry of a series it says "Only this one was deleted". A second delete replaces the bar, so only the
last one can be undone. The bar sits in the tab screens and never covers the button of a form. Screen
readers announce it.

**Confirmation.** Undo replaces the question "Delete this entry?". Stopping a series still asks, because
that has no Undo.

Design: no brief needed. The bar uses colours and a button style that exist.

## Files

| Path | Change |
| ---- | ------ |
| `src/lib/household.ts` | `undoDelete(id)` |
| `src/lib/__tests__/household.test.ts` | Undo before a sync, after a sync, offline and for an entry of a series |
| `src/store/store.tsx` | Pass on `undoDelete` and remember the last deleted entry |
| `src/components/undo-bar.tsx` | New bar |
| `src/app/(tabs)/_layout.tsx` | Show the bar above the tabs |
| `src/app/transaction.tsx` | Delete without asking, then offer Undo |

## Steps

1. `data`: write the failing tests, then add `undoDelete`. An entry of a series that was never sent must
   still follow a change to its series after an undo.
2. `bar`: add the bar and its timer.
3. `confirmation`: remove the question in `transaction.tsx`.
4. `browser-check`: delete and undo on all four tabs, at a width of 320 pixels and with the keyboard.

## Out of scope

- Undo for stopping a series, for edits and for turning an entry into a series.
- Undo after the app was closed.

## Decided

- Undo replaces the confirmation question. Someone who misses the 8 seconds has to add the entry again.
- There is no list of deleted entries for now. It can be its own issue.
