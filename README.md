# Expenses

A shared tracker for one household's expenses and income. A laptop at home keeps the data, and each phone installs
the app from it as a web app (PWA). It works on iPhone and Android without an app store.

- **Home network only.** The laptop answers private IPv4 addresses and nothing else.
- **Works away from home.** Every phone has a full copy. Changes sync when it is back on your Wi-Fi.
- **Everything is shared:** expenses, income, recurring entries, budget and currency. Each entry
  shows who added it. The
  light or dark theme is chosen per phone and follows the device by default.
- If two people change the same entry, the latest edit wins.
- **Recurring entries** (weekly, every 2 weeks, monthly or yearly) are added by the phones on their
  date, or the next time the app is opened. Each one can be edited or deleted on its own. Editing
  the series changes only the entries still to come.

## Set up the laptop

1. Install Debian 13. In the installer, leave the desktop out and choose "SSH server".
2. In your router, reserve a fixed IP address for the laptop. Don't set up port forwarding.
3. Copy `expense-server.tar.gz` to the laptop, then, as root:

   ```sh
   tar xzf expense-server.tar.gz
   ./expense-server/install.sh
   ```

It prints the address to open on each phone and your household code. Run a newer release the same
way to update. The data, code and certificate are kept, and phones pick up the new app by
themselves the next time they are at home; it is used once the app has been closed and reopened.

If the laptop's IP address changes, run `install.sh` again.

## Set up each phone

On your home Wi-Fi, open `http://expenses.local` and follow the steps there. You install a
certificate once, add the app to the Home Screen, and enter your name and the household code.

The certificate is needed because phones only let a web app work offline over trusted HTTPS. It is
made on your laptop and can only vouch for `.local` names and home network addresses.

## Look after it

| Command on the laptop (as root) | What it does |
| --- | --- |
| `expense-tracker code` | Shows the household code |
| `expense-tracker devices` | Lists paired phones and when they last synced |
| `expense-tracker remove-device 2` | Stops a lost phone from syncing |
| `expense-tracker backup /mnt/usb` | Saves a copy to a folder |
| `expense-tracker restore FILE` | Goes back to a saved copy |
| `journalctl -u expense-tracker -u caddy` | Shows the logs |

A backup is made every night at 03:00 and the last 30 are kept, by default on the laptop's own disk.
To survive a broken disk, set `EXPENSES_BACKUP_DIR` in `/etc/default/expense-tracker` to a folder on
a USB drive.

After a restore, each phone sends its copy again, so changes made since the backup come back too.

## Develop

Needs Node.js 22 or newer and Python 3.11 or newer.

```sh
npm install
npm test               # app logic and sync
npm run test:server    # server
npm run typecheck
npm run lint
npm run package        # builds release/expense-server.tar.gz
```

| Path | What it holds |
| --- | --- |
| `src/app` | Screens. Each file is a route. |
| `src/components`, `src/constants` | Interface parts, theme and categories |
| `src/lib/household.ts` | The phone's data and syncing |
| `src/lib/recurrence.ts` | Dates and entries of recurring series |
| `src/lib/local-db.ts` | Storage on the phone (IndexedDB) |
| `public`, `scripts` | What makes it installable and work offline |
| `server` | Server, its tests, the installer and the web server configuration |

Amounts are whole hundredths (`1250` is 12.50) so totals never pick up rounding errors.
