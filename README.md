# Shol.Digital

**Your money. Your rules.**

A shared expense and income tracker for one household. An old laptop at home keeps the data, and
each phone installs the app from it. It works on iPhone and Android, with no app store, account or
cloud service.

![Income added on one phone appears on the other, and recurring entries are added a month later](docs/demo.gif)

## What it does

- **Expenses and income**, each with its own categories, an optional note and a date.
- **One-time or recurring:** weekly, every 2 weeks, monthly or yearly.
- **Everything is shared.** Each entry shows who added it. The budget and currency are shared too.
- **Works away from home.** Every phone has a full copy and syncs when it is back on your Wi-Fi.
- **Home network only.** The laptop answers private IPv4 addresses and nothing else.
- **Also:** a monthly budget, insights by month and category, search, CSV export, and light and dark
  themes that follow the phone unless you choose one in Settings.

## Set up the laptop

You need a laptop that stays on, connected to your home router.

1. Install Debian 13. In the installer, leave the desktop out and choose "SSH server".
2. In your router, reserve a fixed IP address for the laptop. Don't set up port forwarding.
3. Copy `expense-server.tar.gz` to the laptop. If you only have this repository, build the file
   first (see [Develop](#develop)).
4. On the laptop, as root:

   ```sh
   tar xzf expense-server.tar.gz
   ./expense-server/install.sh
   ```

At the end it prints the address to open on each phone and your household code.

The installer sets up the web server, the `expenses.local` name, nightly backups and automatic
security updates. It also keeps the laptop awake with the lid closed. Two options are there if you
need them: `--name` changes the `expenses.local` name, and `--ip` sets the laptop's address if the
wrong one is picked. With `--name shol`, for example, the address is `shol.local`.

## Set up each phone

1. On your home Wi-Fi, open `http://expenses.local`, in Safari on iPhone or Chrome on Android.
2. Follow the steps on that page to install the certificate and add the app to the Home Screen.
3. Open the app from the Home Screen and enter your name and the household code.

The certificate is needed because phones only let a web app work offline over trusted HTTPS. It is
made on your laptop and can only vouch for `.local` names and home network addresses.

## Good to know

- **Recurring entries** are added on their date, or the next time someone opens the app. If the 31st
  doesn't exist in a month, the last day is used.
- **To change one recurring entry**, open it from the list. **To change or stop the whole series**,
  open Recurring from Home. Entries that were already added stay as they are.
- **The budget counts expenses only.** Income doesn't raise it.
- **If two people change the same entry**, the latest edit wins.
- **Changing the currency** changes the symbol. It doesn't convert amounts.

## Update

Copy the new `expense-server.tar.gz` to the laptop and run the same two commands again. Your data,
household code, certificate and the `.local` name are kept.

Each phone downloads the new version the next time the app is opened at home, and uses it after the
app has been closed and opened again.

## Look after it

Run these on the laptop as root:

| Command | What it does |
| --- | --- |
| `expense-tracker code` | Shows the household code |
| `expense-tracker devices` | Lists paired phones and when they last synced |
| `expense-tracker remove-device 2` | Stops a lost phone from syncing. It keeps the copy it has. |
| `expense-tracker backup /mnt/usb` | Saves a copy to a folder. It doesn't check that a drive is connected there. |
| `expense-tracker restore FILE` | Goes back to a saved copy |
| `journalctl -u expense-tracker -u caddy` | Shows the logs |

**Backups** are made every night at 03:00 and the last 30 are kept, by default in
`/var/lib/expense-tracker/backups` on the laptop's own disk. To survive a broken disk, set
`EXPENSES_BACKUP_DIR` in `/etc/default/expense-tracker` to a folder on a USB drive.
Mount the drive under `/mnt`. If it isn't connected, or the folder is on the main disk, the nightly
backup fails and saves nothing. To check the last one, run `systemctl status expense-tracker-backup`.

**After a restore**, each phone sends its copy again, so changes made since the backup come back too.
The data from before the restore is kept in a separate file, and the command prints where.

## If something doesn't work

| Problem | What to try |
| --- | --- |
| `expenses.local` doesn't open | Check that the phone is on your home Wi-Fi, then use the IP address the installer printed. |
| The phone says the connection isn't private | The certificate isn't trusted yet. On iPhone, also turn it on under Settings › General › About › Certificate Trust Settings. |
| Settings says "Not connected to your home Wi-Fi" while you're at home | Check that the laptop is on. Guest Wi-Fi often blocks access to other devices, so use the main network. |
| It stopped working after the laptop's IP address changed | Run `install.sh` again. |

## Develop

Needs Node.js 22 or newer and Python 3.11 or newer. On Windows, use Git Bash.

```sh
npm install
npm test               # app logic and sync
npm run test:server    # server
npm run typecheck
npm run lint
npm run package        # builds release/expense-server.tar.gz
```

GitHub runs these checks on every pull request. It also installs the package on a test machine, opens
the app with and without the server, syncs and makes a backup.

The app is built with Expo and React Native for the web. It saves to the phone first and syncs
afterwards. The server is one Python file with no dependencies, storing data in SQLite behind the
Caddy web server.

| Path | What it holds |
| --- | --- |
| `src/app` | Screens. Each file is a route. |
| `src/components`, `src/constants` | Interface parts, theme and categories |
| `src/lib/household.ts` | The phone's data and syncing |
| `src/lib/recurrence.ts` | Dates and entries of recurring series |
| `src/lib/local-db.ts` | Storage on the phone (IndexedDB) |
| `public`, `scripts` | What makes it installable and work offline, and the check of an installed app |
| `server` | Server, its tests, the installer and the web server configuration |

Amounts are stored as whole hundredths (`1250` is 12.50), so totals never pick up rounding errors.
Read [AGENTS.md](AGENTS.md) before changing how syncing or stored data works.
