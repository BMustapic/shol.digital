---
todos:
  - id: installer-packages
    status: completed
    content: Let install.sh install its packages with pacman instead of apt-get
  - id: installer-services
    status: completed
    content: Turn on time sync, turn off the second .local responder and remove the apt update settings
  - id: arch-check
    status: completed
    content: Run the "Package and install" check on Arch Linux instead of Ubuntu
  - id: python-314
    status: completed
    content: Test the server on Python 3.14 instead of 3.13
  - id: docs
    status: completed
    content: Describe the setup, the updates and the move to a new system in README.md, and update AGENTS.md
  - id: test-container
    status: completed
    content: Test a first install, an update and a restored backup on Arch Linux in Docker
  - id: test-laptop
    status: pending
    content: Test with real phones on the home laptop, then close the issue
name: Arch Linux on the home laptop
overview: Move the installer, the checks and the README from Debian to Arch Linux.
isProject: false
---

# Arch Linux on the home laptop

Issue: [#21](https://github.com/BMustapic/shol.digital/issues/21), and the Arch part of
[#19](https://github.com/BMustapic/shol.digital/issues/19).

## Approach

The home laptop runs Arch Linux, and Debian is no longer supported. `install.sh` changes from
`apt-get` to `pacman`, without a choice between the two. The app, the server, the certificate and the
web server configuration stay the same.

**Packages.** The installer needs `caddy`, `avahi`, `openssl` and `python`. If one is missing, it runs a
full update with `pacman -Syu --needed`, because Arch doesn't support updating only some packages. If
all four are there, it leaves the packages alone. So a new version of the app never updates the whole
laptop by surprise.

**Security updates.** Debian installed them by itself. On Arch a person has to do it: read the news on
archlinux.org, run `pacman -Syu` and restart. The installer says so at the end, and the README suggests
once a month. This is the main downside of Arch here: if nobody does it, the laptop falls behind.

**Services.** Arch doesn't turn on a service when it is installed. The installer already turns on its
own services, Caddy and Avahi. It now also turns on `systemd-timesyncd`, unless
another time service is running. The installer also turns
off the `.local` answers of `systemd-resolved`, because they conflict with Avahi.

**Checks.** GitHub has no Arch machines, so the check starts the official `archlinux` image in Docker
with systemd and installs the package there. That image has no Python, so this also covers the bug
fixed in #4.

## Files

| Path | Change |
| --- | --- |
| `server/install.sh` | Install the packages with `pacman`, handle the services, remove the `apt` parts, print the update advice |
| `.github/workflows/ci.yml` | Run "Package and install" on Arch Linux, and test the server on Python 3.11 and 3.14 |
| `README.md` | Setup on Arch, how to update the laptop and how to move to a new system |
| `src/components/welcome.tsx` | Say "as root" instead of `sudo`, which Arch doesn't include |
| `AGENTS.md` | Say "Arch packages" instead of "Debian packages", and that a person updates the laptop |

## Steps

1. `installer-packages`: Replace the `apt-get` check with one for `pacman`. On any other system, stop
   with "This installer needs Arch Linux". Keep the packages before the address check, which needs
   Python. After an update that replaced the running kernel, ask for a restart, because a USB drive may
   not work until then.
2. `installer-services`: Remove the automatic update settings for `apt`. Turn on time sync. Add
   a small file in `/etc/systemd/resolved.conf.d/` with `MulticastDNS=no`, and restart
   `systemd-resolved` if it is running. The file is always there, so turning it on later is safe too.
3. `arch-check`: Start Arch in Docker and send every command that runs on the laptop through
   `docker exec`. Chrome stays on the GitHub machine and reaches Arch through ports 80 and 443. The
   check keeps its name. Break the installer on purpose once, to see the check fail.
4. `python-314`: Replace 3.13, which was there for Debian, with 3.14. Keep 3.11, the oldest version that
   the README promises.
5. `docs`: Update the README and `AGENTS.md`. For a move from another system, such as the old Debian,
   describe this order:
   1. Sync every phone and close the app until the restore is done. Run `expense-tracker backup` to a USB
      drive and copy `/etc/caddy/home-ca` too.
   2. Install Arch and put `home-ca` back in `/etc/caddy`.
   3. Run `install.sh` with the same `--name` as before, then `expense-tracker restore`.

   The backup holds the household code and the paired phones. With the same name and certificate, the
   phones should carry on without a new setup.
6. `test-container`: Run the steps of the new check on a computer with Docker, in the official `archlinux`
   image. Test a first install, an update that changes no packages, `--name`, the nightly backup, a
   restart and the move from step 5 with a backup from the current version. Remove the image afterwards.
7. `test-laptop`: The owner installs Arch and the app on the laptop, then checks these with a real
   iPhone or Android phone: `http://<name>.local` opens, pairing works and an entry syncs.
   A container can't show whether phones find the name. Close #21 only after this.

Steps 1 to 5 go into one pull request that says "Part of #21". It needs an account that can push to
the repo.

## Risks

- A laptop that still runs Debian can't install new versions after this. The installer stops before it
  changes anything, and the version that is already there keeps working.
- The Arch check worked in Docker on Windows, but it hasn't run on GitHub's machines yet. There is no
  Ubuntu check to fall back on. If it doesn't work there, stop and decide on another way.
- Arch changes all the time, so its check can fail without a change in this repo. If the checks become
  required for a merge (#20), such a failure blocks every pull request until it is fixed. The upside
  is that it can show a problem before the laptop gets the same update.
- Caddy 2.11 may not accept the configuration written for 2.6. The installer checks this before it
  starts Caddy, and steps 3 and 6 show it early.
- One check gets a new name, "Server (Python 3.14)", so the list in #20 has to change.

## Out of scope

- Automatic updates of the laptop
- A reminder on the phone when the laptop needs updates (#12)
- The check that builds the package on Windows, which stays in #19
- Installing Arch itself. The README links to Arch's own guide.
- Debian and other systems

## Decided

- A person updates the laptop by hand about once a month, because Arch expects someone to follow its
  updates.
