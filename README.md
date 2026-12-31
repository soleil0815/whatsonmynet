# WhatsOnMyNet

*Deutsche Fassung: [README.de.md](README.de.md)*

**Find what is on your network - keep what matters.**

Network inventory, monitoring and sensors in one container: WhatsOnMyNet scans your network, recognises devices by itself, watches websites, services, servers and hypervisors and tells you before someone calls. Runs locally, loads nothing from the internet, only reads other systems.

> **Built for my own use - use at your own responsibility.** I built WhatsOnMyNet primarily for myself, because I wanted exactly this kind of tool for my own environment: as easy to start with as Uptime Kuma, but with inventory, messages, sensors and failover when you dig deeper. I run it in production myself, so I usually notice bugs quickly and fix them promptly. If you would like to use WhatsOnMyNet too: you are welcome to - at your own responsibility. There is no warranty and no liability (sections 15 and 16 of the [license](LICENSE)). Try it in a test environment first and keep backups. Bug reports and suggestions for improvement are welcome - preferably as an [issue](https://github.com/soleil0815/whatsonmynet/issues); please report security vulnerabilities privately, as described in [SECURITY.md](SECURITY.md). I cannot promise support or response times.

![Search messages and narrow them in time](.github/readme/logsearch-en.webp)

<p>
  <img src=".github/readme/dashboard-en.webp" alt="Overview: what needs doing" width="49%">
  <img src=".github/readme/monitoring-en.webp" alt="Monitoring by device" width="49%">
  <img src=".github/readme/virtualization-en.webp" alt="Proxmox and Hyper-V on the device" width="49%">
  <img src=".github/readme/topology-en.webp" alt="Network map" width="49%">
  <img src=".github/readme/eventrules-en.webp" alt="Windows events with rules" width="49%">
  <img src=".github/readme/sensors-en.webp" alt="Values with thresholds" width="49%">
</p>

📖 **Manual:** [as PDF](public/help/WhatsOnMyNet-Manual.pdf) · in the app under *Help* · [deutsches Handbuch](public/help/WhatsOnMyNet-Handbuch.pdf) · **What's new:** [CHANGELOG.en.md](CHANGELOG.en.md)

### At a glance

| | |
|---|---|
| 🧭 **Everything from the device** | Each device shows on its page what belongs to it: reachability, values, hypervisor with VMs, management chip, controller, messages. Monitoring in one list by device; a lean menu with eight entries |
| 🔍 **Scan and inventory** | Gentle scan with radar, manufacturer and device type by itself (Telematik too), inventory by ticking, MAC as identity, network map from the switches |
| 📈 **Monitoring** | New devices are watched right away (monitor and first sensors by themselves); web, TCP, ping, network drives, Docker, MariaDB/PostgreSQL/Redis, certificates - with escalation, dependencies, groups (one alarm per group), maintenance windows, a year of history and status pages without login (as in Uptime Kuma) |
| 🌡️ **Sensors like PRTG** | Toner, disks, ports, UPS, every temperature, CPU, RAM, VMs and backups - with limit, alarm and a chart that shows outages with start, end and length |
| 🖥️ **Virtualization and hardware** | Proxmox VE/Backup Server (clusters too), VMware, Hyper-V, XCP-ng, Nutanix, oVirt, KVM; UniFi, Omada, MikroTik; OPNsense and pfSense firewalls (lines, VPN, updates); iDRAC, iLO, XClarity via Redfish. If nodes or VMs run the script, updates, restart, services and disks are shown right along |
| 🧪 **More checks** | Mail servers (SMTP/IMAP/POP3 with TLS and certificate), DNS, LDAP/Active Directory, time servers (NTP), Microsoft SQL Server, phone systems (SIP), imaging (DICOM) |
| 🔔 **Messages** | Receive SNMP traps, syslog (UDP, TCP, TLS) and Windows events (NXLog, Fluent Bit), match them to the device, alarm at once; event rules send chosen messages by mail or to the ticket system |
| 📈 **Prometheus & Grafana** | /metrics with a key, ready-made Grafana dashboard |
| 🧩 **Own checks and plugins** | Own scripts in the Checkmk format (local checks) on Windows and Linux machines; plugins written right in WhatsOnMyNet, handed out for all or single machines - only exactly the approved file runs, its values become sensors |
| 💾 **Veeam** | Jobs with last result, repositories - Veeam Backup & Replication 12+ (REST, read only) |
| ☁️ **Cloud** | AWS, Azure, Google Cloud, Microsoft 365 (service health, incidents, licences): VMs with the checks of the provider, databases, load balancers, alarms, costs - read only |
| 💻 **Machines without agent** | Windows and Linux report through a small script: CPU, RAM, drives, services, updates, antivirus, temperatures |
| 🔔 **Notifications** | E-mail, Telegram, Teams, Slack, Discord, Matrix, Signal, ntfy, Gotify, Pushover, Home Assistant, webhook and 100 more through Apprise |
| 🛟 **Failover** | A second WhatsOnMyNet as standby takes over when the master fails and hands back afterwards, measurements included; it knows everything the master knows, the messages too - paired with a code |
| 🔒 **Security** | HTTPS from the first start, Active Directory, two-factor sign-in, rights per location, passwords encrypted, read-only access to other systems; a sheet for the GDPR record of processing activities, ready to print |

| | | |
|---|---|---|
| ![Scan with radar](public/help/img/scan-en.png) | ![Network map](public/help/img/topology-en.png) | ![Monitoring](public/help/img/monitoring-en.png) |
| Gentle scan with radar | Network map from the switches | Monitoring by device, with history |
| ![Monitor with outages](public/help/img/monitor-en.png) | ![Sensor with limit](public/help/img/sensor-en.png) | ![Values](public/help/img/sensors-en.png) |
| Outages with start, end and length | Sensor with limit and alarm periods | Values: temperature, RAM, storage, VMs |
| ![Printer](public/help/img/printer-en.png) | ![Switch](public/help/img/switch-en.png) | ![Proxmox on the device](public/help/img/proxmox-en.png) |
| Toner, drum, counter | Ports and attached devices | Proxmox, Hyper-V and more - right on the device |
| ![Failover](public/help/img/failover-en.png) | ![Report](public/help/img/report-en.png) | ![Notifications](public/help/img/settings-en.png) |
| Failover with standby | Scheduled reports by e-mail | Settings with a short explanation |
| ![Messages](public/help/img/events-en.png) | ![Event rules](public/help/img/eventrules-en.png) | ![Cloud](public/help/img/cloud-en.png) |
| Syslog, traps and Windows events | Event rules: mail or ticket | AWS, Azure, Google Cloud |
| ![Status page](public/help/img/statuspage-en.png) | ![Overview](public/help/img/dashboard-en.png) | ![NAS](public/help/img/nas-en.png) |
| Status page without login | Overview at a glance | NAS with disks and volumes |

> Built for own use. Whoever uses WhatsOnMyNet does so at their own risk.

## What WhatsOnMyNet does

- **Gentle network scan** - devices in local networks are found via ARP (every device answers, even with a closed firewall), in routed networks via ping and a few TCP connection attempts. Only 26 typical ports are checked, limited to 40 attempts per second. To a firewall this looks like normal traffic.
- **Automatic recognition** - manufacturer from the MAC address (IEEE registry), device type from open ports, web interface title, certificate, SNMP (read-only; v1/v2c or v3 with authentication and encryption), NetBIOS name and reverse DNS. Unsure guesses are marked; you can change the type before adopting.
- **Telematik** - card terminals (SICCT port 4742, ORGA, Cherry …) and TI connectors (KoCoBox, secunet, RISE …) get their own icon and category. Their deep check always keeps the gentle profile - also for a device not yet recognised: the deep check first asks port 4742 (SICCT) alone; if it answers, the gentle profile stays.
- **Adopt only what you want** - scan results in four tabs: *New*, *Changed*, *Known*, *Ignored*. Tick new devices to adopt them or ignore them for good. Adopt and ignore work from the newest scan of a subnet; older scans stay readable, and "Stop ignoring" works there too.
- **MAC address as identity** - when a known device gets a new IP, the next scan takes it over automatically, with an entry in the history. A host name typed by hand stays; the scan only fills the name while it is empty or came from the scan.
- **Inventory** - search across everything, filter by type and location, view as list, by subnet or by type, "seen in the last scan" status, export as CSV (Excel) and JSON.
- **Search everything and first steps** - Ctrl K (⌘K) finds devices (also by IP or MAC), monitors, sensors, settings and chapters of the manual from every page. On a new installation the "First steps" list on the overview leads from the location through the first scan to the first monitor.
- **Quick access** - one click opens the device's web interface (Proxmox on 8006, Synology on 5001, printers …). The scan suggests the address.
- **Purchase, warranty, maintenance** - optional fields, with a notice on the overview when a warranty ends soon.
- **Deep check** - for single unclear devices, started by hand: about 110 ports and all web interfaces.
- **Locations** - group subnets. Before a scan you just tick them; devices found get their location automatically.
- **Users and roles** - administrator, editor, read only; sign-in with Active Directory too, rights can be limited to locations (from 0.3).
- **HTTPS from the first start** - generated certificate, own certificate (PEM or PFX) uploadable in the interface, HTTP redirects to HTTPS (except for a trusted reverse proxy, see below). A certificate with a new key is prepared first: machine scripts, scan agents and the standby learn its key in advance, then you switch - nothing has to be rolled out again, and no certificate authority has to be installed on the machines.
- **German and English**, light and dark, usable on a phone.

![Inventory](public/help/img/inventory-en.png)

## Monitoring (from version 0.2)

WhatsOnMyNet monitors devices, services and websites and replaces Uptime Kuma for the online status:

- **Checks**: web (HTTP/HTTPS with valid status codes and an optional keyword), TCP port or ping, every 20 seconds up to 24 hours.
- **No false alarms**: an alarm comes only after several failed checks in a row (default 3), the all-clear with the length of the outage. Optionally the alarm repeats while the outage lasts.
- **Certificates**: for HTTPS the expiry date is read; warnings e.g. 30, 14 and 7 days before, each step once. Checking chain and name can be switched on for internet sites; LAN devices with self-signed certificates work without it.
- **Notifications** under *Settings → Notifications*: Discord, Slack, Microsoft Teams, Google Chat, Mattermost, Rocket.Chat, Synology Chat, Matrix, Signal, WhatsApp (CallMeBot), ntfy, Gotify, Pushover, Pushbullet, Home Assistant and Apprise (more than 100 further services), each with a short guide in the form; also email (through the SMTP server), Telegram bot (token from @BotFather, chat ID) and webhook with an own JSON template (`{{text}}`, `{{name}}`, `{{status}}`, `{{message}}`, `{{target}}`, `{{time}}`) and an optional header for a key. Token and header are stored encrypted. Every channel has a test message.
- **Maintenance windows** once or weekly (also across midnight), for all or selected monitors - no alarms meanwhile. The status "maintenance" is shown from the start of the window, not only after the next check.
- **Several at once**: in the *Monitoring* list, tick rows (also all shown) and edit them together - check interval, failed checks, time limit, repeat, escalation, channels, for sensors also the limit - or pause, resume and delete them together.
- **Availability** over 24 hours, 7 and 30 days, response time chart, events showing who was notified.
- **Devices**: on a device page, “Monitor” adds a fitting monitor (web interface, else ping or an open port). When the scan changes a device's IP address, its monitors follow. A monitor with a stored password (database, network share) does not follow: it is paused, its notification channels get a message, and with the password entered again it continues at the new address - the password is never sent to another address unasked. When the device returns to the old address, it runs again by itself.

Check results are kept in detail for 7 days and hourly for a year.

### Docker containers and databases (from version 0.3)

- **Docker**: add your Docker hosts under *Settings → Docker*. A monitor of type *Docker container* reports when a container is not running, keeps restarting or its health check says "unhealthy". "Watch all running" creates a monitor for every container with one click.
  Recommended is a **socket proxy** on the Docker host that only allows read-only container queries (e.g. `tecnativa/docker-socket-proxy` with `CONTAINERS=1`, `POST=0`; address `http://<host>:2375`). The template is shown in the settings. Mounting the Docker socket directly into the container is not intended: WhatsOnMyNet runs there as a normal user without the group `docker` (and the socket would grant more rights than needed) - use the socket proxy.
- **Databases**: MariaDB/MySQL, PostgreSQL and Redis/Valkey. The check logs in and runs one harmless query (version or `PING`), optionally over TLS (with the certificate check switched on, its name has to match the address entered). Best create a user of its own with login rights only. The password is stored encrypted and never sent back to the browser.

### Sensors (from version 0.4)

Like in PRTG, every value a device delivers can be watched as a monitor of its own - with history, alarm and maintenance windows:

- **Sensor (device value)**: "Add sensor" on the device page, then choose value and condition - e.g. "toner cyan less than or equal 10 %", "volume 1 at least 85 %", "temperature drive 2 above 50 °C", "port 10 (uplink) connected", "disk/storage pool fine", "faults at the printer". It reads the latest state of the printer/switch/NAS query, without extra requests to the device. Values another sensor already watches are not offered again.
- **SNMP value (OID)**: any value readable via SNMP with its own condition (less, greater, equal, contains text …) - e.g. runtime left of a UPS, temperature of an air conditioner, sessions of a firewall.
- The history shows the measured value over 24 hours up to one year (from 30 days as an hourly summary).

### Network drives (from version 0.4)

The kind **Network drive (SMB)** signs in to a Windows or NAS share (e.g. `\\fs01\Department`), reads it or a given folder and asks for the free space - over SMB 2/3 and read-only. It reports when the sign-in fails (password expired, account locked), the share or folder is missing, access is denied or less than … % or … GB are free. Best use an account of its own with read rights only; the password is stored encrypted and handed to `smbclient` only through the environment, never on the command line. Reports have the section *Network drives* with the free space.

## Installation

Requirement: a **Linux host with Docker** (server, VM, Proxmox LXC with Docker, Synology Container Manager). WhatsOnMyNet runs in the **host network** - only this way it sees the MAC addresses of your devices. Docker Desktop on Windows or macOS does not see the real network and is therefore not suitable.

```sh
mkdir whatsonmynet && cd whatsonmynet
curl -fsSLO https://raw.githubusercontent.com/soleil0815/whatsonmynet/main/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/soleil0815/whatsonmynet/main/env.example
docker compose up -d
docker compose logs whatsonmynet      # shows the setup code
```

Then open `https://<server-address>:8743`. The first time the browser warns about the generated certificate - that is expected. In the wizard you enter the setup code from the log and create the main administrator.

Then:

1. Create **locations** and enter their subnets (the server's networks are suggested).
2. **Scan network** → tick locations → *Start scan*.
3. In the *New* tab choose what goes into the inventory, adjust type and name if needed → *Adopt into inventory*.

### System requirements

For inventory, scans and monitoring **2 cores, 2 GB RAM and an SSD** are enough. Beyond that what counts is the stored **messages** (syslog, Windows events) - measured with up to 50 million:

| Stored messages (per day × days) | Example | Processor | RAM | Space for the messages |
|---|---|---|---|---|
| up to 5 million | 150,000 a day × 30 days | 2 cores | 4 GB | up to 10 GB |
| up to 20 million | 650,000 a day × 30 days | 2–4 cores | 8 GB | up to 40 GB |
| up to 50 million | 1.6 million a day × 30 days | 4 cores | 16 GB | up to 100 GB, SSD (NVMe) |

The space is reckoned with 2 KB per message. Search and cleanup hold up the server for half a second at most even with 50 million; a timeline over many millions of hits then takes a minute, though. Measurements and how to reckon in the manual (*What hardware does the server need?*).

### Changing ports

The ports are in `.env`, not in `docker-compose.yml`:

```sh
WOMN_HTTPS_PORT=8743   # web interface
WOMN_HTTP_PORT=8780    # only redirects to HTTPS (0 = off)
```

Then `docker compose up -d`.

## Nightly light scan and new devices (from version 0.3)

**WhatsOnMyNet scans nothing on its own.** On a new installation (from 0.42) the nightly scan is **off**; an administrator switches it on under *Settings → Scan* or right on the page *Scan network* - it is written to the log. Installations from before keep their setting.

Once a night (default 02:30 local time, `TZ` in `.env`) WhatsOnMyNet only looks for devices in all subnets of your locations: ARP, NetBIOS and - if allowed - ping; in routed subnets also a few TCP connection attempts (ports 443, 80, 22, 445, 3389) and the ARP table of the routers via SNMP. No port check of the devices, no web requests, so the scan stays inconspicuous.

- Known devices get their new IP address automatically (the MAC address is the identity), their monitors follow - except monitors with a stored password: they are paused and need the password again (see Monitoring).
- Unknown devices wait in the scan result to be adopted or ignored; the overview shows how many are waiting.
- **Report new devices**: a device that shows up for the very first time is reported once through the notification channels. The first scan after the update only learns what is already there - no flood of notices.
- Time, channels and "Run now" under *Settings → Scan*. After a restart the scan is caught up to 4 hours later.

## Printers via SNMP (from version 0.3)

Devices of type *Printer* are queried regularly (default hourly) via SNMP - read-only, using the Printer MIB that almost every network printer supports:

- Toner or ink per colour, drum, waste toner box, fuser - as bars in the colour of the toner
- Page counter in total and for the last 30 days, state (ready, printing …), errors such as paper jam, no paper, door open, and the text on the display
- **Notice** when a supply drops to the threshold (default 15 %) and again when it is empty - once per cartridge, armed again after replacing it
- The overview lists all printers that are running low

Settings under *Settings → Printers*. The community is the same as for the scan (*Settings → Scan*). SNMP (v1/v2c or v3) has to be switched on at the printer.

## Switches and NAS via SNMP (from version 0.3)

Devices of type *Switch* and *NAS* are queried regularly (default every 15 minutes) via SNMP - read-only:

- **Switch**: all ports as tiles like on the front (connected/disconnected, speed, label), which devices are plugged into which port (MAC table, VLAN-aware), LLDP neighbours, model, firmware and serial number.
- **Where is the device plugged in?** The page of every device shows under *Detection* the switch and port it is connected to. If many devices share a port, WhatsOnMyNet points out that another switch or access point is probably in between.
- **NAS**: volumes with usage (any NAS or Linux server with SNMP); on Synology also disks with state and temperature, storage pools/RAID, system state, fans, power supply, DSM version and available updates; on QNAP disks and temperature.
- **Taken into the inventory**: serial number and model that printers, switches and NAS report via SNMP, for switches and NAS also the firmware (or DSM version), go right into the details of the device and stay current; your own different entries stay. If a device at the same IP reports another serial number (exchange), serial number, model and firmware come from the new device and the next scan takes the new MAC address; the history notes the exchange.
- **Notice** for a failing disk, a degraded RAID, fan or power supply failure and a volume running full (default 90 %) - once when it happens and once when everything is fine again. The overview lists open NAS problems.
- **Network ports of other devices** (from version 0.58, switched on per device, off by default): NAS, router, firewall by SNMP (IF-MIB, any vendor) and the network cards of machines with the machine script - with sensors for *port connected*, *speed dropped*, *new errors* and *load*. Switches get the *speed* and *new errors* sensors too.

Settings under *Settings → Switches & NAS*. Simple switches without SNMP (e.g. TP-Link "Easy Smart") give no data; on LANCOM, HP/Aruba, Cisco, Netgear Smart and others SNMP (v1/v2c or v3) has to be enabled read-only.

## Network map (from version 0.3)

The *Network map* shows from the MAC tables and LLDP data of the switches which device hangs at which port and how the switches are connected - as a tree starting at the switch with the router. Devices without a place (no MAC address, WiFi, switch without SNMP) are listed below.

**Remote subnets**: behind a router the scan sees no MAC addresses. If SNMP is on at your routers/firewalls (in the inventory with type *Router* or *Firewall*), the scan reads their ARP table - so the MAC address stays the identity of a device in remote subnets too (can be switched off under *Settings → Scan*).

### Ping

WhatsOnMyNet runs without root. Ping then only works if the host allows ICMP for normal users (`net.ipv4.ping_group_range`, default on Debian, Ubuntu and Proxmox). Without ping the scan still finds local devices via ARP and remote ones via TCP; the program shows a notice.

**Docker in a Proxmox LXC: allow ping.** In an LXC, ICMP for normal users is usually off (`cat /proc/sys/net/ipv4/ping_group_range` shows `1 0`). As WhatsOnMyNet runs in the host network, the setting of the LXC applies - set it **inside the LXC** (not on the Proxmox host and not in `docker-compose.yml`; Docker does not allow `sysctls` in the host network):

```sh
# inside the LXC as root - permanent, also after a restart
echo 'net.ipv4.ping_group_range = 0 65535' > /etc/sysctl.d/99-ping.conf
sysctl -p /etc/sysctl.d/99-ping.conf
# check: now "0 65535"
cat /proc/sys/net/ipv4/ping_group_range
# restart WhatsOnMyNet so it detects ping again
docker compose restart
```

Then the "ping not possible" notice of the scan is gone and ping monitors work. This works in an unprivileged LXC too, without giving the container more rights. Higher than `65535` does not work there (the kernel answers "Invalid argument") - an LXC only has the groups 0–65535.

### SNMP

By default the scan asks devices with the community `public` (SNMP v2c, else v1) for name, description and vendor ID - read-only. Own communities go under *Settings → Scan*; they are stored encrypted. Devices that only speak SNMPv3 are asked with up to five users from *Settings → Scan → SNMPv3 accesses* (authentication and encryption, passwords stored encrypted). A device with access data of its own gets them on its own page (*Edit → Access data*). Devices without SNMP (e.g. simple TP-Link switches) are still recognised, just with fewer details.

## Sign-in with Active Directory (from version 0.3)

Under *Settings → Active Directory* users sign in with their Windows account:

- Built like Helfi.Space: **domain controller**, **encryption** (LDAPS 636 or StartTLS 389) and **port** as fields of their own; trust *fetched certificate*, *system CAs* or *do not check* (testing only); the server name check can be switched off (DC by IP).
- **Fetch certificate from DC** (from 0.4): WhatsOnMyNet gets the certificate chain straight from the domain controller and adds missing CAs via the AIA address in the certificate. You compare the fingerprint (SHA-256 and SHA-1, as in certlm.msc) and confirm. If the root CA is still missing, it is read from AD over the now trusted connection (*Public Key Services*). Every added CA must really have signed the certificate below it. With the root CA a renewed DC certificate is accepted without a new confirmation. Pasting a PEM still works.
- A **service account without special rights** finds the account, the domain controller itself checks the password - WhatsOnMyNet never stores it.
- **Roles by group**: one group each for administrator, editor and read-only, simply by **group name** (e.g. `WOMN-Admins`) or as DN; the whole domain is searched, nested groups included. The **base DN** may stay empty, it is read from AD. Members of none cannot sign in. Name, e-mail and role are taken from AD at every sign-in.
- Local accounts keep working; for the same name the **local account always wins** - so the local admin stays the emergency access.
- **Test connection** checks with the values in the form (also unsaved) step by step: connection, service account, base DN, every group, user, role and password, each with ✓/✗ and the reason. The step-by-step guide is in the manual.

## Rights per location (from version 0.3)

Editors and viewers can be limited to one or more locations under *Settings → Users* - e.g. for the IT of a branch office. A limited account only sees and changes devices, scan results and monitors of these locations, scans only their subnets and counts only them on the overview. Devices without a location, free subnets, the nightly scan, maintenance windows and Docker hosts stay with unlimited accounts. Administrators are never limited; this also applies to accounts from Active Directory.

**Allowed scan targets:** editors only scan private networks (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 and 100.64.0.0/10) and the subnets an administrator entered at the locations. Public addresses - as a subnet in a scan or as the deep check of a device - only an administrator may scan. Monitor targets a non-admin enters never point at the WhatsOnMyNet host itself (127.x, ::1), 169.254.x/fe80:: or 0.x; anything else is allowed, internet addresses such as `https://www.example.com` too. Users limited to locations reach private addresses only inside the subnets of their locations (if those have no subnets, the private networks count). SNMP monitors send the stored communities and v3 users - for non-admins they only go to private networks and location subnets (limited to locations: only their own). Host names are resolved when saved: if there are IPv4 answers, those decide (each must fit) and IPv6 answers only must not point at the host itself; with IPv6 answers only, each must fit (fc00::/7 counts as private). Every check resolves the name again and checks it by the same rule; the check then contacts exactly the checked address. If the owner of a name changes its DNS answer later (DNS rebinding), the monitor reports "target address not allowed" instead of reaching the host itself or other networks. This applies to monitors whose address a non-admin saved from version 0.57 on. Printers, switches & NAS and an administrator's SNMP monitors ask with all stored access data. A device IP address entered by a non-admin follows the SNMP rule, because printers, switches and NAS are asked with the stored access data.

## Scan agent for branch offices (from version 0.3)

ARP - and so the MAC address - is only visible inside the own network. For a branch office a second container runs there as **scan agent**:

1. Central server: add the location of the branch office with its subnets, then *Settings → Scan agents → Add agent*. Key and - with the self-signed certificate - the certificate of the central server are shown as a ready `.env`. Choose there as well which SNMP access data the agent gets: none (only "public", the default), its own for its location only, or all of the central server (from 0.57; older agents are on "all").
2. Branch office: put `docker-compose.agent.yml` from the release and the `.env` there, `docker compose -f docker-compose.agent.yml up -d`.

The agent has no web interface and opens no port. It asks the central server for jobs every minute (`WOMN_AGENT_INTERVAL` in seconds, 15 to 3600, default 60; HTTPS; with the self-signed certificate it trusts exactly this one certificate - checked before the key is sent. When the certificate is renewed, the agent needs the new value), scans there just as gently and follows the time of the nightly light scan. It may only report addresses from the subnets of its location. "Start scan" for that location is handed to the agent automatically; the results show up under *Earlier scans* as usual.

## Failover: master and standby (from version 0.20)

A second WhatsOnMyNet stands by as **standby** and takes over when the **master** fails:

1. Master: *Settings → Failover → Make this the master* - a pairing code appears (shown once).
2. Standby: there *This server as standby*, enter the address of the master and the code, choose the time until it takes over (10 minutes by default, 3 to 240) - **Pair**.

The standby asks for a sign of life and the new messages of the devices every minute, for the rest of the data with the receiving settings every 5 minutes (over HTTPS; the key of the master's certificate is in the code and is checked before anything is sent). It does not check, scan or alarm and only shows. When the master does not answer for longer than set, the standby monitors and alarms and reports this to the default channels. When the master is back, the standby hands it its measurements and alarms of the time between (settings never go back), is quiet again and takes its data. If the old master does not come back: *Make this the master* on the standby. Machine scripts, Hyper-V/libvirt scripts and scan agents know the standby (the master tells them its address and key) and send to it while it has taken over or after it was made master - without being rolled out again. Both servers need the same version - if they run different ones for half an hour, the standby reminds you via the default channels which one to update; the standby also takes the key (`secret.key`) of the master. Details in the manual.

## Proxmox VE and Backup Server (from version 0.4)

Under *Inventory → Virtualisation and backup* (or on the page of the host, tab *Connections*) WhatsOnMyNet reads Proxmox VE and Proxmox Backup Server through their built-in API - nothing is installed there. A user of its own with an API token that may only read is enough (VE: role *PVEAuditor* on `/`, Backup Server: role *Audit*). The dialog *Add host → Proxmox VE* guides through two steps: the commands to copy (or the clicks in the Proxmox interface), then address, **Fetch certificate** with fingerprint comparison and the secret. If the token lacks rights, the detail view names them with a command to fix it; the secret is stored encrypted.

More hypervisors on the same page: **VMware ESXi/vCenter** (vSphere API), **XCP-ng/XenServer** (XAPI), **Nutanix AHV** (Prism API v2) and **oVirt/RHV/OLVM** (REST API) are asked with an account that may only read. **Hyper-V** and **KVM/libvirt** report on their own: a small script (PowerShell or POSIX sh with `virsh -r`) sends hosts, storage and VMs every 5 minutes - with a key of its own, without an open port on the host. All appear the same way and offer the same sensors.

**Network controllers:** UniFi Network (UniFi OS and Network app), TP-Link Omada and MikroTik RouterOS 7 are asked with a read-only account (*Inventory → Network and firewall*): access points, switches and gateways with model, firmware (and pending update), clients and state. Model, serial number, firmware and type go into the inventory by MAC; sensors for online state, clients, CPU/RAM and firmware updates. The scan recognises UniFi, Omada, MikroTik and Aruba Instant On by their model names.

**Firewalls:** OPNsense (its own REST API) and pfSense (package pfSense-pkg-RESTAPI v2) are read with GET only: internet lines with state, latency and loss, VPN tunnels (IPsec, WireGuard, OpenVPN) and, on OPNsense, pending firmware updates - each as a sensor with alarm.

**FRITZ!Box:** switched on per device, the internet line is read every minute over UPnP - connection, speed, traffic, public address - without a password and read-only. With a FRITZ!Box user (optional) also DSL noise margin and attenuation, FRITZ!OS updates, the devices signed in and the port forwards with a message about new ones (IPv4).

**Windows and Linux machines without agent:** a small script (PowerShell or POSIX sh) reports CPU, RAM, drives, uptime and services every 5 minutes - no agent package, nothing downloaded, no open port, no account. On its first call it only sets up itself and a scheduled task (cron), an uninstall script removes it again. If it does not report for a day, the device page asks whether it was removed, and the machine is no longer offered for new sensors. One shared script per operating system - the same file for all machines (*Settings → Machine scripts* or *device page → More → Monitor with script*); reports are matched to the inventory by MAC, machine name or IP - a device with a known MAC only when the report names that MAC (every machine holds the key), and it never changes serial number, model or MAC by itself. New hardware under the old name is assigned with one click (*Hardware swapped*), a laptop at changing docking stations gets a script of its own as the exception. **From 0.59 on the scripts update themselves** (on by default, can be switched off): the new version comes from the same address with key and certificate check, only over HTTPS and with a matching fingerprint (SHA-256); roll out scripts from before 0.59 once more, the overview reports them.

- **VE**: nodes (online, CPU, RAM), storage with usage, VMs and containers (running/stopped), the latest backups (vzdump) with errors
- **Backup Server**: datastores with usage, backup groups with the age of their last backup, failed tasks (verify, GC …)
- **Sensors** such as "node online", "storage local-zfs above 85 %", "VM 101 running", "last backup of VM 101 older than 26 hours", "datastore above 85 %" or "failed tasks"

## Planned reports (from version 0.4)

Under *Reports* WhatsOnMyNet sends reports by e-mail at set times - e.g. the toner levels of all printers to the office every Monday at 8:00, or the state of the NAS once a month.

- **Content**: printers (toner per colour, drum, waste toner, page counter, faults), NAS (usage, disks, temperature), switches and network drives (free space); can be limited to locations or **single devices** (e.g. a report just for the printer in the front office), optionally only devices that need action. Printers show the pages printed in total and in the report period. What should be ordered soon is marked red.
- **Neutral**: the mail has no link and no program name - only your sender name, subject (`{week}`, `{date}`), introduction, the devices and your closing, e.g. "Your IT team".
- Schedule daily, weekly or monthly; preview, "Test to me" and "Send now" right in the settings.

## Messages, Windows events and event rules (from version 0.27)

- **Receiving** SNMP traps (v1, v2c) and syslog over UDP, TCP (RFC 6587) and TLS (RFC 5425, with the certificate of this server); each message is matched to the device in the inventory by its address. Switch on under *Monitoring → Messages → Receiving settings*.
- **Windows events** through [NXLog](https://nxlog.co): event id, log, source and account are recognised and shown below the message. An ordinary NXLog configuration is enough, only the output points to WhatsOnMyNet (TCP 1514).
- **Watch** turns a message into a monitor that alarms at once. **Event rules** send chosen messages - apart from the monitors and never to the default recipients - by mail, webhook or to the ticket system: ready-made rules for virus found (Defender), software restriction, AppLocker, locked account and more, one by one with a limit per hour or collected; nothing is lost when a recipient is briefly unreachable.
- **Event console:** rules count ("from 5 failed logons in 10 minutes per computer"), use regular expressions (checked for speed before saving) and keep **open events** - the first match notifies, further ones only count up until someone acknowledges or the counter-message ("Port 7 link up") closes it. The page shows the messages **by sender**; per sender you set what is kept (everything, warning and worse … or muted).
- **Time range and timeline** (as in Splunk or Wazuh): last 15 minutes to 30 days or a custom range; above the list a timeline counts the hits per step of time (errors, warnings, the rest). Search for an event, then click a bar or drag across several - list and timeline narrow to it. A click on the time of a message shows the 5 minutes before and after.
- **Fast search in many GB too:** a search index finds whole words and beginnings of words, several terms at once (`PC-0001 4104 svc-pocketknife`), fixed sequences in quotes and `-word` to leave out in a fraction of a second, over 30 or 90 days as well; parts in the middle of a word on request. **Saved searches** (for yourself or for everyone) - one click instead of typing again.
- The messages are in a **file of their own** (`data/events.sqlite`): 30 days in at most 2 GB, with a short disk at least 10 % stay free. The page shows how long the space lasts and who sends the most.
- **What takes the space?** shows which Windows events and senders fill the storage - with hints on what to keep, leaving out with a click (also for one source only, e.g. `1@Ntfs`) and an anonymised question to paste into the AI chat of your choice.
- **Storage pools watched:** ZFS and Ceph (Proxmox), ZFS and mdadm (Linux script), Storage Spaces (Windows script), **TrueNAS** and **Ceph** through their APIs - alarm when a pool degrades, a disk fails or the scrub is overdue.
- **Windows script with a version number** (registry `HKLM\SOFTWARE\WhatsOnMyNet`, value `HostScript` or `HyperVScript`) to filter on in software distribution; the device page marks outdated scripts. A refused report lands in a status file instead of a warning 4100 in the event log.
- **Timeline and overview at once**, with millions of messages too: counts per minute and hour replace reading every message - the figures stay exact, old messages go in pieces without holding up the receiving.
- **Planning space:** reckon about 2 KB per message, search index included - *space ≈ messages per day × days × 2 KB*. Roughly for 30 days:

  | Setup | Messages per day | Space for 30 days | Setting |
  |---|---:|---:|---|
  | Small: 5 - 20 PCs, 1 server, NAS, switches | 5,000 - 10,000 | 0.3 - 0.6 GB | default (2 GB) |
  | Small with domain controller | 20,000 - 40,000 | 1.2 - 2.4 GB | 4 GB or the DC *warning and worse* |
  | Medium: 20 - 100 PCs, 3 - 5 servers, 2 DCs | 50,000 - 150,000 | 3 - 9 GB | 10 GB |
  | Large: 100 - 500 PCs, 10 - 20 servers, 2 - 4 DCs | 150,000 - 500,000 | 9 - 30 GB | 40 GB, filter noise |

  For 90 days, three times as much. Values per sender and how to go about it are in the manual (*How much space do the messages need?*).
- **For large networks:** messages are written in batches (measured on a small server with an SSD: more than 10,000 a second). Over TCP/TLS nothing is lost in a flood - the sender waits a moment. *By sender* comes a page at a time, with quick filters (errors, warnings, silent for 24 hours, a filter of its own), device type and order; *What takes the space?* counts "from how many computers" exactly and shows what all other senders take together. What your server can do: `docker compose exec whatsonmynet womn-admin loadtest`.

![Event rules](public/help/img/eventrules-en.png)

## Cloud, Microsoft 365 and Veeam (from version 0.27)

- **AWS, Azure, Google Cloud** through an account that may only read: VMs with the checks of the provider, databases, load balancers, alarms and costs; sensors for all of it.
- **Microsoft 365** through Microsoft Graph: health of the services, open incidents, subscriptions and free licences.
- **Veeam Backup & Replication** (12 and later, REST): jobs with last result and next run, repositories with space.

## Prometheus, Grafana and own checks (from version 0.27)

- **/metrics** for Prometheus with the state of all monitors and sensors - only with a key, read only; a ready-made **Grafana dashboard** to import under *Settings → Prometheus & Grafana*.
- **Own checks** (local checks in the Checkmk format): scripts in the `checks` folder on Windows and Linux computers report OK, warning, critical or unknown - only files nobody else may change run, each with a time limit.
- **Plugins for the host script**: write them under *Settings → Plugins* (PowerShell or sh), approve them for all machines, tags, locations or single devices, download them and put them into the plugins folder. Lines like `Backup age: 26 h` become values with an alarm limit of their own. A machine runs exactly the file WhatsOnMyNet approves for it over the secured connection (version and SHA-256) - changed, outdated or foreign plugins do not run; the list shows where a plugin runs, is missing or outdated. Slow plugins can run less often (up to once a day), one run of all plugins has at most 3 minutes.
- **More kinds of checks**: mail servers (SMTP, IMAP, POP3 with STARTTLS/TLS and certificate expiry), DNS at a given server, LDAP/Active Directory, time servers (NTP), Microsoft SQL Server, phone systems (SIP OPTIONS), PACS and imaging (DICOM C-ECHO); load of every switch port.

Details on all of it are in the manual.

## HTTPS and certificate

- On first start WhatsOnMyNet creates a self-signed certificate for the host name, `localhost`, all IPv4 addresses of the host and the address in `WOMN_BASE_URL`. It is renewed automatically 30 days before it expires.
- Under *Settings → HTTPS certificate* you upload your own certificate: PEM (certificate with chain + key) or PFX/P12 with password. It is checked first (key matches, not expired) and becomes active without a restart.
- HTTP on `WOMN_HTTP_PORT` redirects to HTTPS - except for a trusted reverse proxy (see below).
- When WhatsOnMyNet replaces an uploaded certificate (a new upload, back to self-signed, key missing or not matching), the old files stay as `*.<time>.bak` in `<data>/tls`. If `cert.pem` or `key.pem` exists but cannot be read (permissions), WhatsOnMyNet does not start and replaces nothing.
- WhatsOnMyNet only sends HSTS with an own certificate and only for host names that certificate contains. With a self-signed certificate HSTS would stop the browser from letting you past the warning - you would be locked out.
- Behind the trusted reverse proxy WhatsOnMyNet sends HSTS only when the proxy does not redirect to HTTPS itself and WhatsOnMyNet had to do it. `WOMN_HSTS=off` switches HSTS off entirely, `WOMN_HSTS=preload` always sends it (with an own certificate or behind the proxy, never with the self-signed one); the default is `on`.

### Behind a reverse proxy

In `.env`:

```sh
WOMN_BASE_URL=https://womn.company.local
WOMN_TRUST_PROXY=10.0.10.5          # address of the proxy
```

The proxy then forwards either to `https://<server>:8743` (self-signed - "do not verify certificate" in the proxy) or to `http://<server>:8780`: the HTTP port accepts requests from the trusted proxy and redirects everyone else to HTTPS. The rules for redirects and HSTS are the same as in Catalytix, AssetLotse and Helfi.Space.

## Security

- Only scan networks you are responsible for.
- The normal scan is deliberately gentle. Still: add the server running WhatsOnMyNet as trusted in your firewall, IDS or antivirus, then even the deep check raises no alarm.
- The program runs without root, with read-only program files (`cap_drop: ALL`, `no-new-privileges`). The container only gets back the few rights the start needs: setting the permissions of `./data` and switching to PUID/PGID with su-exec (`CHOWN`, `FOWNER`, `DAC_OVERRIDE`, `SETUID`, `SETGID`), plus `KILL` so the stop signal arrives.
- Passwords are stored with scrypt, the SMTP password and SNMP communities encrypted with AES-256-GCM. Back up the key (`data/secret.key`).
- Please report vulnerabilities confidentially, see [SECURITY.md](SECURITY.md).

## Two-factor sign-in (from version 0.4)

Local accounts switch on two-factor sign-in under *My account*: scan the QR code with an authenticator app (Microsoft/Google Authenticator, Aegis, 2FAS, Bitwarden …), confirm a code together with the current password (other sign-ins of the account are signed out) and keep the ten **recovery codes** safe. Sign-in then asks for the six-digit code; each code works only once. Under *Settings → Users* two-factor sign-in can be made **mandatory for administrators**. Admins can reset it for an account with a lost phone; accounts from Active Directory are protected by AD itself.

## Locked out?

```sh
docker compose exec whatsonmynet womn-admin list
docker compose exec whatsonmynet womn-admin reset <user>    # new random password, administrator again, 2FA off
docker compose exec whatsonmynet womn-admin create <user>   # new administrator
docker compose exec whatsonmynet womn-admin loadtest        # how many messages a second the server takes
```

## Updates and backup

What is new is in [CHANGELOG.en.md](CHANGELOG.en.md) (the same texts as in the program under *About WhatsOnMyNet*) and with every release on GitHub.

- Dockhand or Watchtower fetch updates automatically, or by hand: `docker compose pull && docker compose up -d`. Whether there is a new version, *Settings → About → Check for updates now* tells you (once a day if you like, with a hint in the menu and a message to a channel) - WhatsOnMyNet only asks GitHub for the version number, and only once you switch it on.
- Security updates are published on patch day (second Tuesday of the month) as `<version>-s<n>`: the same program with a new base image and updated Alpine and npm packages, built, tested and checked with Trivy. If nothing changed, nothing is published. When Trivy would hold a version back because a fix exists but has not yet reached the base image or the npm package, a time-limited exception applies: vulnerabilities known for less than 14 days do not stop a release or security update. They are listed as warnings with a date in the run, and the daily scan opens an issue for them. Older ones still stop it.
- Trivy checks the published image every day. Fixable HIGH/CRITICAL vulnerabilities open an issue and start the security update right away - no waiting for patch day. If the fix has not arrived yet, nothing is published and the next daily scan tries again.
- In the week before patch day a ZAP scan attacks the program in a throwaway container without login. The monthly code audit evaluates the result.
- WhatsOnMyNet writes a daily compressed database backup to `data/backups/` (`.sqlite.gz`, the 10 newest by default, number under *Settings → Backup*, where single backups can be deleted as well). Back up the whole `data/` folder, including `secret.key` and `tls/`. The messages of the devices (syslog, traps) are in `data/events.sqlite` - not in the database and not in the daily backups; at most 2 GB (adjustable).

Under *Settings → Backup* (from 0.4) you download a current backup at any time, create one or restore one - uploaded (`.sqlite` or `.sqlite.gz`) or from the list on the server. The file is checked first (WhatsOnMyNet database, not newer than this version, same key), the current state is kept as `whatsonmynet-before-restore-…`, then the program restarts. Keys and accounts stay as they are today: agent, machine-script, Hyper-V/KVM and /metrics keys, the secret links of status pages, the location of scan agents, passwords and two-factor sign-in come from the current database, keys deleted since do not come back, accounts deleted since only deactivated and a scan agent whose location of today is not in the backup comes back switched off (for backups of the same installation, not when moving to a new server). **Keep `data/secret.key` (or your `WOMN_SECRET`) as well** - without it stored passwords in a backup are unreadable.

**Diagnostic package** (from 0.22): *Settings → Diagnostics* makes a ZIP for troubleshooting - log of the last 1–30 days or since the last update, warnings and errors, monitors, sensors, devices with their values, hypervisors and cloud, messages and event rules, scans, settings. Anonymised by default (placeholders such as GERAET-001 that stay the same in every package and can be looked up), never with passwords or keys, nothing is sent anywhere by itself.

**Rebuild the manual** (after changes to `public/help/manual.*.md` or the images): `node tools/build-manual.mjs` - needs Playwright with Chromium, ImageMagick makes the PDFs smaller.

## Support

WhatsOnMyNet is made in spare time. If it helps you, I am happy about a [coffee](https://buymeacoffee.com/soleil0815). More from me: [helfi.space](https://helfi.space).

What changed in which version is shown in the program itself: click the version number at the bottom left (*About WhatsOnMyNet → What's new*), or see [Releases](https://github.com/soleil0815/whatsonmynet/releases).

## License

WhatsOnMyNet is open source under the [GNU Affero General Public License 3.0](LICENSE) (AGPL-3.0-or-later). Whoever offers a modified version over a network has to make its source code available (`WOMN_SOURCE_URL`).

Fonts: Inter and IBM Plex Mono (SIL Open Font License, `public/fonts/OFL.txt`). Manufacturer list: IEEE via the package `oui-data` (BSD-2-Clause).
