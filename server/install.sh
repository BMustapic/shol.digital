#!/bin/sh
# Installs or updates the expense tracker on Arch Linux. Safe to run again: data, the household code
# and the certificate are kept.
#
#   ./install.sh [--name expenses] [--ip 192.168.1.50]
#
# An update keeps the name from last time, unless --name gives another one.
set -eu

NAME=
IP=
while [ $# -gt 0 ]; do
	case "$1" in
	--name) NAME=${2:?--name needs a value}; shift 2 ;;
	--ip) IP=${2:?--ip needs a value}; shift 2 ;;
	*) echo "Usage: $0 [--name expenses] [--ip 192.168.1.50]" >&2; exit 2 ;;
	esac
done

fail() { echo "$*" >&2; exit 1; }
step() { printf '\n==> %s\n' "$*"; }

[ "$(id -u)" = 0 ] || fail "Run this as root."
command -v pacman >/dev/null || fail "This installer needs Arch Linux."
# The name in use is read from the web server's configuration, which this installer wrote.
if [ -z "$NAME" ] && [ -f /etc/caddy/Caddyfile ]; then
	NAME=$(sed -n '/Written by install.sh/,$ s/^\tdefault_sni \(.*\)\.local$/\1/p' /etc/caddy/Caddyfile)
fi
NAME=${NAME:-expenses}
echo "$NAME" | grep -Eqx '[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?' || fail "Use only a-z, 0-9 and - in --name."
cd "$(dirname "$0")"
[ -f web/index.html ] || fail "The web folder is missing. Use the packaged release, or run 'npm run package' first."

step "Installing packages"
PACKAGES="caddy avahi openssl python"
# Arch doesn't support updating only some packages, so a missing one means updating everything. With
# nothing missing, a new version of the app leaves the laptop's packages alone.
pacman -Q $PACKAGES >/dev/null 2>&1 || pacman -Syu --needed --noconfirm $PACKAGES

# After the packages, because a bare Arch has no Python yet.
if [ -z "$IP" ]; then
	IP=$(ip -4 route get 192.0.2.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')
fi
python3 - "$IP" <<'PY' || fail "'$IP' is not a home network address. Pass the laptop's own: --ip 192.168.1.50"
import ipaddress, sys
networks = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
ip = ipaddress.ip_address(sys.argv[1])
sys.exit(not any(ip in ipaddress.ip_network(n) for n in networks))
PY

step "Copying the app"
getent passwd expense-tracker >/dev/null || useradd --system --user-group --no-create-home \
	--home-dir /var/lib/expense-tracker --shell /usr/sbin/nologin expense-tracker
mkdir -p /opt/expense-tracker
rm -rf /opt/expense-tracker/web.new /opt/expense-tracker/setup
cp -r web /opt/expense-tracker/web.new
cp -r setup /opt/expense-tracker/setup
sed -i "s/__NAME__/$NAME/g; s/__IP__/$IP/g" /opt/expense-tracker/setup/index.html
install -m 644 server.py /opt/expense-tracker/server.py
rm -rf /opt/expense-tracker/web
mv /opt/expense-tracker/web.new /opt/expense-tracker/web

cat >/usr/local/bin/expense-tracker <<'SH'
#!/bin/sh
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
if [ -f /etc/default/expense-tracker ]; then set -a; . /etc/default/expense-tracker; set +a; fi
umask 077
exec /usr/bin/python3 /opt/expense-tracker/server.py "$@"
SH
chmod 755 /usr/local/bin/expense-tracker
[ -f /etc/default/expense-tracker ] || cat >/etc/default/expense-tracker <<'CONF'
# Where nightly backups go. Point this at a USB drive to survive a broken disk. The backup fails if
# that drive isn't connected or the folder is on the main disk.
#EXPENSES_BACKUP_DIR=/mnt/usb/expenses
CONF

CA=/etc/caddy/home-ca
if [ ! -f $CA/root.crt ]; then
	step "Creating the home certificate"
	mkdir -p $CA
	# The constraints limit what this certificate can vouch for: names ending in .local and home
	# network addresses. Even if its key were stolen it could not imitate a bank or any website.
	(
		umask 077
		openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -sha256 \
			-days 3650 -subj "/CN=$NAME.local" -keyout $CA/root.key -out $CA/root.new \
			-addext "basicConstraints=critical,CA:TRUE" \
			-addext "keyUsage=critical,keyCertSign,cRLSign" \
			-addext "nameConstraints=critical,permitted;DNS:local,permitted;IP:10.0.0.0/255.0.0.0,permitted;IP:172.16.0.0/255.240.0.0,permitted;IP:192.168.0.0/255.255.0.0" \
			2>/dev/null
	)
	mv $CA/root.new $CA/root.crt
fi
chown -R root:caddy $CA
chmod 750 $CA
chmod 640 $CA/root.key $CA/root.crt
openssl x509 -in $CA/root.crt -outform DER -out /opt/expense-tracker/setup/home-expenses.crt
# Readable by the web server, whatever the umask or the permissions of the copied files.
chmod -R u=rwX,go=rX /opt/expense-tracker

step "Configuring the web server"
if [ -f /etc/caddy/Caddyfile ] && ! grep -q 'Written by install.sh' /etc/caddy/Caddyfile; then
	cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-expenses
fi
sed "s/__NAME__/$NAME/g; s/__IP__/$IP/g" Caddyfile >/etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/tmp/caddy-check.$$ 2>&1 ||
	{ cat /tmp/caddy-check.$$; rm -f /tmp/caddy-check.$$; fail "Caddy did not accept its configuration."; }
rm -f /tmp/caddy-check.$$

step "Announcing $NAME.local on the home network"
AVAHI=/etc/avahi/avahi-daemon.conf
[ -f $AVAHI.before-expenses ] || cp $AVAHI $AVAHI.before-expenses
sed -i -E "s/^#?host-name=.*/host-name=$NAME/; s/^#?use-ipv6=.*/use-ipv6=no/" $AVAHI

# systemd can answer for .local names too, which gets in Avahi's way.
mkdir -p /etc/systemd/resolved.conf.d
cat >/etc/systemd/resolved.conf.d/expense-tracker.conf <<'CONF'
[Resolve]
MulticastDNS=no
CONF
systemctl try-restart systemd-resolved

step "Keeping the laptop awake with the lid closed"
mkdir -p /etc/systemd/logind.conf.d
cat >/etc/systemd/logind.conf.d/expense-tracker.conf <<'CONF'
[Login]
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
HandleLidSwitchDocked=ignore
CONF
systemctl reload systemd-logind 2>/dev/null || echo "Restart the laptop once for this to take effect."

step "Starting"
install -m 644 systemd/* /etc/systemd/system/
systemctl daemon-reload
systemctl enable -q expense-tracker.service expense-tracker-backup.timer caddy avahi-daemon
systemctl restart expense-tracker.service avahi-daemon caddy
systemctl start expense-tracker-backup.timer
# Another time service, such as chrony, would be stopped by this one.
[ "$(timedatectl show -p NTP --value)" = yes ] || systemctl enable -q --now systemd-timesyncd

python3 - "$NAME.local" "$IP" $CA/root.crt <<'PY' || fail "It is installed but not answering. See: journalctl -u caddy -u expense-tracker -n 50"
import http.client, socket, ssl, sys, time
name, ip, ca = sys.argv[1:]
context = ssl.create_default_context(cafile=ca)
for attempt in range(30):
    try:
        for host in (name, ip):
            connection = http.client.HTTPSConnection(host, timeout=5, context=context)
            connection.sock = context.wrap_socket(socket.create_connection((ip, 443), 5), server_hostname=host)
            connection.request("GET", "/api/health")
            if connection.getresponse().status != 200:
                raise OSError("not ready")
        sys.exit(0)
    except OSError as error:
        problem = error
        time.sleep(1)
print(problem, file=sys.stderr)
sys.exit(1)
PY

cat <<DONE

Done. On each phone, connected to your home Wi-Fi, open:

    http://$NAME.local      (or http://$IP)

Household code:  $(expense-tracker code)

The laptop doesn't update itself. About once a month, read the news on https://archlinux.org, run
'pacman -Syu' as root and restart the laptop.
DONE

# An update removes the files of the running kernel, and a USB drive may need them. A container has no
# kernel of its own.
if ! systemd-detect-virt -cq && [ ! -d "/usr/lib/modules/$(uname -r)" ]; then
	printf '\nRestart the laptop now, because its kernel was updated.\n'
fi
