---
todos:
  - id: language-files
    status: completed
    content: Add the English and Croatian texts, plural forms and formats, with tests
  - id: choice
    status: completed
    content: Follow the phone's language at first and add a choice in Settings
  - id: screens
    status: completed
    content: Move every text of the app into the language files
  - id: server-errors
    status: completed
    content: Add a code to every server error and translate it in the app
  - id: setup-page
    status: completed
    content: Write the setup page in both languages
  - id: checks
    status: completed
    content: Make a missing translation or a text outside the language files fail a check
  - id: look
    status: completed
    content: Check every screen in both languages at a width of 320 pixels
  - id: croatian-reader
    status: pending
    content: Have a Croatian speaker read all texts, also on a real phone
name: English (UK) and Croatian
overview: Translate the app, the server errors and the setup page, with British and Croatian formats.
isProject: false
---

# English (UK) and Croatian

Issue: [#10](https://github.com/BMustapic/shol.digital/issues/10). Build after #32, #13 and #12, because it touches almost every screen. Their texts
are then translated once.

## Approach

**No new package.** Each language is one TypeScript file with the same keys. A text with a number, date
or name in it is a function that returns the whole sentence. Croatian can then use its own word order and
cases, such as "9. ožujka" next to "ožujak". The type of the English file is the rule for the others, so
a missing text fails `npm run typecheck`. A third language is one new file and one line in the list.

**Plurals** use the browser's `Intl.PluralRules`, with the forms one, few and other for Croatian.

**Formats** come from the chosen language and never from the device: `en-GB` or `hr-HR` for money and
24-hour time. Numeric dates are `09/03/2026` or `09. 03. 2026.`.

**In the code.** Screens use a `useLanguage()` hook. Functions in `src/lib` get the language as an
argument, so they stay easy to test and no text stays in the old language after a change.

**Choice.** At first the app follows the phone: Croatian if that is the phone's first language, otherwise
English. Settings has Device, English and Hrvatski, saved on each phone like the theme. The choice also
sets the page's `lang`, so that screen readers pronounce the words correctly.

**Server errors.** Each error keeps its English `error` text for older apps and gets a `code`, such as
`wrong_code`. The app translates the code. For a code it doesn't know, it shows a general text.

**Setup page.** One file holds both languages and a link to switch. It picks the phone's language and
shows English without JavaScript.

**CSV** stays in English, so files from two phones match. Category ids stay the same.

Design: no brief needed. Only texts change, plus one choice in Settings that looks like Appearance.

## Files

| Path | Change |
| ---- | ------ |
| `src/lib/languages/en.ts`, `hr.ts`, `index.ts` | New: the texts, the list of languages and the plural helper |
| `src/store/language.tsx` | New: `useLanguage()`, next to `theme.tsx` |
| `src/lib/types.ts`, `src/lib/household.ts` | Save the choice, and keep the error's code for the sync text |
| `src/lib/dates.ts`, `money.ts`, `recurrence.ts`, `sync-text.ts`, `summary.ts` | Take the language as an argument. Search uses the translated category names |
| `src/lib/csv.ts` | Always use the English names |
| `src/constants/categories.ts` | Labels move to the language files |
| `src/app/**`, `src/components/**` | Use the texts, including labels for screen readers |
| `src/lib/api.ts`, `server/server.py`, `server/test_server.py` | Error codes |
| `server/setup/index.html` | Both languages |
| `eslint.config.js` | Report text written directly in a screen |
| `scripts/check-app.mjs` | Open the app in English, whatever Chrome's language is |
| `src/lib/__tests__/*` | Both languages, with 1, 2, 5, 11, 21 and 22 for plurals |
| `README.md` | The languages and how to add one |

## Steps

1. `language-files`: write the tests for plurals, dates, times and money first. Run them with the device
   set to American English too.
2. `choice`: add the hook and the row in Settings.
3. `screens`: move the texts one screen at a time.
4. `server-errors`: add the codes and a test that every error has one.
5. `setup-page`: the names of the phones' menus must match a phone set to Croatian.
6. `checks`: use ESLint's own `no-restricted-syntax` rule. Try it with a text left in a screen on purpose.
7. `look`: take screenshots of every screen in both languages.
8. `croatian-reader`: I write the Croatian texts, and a person approves them before the merge.

## Out of scope

- The phone's own date picker and the OK and Cancel buttons of its messages. They follow the phone's
  language, and a web page can't change that.
- The app's name, the text shown when the phone installs it, the README, the installer and the commands on
  the laptop.
- Notes and names that people typed.
