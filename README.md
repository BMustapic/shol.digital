# Shol.Digital

**Your money. Your rules.**

A shared expense and income tracker for one household. An old laptop at home keeps the data, and
each phone installs the app from it. It works on iPhone and Android, with no app store, account or
cloud service.

![Income added on one phone appears on the other, and recurring entries are added a month later](docs/demo.gif)

## What it does

- **Expenses and income**, each with its own categories, an optional note and a date.
- **One-time or recurring:** weekly, every 2 weeks, monthly or yearly.
- **Everything is shared.** Each entry shows who added it. The budget is shared too.
- **Works away from home.** Every phone has a full copy and syncs when it is back on your Wi-Fi.
- **Home network only.** The laptop answers private IPv4 addresses and nothing else.
- **English or Croatian.** The app follows the phone's language unless you choose one in Settings.
- **Also:** a monthly budget, insights by month and category, search, CSV export, and light and dark
  themes that follow the phone unless you choose one in Settings.

## Set up the laptop

You need a laptop that stays on, connected to your home router.

1. Install [Arch Linux](https://wiki.archlinux.org/title/Installation_guide). It needs no desktop. Add
   the `openssh` package if you want to reach the laptop from another computer.
2. In your router, reserve a fixed IP address for the laptop. Don't set up port forwarding.
3. Copy `expense-server.tar.gz` to the laptop. If you only have this repository, build the file
   first (see [Develop](#develop)).
4. On the laptop, as root:

   ```sh
   tar xzf expense-server.tar.gz
   ./expense-server/install.sh
   ```

At the end it prints the address to open on each phone and your household code.

The installer sets up the web server, the `expenses.local` name and nightly backups. It also keeps the
laptop awake with the lid closed. If a package it needs is missing, it updates all of Arch Linux too,
because Arch doesn't support updating only some packages. Two options are there if you need them:
`--name` changes the `expenses.local` name, and `--ip` sets the laptop's address if the wrong one is
picked. With `--name shol`, for example, the address is `shol.local`.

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
- **Amounts are always in euros.** You can't choose another currency.

## Update

Copy the new `expense-server.tar.gz` to the laptop and run the same two commands again. Your data,
household code, certificate and the `.local` name are kept.

Each phone downloads the new version the next time the app is opened at home, and uses it after the
app has been closed and opened again.

## Look after it

**The laptop doesn't update itself.** About once a month, read the news on
[archlinux.org](https://archlinux.org), run `pacman -Syu` as root and restart the laptop. Without this
it gets no security updates.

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
Mount the drive under `/mnt`, and add it to `/etc/fstab` with the `nofail` option so it is there after a
restart. If it isn't connected, or the folder is on the main disk, the nightly
backup fails and saves nothing. To check the last one, run `systemctl status expense-tracker-backup`.
Settings in the app shows the last good backup, and Home warns about problems with backups or
disk space.

**After a restore**, each phone sends its copy again, so changes made since the backup come back too.
The data from before the restore is kept in a separate file, and the command prints where.

## Move to a new system

This keeps your data, the household code and the paired phones, for example when you replace Debian
with Arch Linux. Do the first two steps before you erase anything.

1. Open the app on every phone at home, so it syncs. Then close it, and don't open it again before
   step 5. A phone that finds the new system without your data has to pair again.
2. Mount a USB drive at `/mnt/usb` on the old system and run these as root:

   ```sh
   mountpoint /mnt/usb && expense-tracker backup /mnt/usb && cp -r /etc/caddy/home-ca /mnt/usb
   ls /mnt/usb
   umount /mnt/usb
   ```

   Go on only if the list shows today's `expenses-….db` file and the `home-ca` folder. That folder holds
   the private key of your home certificate. Keep the drive safe, and delete the folder from it after
   the move.
3. Install Arch Linux. Mount the drive at `/mnt/usb` again and put the certificate back:

   ```sh
   mkdir -p /etc/caddy
   cp -r /mnt/usb/home-ca /etc/caddy
   ```

4. Run `install.sh`. If you chose a name with `--name` before, use the same one.
5. Run `expense-tracker restore` with the `expenses-….db` file on the drive. Now you can open the app
   again. If a phone asks for the household code, `expense-tracker code` shows it.
6. If the nightly backups went to a USB drive, set that up again too.

Older installers need Debian or a system based on it, and newer ones need Arch Linux.

## If something doesn't work

| Problem | What to try |
| --- | --- |
| `expenses.local` doesn't open | Check that the phone is on your home Wi-Fi, then use the IP address the installer printed. |
| The phone says the connection isn't private | The certificate isn't trusted yet. On iPhone, also turn it on under Settings › General › About › Certificate Trust Settings. |
| Settings says "Not connected to your home Wi-Fi" while you're at home | Check that the laptop is on. Guest Wi-Fi often blocks access to other devices, so use the main network. |
| "The last backup failed" | Run `systemctl status expense-tracker-backup` as root to see why. If the USB drive is missing, connect and mount it. Then run `systemctl start expense-tracker-backup`. |
| "No recent backup" | The last good backup is more than 2 days old. Check that `systemctl status expense-tracker-backup.timer` says "active". |
| "The laptop is running out of space" | Less than 2 GB is free. Delete files you don't need. `paccache -r`, from the package `pacman-contrib`, removes old downloaded packages. |
| It stopped working after the laptop's IP address changed | Run `install.sh` again. |

## Develop

Needs Linux, Node.js 22 or newer and Python 3.11 or newer.

```sh
npm install
npm test               # app logic and sync
npm run test:server    # server
npm run typecheck
npm run lint
npm run package        # builds release/expense-server.tar.gz
```

GitHub runs these checks on every pull request. It also installs the package on Arch Linux, opens the
app with and without the server, syncs and makes a backup.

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
| `src/lib/languages` | Every text of the app, one file per language. To add one, see `index.ts`. |
| `public`, `scripts` | What makes it installable and work offline, and the check of an installed app |
| `server` | Server, its tests, the installer and the web server configuration |

Amounts are stored as whole hundredths (`1250` is 12.50), so totals never pick up rounding errors.
Read [AGENTS.md](AGENTS.md) before changing how syncing or stored data works.
