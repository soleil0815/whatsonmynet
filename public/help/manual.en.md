# WhatsOnMyNet - Manual

WhatsOnMyNet finds what runs on your network and keeps only what you adopt in the inventory. It also monitors devices, services and websites, reads printers, switches, NAS and hypervisors (Proxmox, VMware, Hyper-V …), and reports by e-mail, messenger, push to the phone or webhook when something is wrong.

![Overview](img/dashboard-en.png)

## Installation

WhatsOnMyNet runs as a Docker container with host networking - only this way the scan sees the MAC addresses of the devices.

1. Put `docker-compose.yml` and `env.example` from the release into a folder, rename `env.example` to `.env`.
2. Adjust ports (`WOMN_HTTPS_PORT`, default 8743), time zone (`TZ`) and owner of the data (`PUID`/`PGID`) in `.env` if needed.
3. `docker compose up -d` - or create the stack in Dockhand.
4. Get the **setup code** from the log (`docker compose logs whatsonmynet`) and open `https://<server>:8743/setup`. There you create the first administrator.

The interface always runs over HTTPS. On first start WhatsOnMyNet creates a self-signed certificate; upload your own (PEM or PFX) under *Settings → HTTPS certificate*.

**Changing the certificate without rolling anything out again:** machine scripts, Hyper-V/libvirt scripts, scan agents and the standby trust the **key** of the certificate. If the new certificate keeps the key, it is used right away. If it has another one, it is **prepared** first (not used yet): WhatsOnMyNet names the new key in every answer, over the connection they already trust, and they keep it (Windows: `womn-host-keys.txt` next to the script, Linux: `keys` in the cache folder, scan agent: in its state file). The page shows who knows it already - machine scripts report every 5 minutes, the standby asks every minute. When all know it, **Switch now**. Those that do not know it yet are listed by name; if you switch anyway, they stop sending until they are set up again (a standby otherwise takes over after its waiting time). Scripts older than 0.63 learn the key after their self-update. The previous certificate stays as `*.bak` in the `tls` folder.

**Ping:** the container runs without root rights. Ping works if the host allows ICMP for normal users (`net.ipv4.ping_group_range`, default on Debian/Ubuntu/Proxmox). Without ping the scan still finds devices via ARP and TCP.

**Allow ping in a Proxmox LXC** (it is usually off there - `cat /proc/sys/net/ipv4/ping_group_range` shows `1 0`). Inside the LXC as root, not on the Proxmox host:

```sh
echo 'net.ipv4.ping_group_range = 0 65535' > /etc/sysctl.d/99-ping.conf
sysctl -p /etc/sysctl.d/99-ping.conf
docker compose restart
```

The setting survives a restart and needs no extra rights for the container. Higher than `65535` does not work in an unprivileged LXC ("Invalid argument"). It cannot go into `docker-compose.yml`: Docker does not allow `sysctls` in the host network.

## First steps

**The "First steps" list:** on a new installation the *Overview* shows administrators what comes next: add a location with a subnet, scan the network, adopt the devices found, set up a channel for messages, add the first monitor and - for an own account - two-factor sign-in. Each step has a button that leads right to the place; WhatsOnMyNet ticks off what is done by itself. Once everything is done, the list goes away; **Hide** hides it earlier for all administrators.

![First steps on a new installation](img/start-en.png)

**Search everything:** with **Ctrl K** (Mac: **⌘K**), with **/** or with *Search …* at the top of the menu you find from every page devices (name, IP, MAC - also without separators -, host name, serial number, owner, tag), monitors and sensors (with their state), locations, hypervisors and other hosts, users, the pages of the menu, the sections of the settings (also by their topic, e.g. "mail") and chapters of this manual. Arrow keys choose, Enter opens, Esc closes. Everybody finds only what they may see - a user limited to locations only the devices of those locations.

![Search everything](img/search-en.png)

Every section under *Settings* starts with a short note on what it is for and a link to the matching part of this manual.

1. **Add a location** (*Locations*): name and subnets, e.g. "Main building" with `192.168.10.0/24`.
2. **Scan the network** (*Scan network*): tick the location, "Start scan". The radar shows the devices found; the scan is gentle (ARP, 26 typical ports, SNMP read-only).
3. **Adopt**: in the result under "New" check type and name, tick devices, "Adopt into inventory". What you do not want in the inventory, "Ignore". Ignored by mistake? Tick it in the "Ignored" tab and choose "Stop ignoring" (it is listed under "New" again) or "Adopt into inventory" right away. The full list is under *Settings → Ignored devices*. Adopt and ignore work only from the newest scan of a subnet - once a newer scan has covered the subnet, an older scan stays readable, adopting or ignoring happens in the newer one. "Stop ignoring" works in the older scan too.

![Scan with radar](img/scan-en.png)

The MAC address is the identity of a device: if it gets a new IP, the next scan takes it over automatically and records it in the history. A host name you typed by hand stays; the scan only fills the host name while the field is empty or the name came from the scan. If you empty the field, the scan fills it again.

**In the inventory already?** When the scan finds a device that is probably in the inventory already - same host name (e.g. the second network card of a NAS) or same IP with another MAC (VM, exchanged device) -, the list shows a tip with the existing device. Adopting skips it. "Assign to this device" takes over the new MAC for the same IP, or puts the second network card on the ignore list with a note; "Add as new device anyway" adds it after all. When devices are in the inventory twice already (same host name), the inventory shows a note with "Merge" at the top.

**Nothing watched twice:** WhatsOnMyNet does not create a second monitor or sensor for something watched already - it names the existing one. Host name and IP of the same device count as the same target; several services of one server (web interface, SSH, database …) are of course fine. Windows and Linux machines without script show the tip "Monitor with script" on the device page.

## How WhatsOnMyNet is laid out: everything from the device

Since version 0.60 everything starts from the **device**. The menu has only a few entries, and what belongs to a device is on its page:

- **Add** - the button at the top of the menu offers everything that can be added: scan the network, device by hand, monitor a website or service, value, hypervisor and backup, network controller, management chip, cloud, computers report values, receive messages. One click leads to the right page and opens the dialog there - you do not need to know where it is.
- **Inventory** - what you have. At the top, tiles show what there is - *Devices*, *Virtualisation and backup*, *Network and firewall*, *Server hardware*, *Cloud and services* -, each with its number and, in red, how many of them have problems (a device: a monitor down or not seen in the latest scan, like the filter *With problems*; a connection: like the filter *Problems* of its list); one click shows the list. The four tiles after *Devices* are the *connections*: what WhatsOnMyNet reads through an interface - hypervisors and backup (Proxmox, VMware, Hyper-V, Veeam, TrueNAS …), network controllers (UniFi, Omada, MikroTik), management chips of servers (iDRAC, iLO …), cloud accounts and Microsoft 365.
- **Device page** - everything about one device: tabs *State* (at a glance), *Monitoring* (all monitors and sensors of this device, with **Monitor** and **Add sensor**), *Connections* (the hypervisor with its nodes, VMs and storage, the management chip with fans and power supplies, the controller …), *Details*, *Network*, *History*. An access point or switch managed by a controller shows "Managed by …".
- **Monitoring** - everything that is watched in **one** list, by device: what is down comes first. The filter *Reachability* shows ping, ports, websites and services, *Values* the sensors (temperatures, fill levels, VMs, disks …). Whatever belongs to no device in the inventory (a website outside, a group alarm) is under *Without device*. The views *By state* and *By group* are still there. Tabs *Maintenance windows* and *Status pages*.
- **Messages**, **Reports**, **Scan network**, **Network map** and **Locations** stay as they were.

![Add](img/addmenu-en.png)

**Short guide:** After the update WhatsOnMyNet shows once, in a few steps, where things are now (Monitoring, Inventory, Add - for everyone who may add -, device page). With *Skip* or *Done* it does not come again for your account - not in another browser either. Under *Help* → **Short guide** you can see it again at any time. On a phone (narrow window, menu folded) it waits for a wide window.

**Where did things go?** *Monitoring* and *Sensors* are now the page *Monitoring* (filter *Values* = the former page *Sensors*). *Virtualization*, *Network controllers*, *Server hardware* and *Cloud* are now tiles at the top of the *Inventory* (together the *connections*) - and each connection also on the page of its device. Old links and bookmarks lead to the new place by themselves.

**Which connection belongs to which device?** On the update WhatsOnMyNet matches each connection to the device in the inventory by its address (IP or host name; for the management chip the server by MAC address or serial number). If none or more than one fits, it stays without a device and is still listed in the *Inventory* under its tile - nothing is lost. With **Assign device** you choose the device yourself (or "No device"); WhatsOnMyNet then never changes your choice. Cloud accounts and Microsoft 365 are services without a device of their own. Whatever you connect on the page of a device belongs to that device right away.

## Inventory

![Inventory](img/inventory-en.png)

- **Search and filter** by name, IP, MAC, manufacturer, type, location or tag; export as CSV or JSON.
- **Device page**: all details, purchase and warranty dates, notes, quick access to the web interface, what the scan detected, history of all changes.
- **Suggestions while typing**: manufacturer, model, operating system, owner, supplier and tags suggest what is already in the inventory. A known model fills in manufacturer and type.
- **Multiple selection**: tick devices and edit them together (type, location, manufacturer, model, dates, tags) or delete them. Once something is ticked, a click in a row ticks the device; opening is then by the name.
- **Deep check**: checks one device with a longer port list. Telematik devices (connector, card terminal) are always checked gently. For a device not yet recognised, the deep check first asks port 4742 (SICCT) alone - if a card terminal answers, the gentle profile stays.

## Nightly light scan

**WhatsOnMyNet scans nothing on its own:** on a new installation the nightly scan is off. The page *Scan network* says so and offers administrators **Switch the nightly scan on** (it is written to the log); installations from before 0.42 keep their setting. Switched on, every night (default 02:30) WhatsOnMyNet only looks for devices in all subnets of your locations: ARP, NetBIOS and - if allowed - ping; in routed subnets also a few TCP connection attempts (ports 443, 80, 22, 445, 3389) and the ARP table of the routers via SNMP. No port check of the devices, no web requests. Known devices get their new IP; a device showing up for the very first time is reported once. Settings, time and "Run now" are under *Settings → Scan*.

## Monitoring

![Monitoring](img/monitoring-en.png)

**Watched right away:** when you adopt devices from the scan into the inventory (or add one by hand), each gets a monitor at once: its web interface, else ping or an open port. As soon as the device delivers values, a few important sensors follow:

- **Printer:** every toner cartridge and faults
- **NAS:** volumes, RAID, health (system, fans, power supply) and temperature
- **UPS:** mains/battery, charge and runtime
- **Windows and Linux machines with the script:** online, CPU, RAM, system drive, highest temperature, failed services and the state of the storage pools (ZFS, RAID, Storage Spaces)
- **Hosts under Virtualization:** nodes, storage and backups; for Backup Server datastores and tasks; for controllers the devices; for servers with a management chip the health

This applies to devices and hosts added from now on, and once each: if you delete one of these sensors, it does not come back. Switch it off under *Settings → Notifications → Watch new devices by themselves*.

A monitor checks regularly (20 seconds to 24 hours) and reports only after several failures in a row. Kinds:

- **Web (HTTP/S)** with status codes, keyword and certificate expiry (warning e.g. 30, 14 and 7 days before)
- **TCP port** and **ping**
- **Docker container** (through a socket proxy, *Settings → Docker*): running, restarting all the time, health check "unhealthy"
- **Databases**: MariaDB/MySQL, PostgreSQL, Redis/Valkey - sign-in and one harmless query
- **Network drive (SMB)**: Windows shares and NAS - see below
- **Mail server**: SMTP, IMAP or POP3 - greeting, STARTTLS or TLS and certificate expiry; without signing in, no mail is sent
- **DNS resolution**: a name (A, AAAA, MX, TXT, SRV …) at a given DNS server, optionally with an expected answer - e.g. whether the internal DNS gives the right IP
- **LDAP / Active Directory**: reads the rootDSE without signing in (LDAPS or StartTLS) - reports when a domain controller is not synchronized; plus certificate expiry
- **Time server (NTP)**: answers, is synchronized itself, and its clock differs at most so many milliseconds from the WhatsOnMyNet server's
- **Microsoft SQL Server**: pre-login (PRELOGIN) without an account - version and encryption; named instances through the SQL Browser
- **Phone system (SIP)**: asks the phone system, trunk or phone with OPTIONS (over UDP, TCP or TLS) what it can do - without signing in, nothing rings. More than "port 5060 open": the SIP service really answers. Every answer counts as reachable, also "authentication required" (401/407) or "not found" (404), as many systems answer like that to a question without an account; only a server error (5xx, e.g. "503 Service Unavailable") and no answer raise an alarm. Over UDP the question is repeated at intervals of 0.5, 1, 2 and 4 seconds when lost. With TLS the expiry of the certificate is watched too. If the system does not answer, check that it accepts requests from the address of the WhatsOnMyNet server (e.g. the blocklist of 3CX or fail2ban with Asterisk).
- **Imaging (DICOM)**: opens a connection (association) to a PACS, X-ray, ultrasound or other DICOM device and sends C-ECHO, the "DICOM ping" - no images and no patient data are asked for or stored. Enter the **AE title of the device** (as set there; many devices accept any title) and the **own AE title** WhatsOnMyNet introduces itself with (default `WHATSONMYNET`). If the device accepts only known peers, enter this title there - otherwise the check reports "association rejected: calling AE title not recognized". Default port 104, many devices use 11112; DICOM over TLS is not checked.
- **Message (trap/syslog)**: see *Messages of the devices*
- **Sensor** (value of a device, a machine with script, a hypervisor or controller) and **SNMP value (OID)** - see below

On the device page "Monitor" creates a fitting monitor. If the IP of a device changes, its monitors follow. Exception: a monitor with a stored password (database, network share) is paused, because the password was entered for the old address and is never sent to another one unasked. It shows "Device has a new IP - please enter the password again", its notification channels get a message, and the edit dialog already has the new address filled in: saved with the password, it runs again. When the device returns to the old address, it runs on by itself. If you rename the device, its monitors and sensors take the new name too, so an alarm names it as it is called now (a monitor with a name of your own without the device name stays as it is).

![Monitor with history](img/monitor-en.png)

**Notifications** (*Settings → Notifications → Add channel*): choose the service, follow the short guide in the form, save and check with **Test message**. The **display name** (sender) shows above every message where it comes from - handy when several installations report to the same chat. For e-mail it is the sender's name and appears in the subject, for ntfy, Gotify, Pushover & co. it is the title, for Discord and Mattermost the name of the bot.

- **Common:** e-mail (through the SMTP server), Telegram bot, webhook with your own JSON template (e.g. for n8n or a script)
- **Chat and messengers:** Discord, Slack, Microsoft Teams (Workflows; addresses on logic.azure.com were switched off by Microsoft on 30 Nov 2025 - the workflow's new address contains powerplatform.com), Google Chat, Mattermost, Rocket.Chat, **Synology Chat** (a chat of your own on the Synology, with an app for the phone; a self-signed certificate is remembered when saving. When this Synology fails, the message about it does not arrive either - keep a second channel for that, e.g. email), Matrix/Element, Signal (through signal-cli-rest-api), WhatsApp (CallMeBot, to your own number)
- **Push to the phone:** ntfy, Gotify, Pushover, Pushbullet, Home Assistant (companion app)
- **Everything else:** Apprise - a bridge to more than 100 further services (SMS, Threema …)

Tokens, keys and webhook addresses are stored encrypted and never shown again. Outages arrive with high priority on push services.

**Maintenance windows** (*Monitoring → Maintenance windows*): once or on certain weekdays from-to (also over midnight). A window is for the ticked monitors and sensors - the choice is grouped by device or hypervisor, with search, a tick at the device takes all of it. Nothing ticked = everything. Quicker for a single one: on the page of the monitor or sensor under *Times without alarm* → **Time window without alarm** (preset: daily 20-23 h, e.g. for the time of the backup in which an SSD gets warm). Checks and history go on in a maintenance window, only the messages are silent. The status "maintenance" is shown from the start of the window (not only after the next check) and goes with its end.

**Visible, so nobody gets a fright** – e.g. for a backup system that is off from 6 pm to 10 am: the monitor shows *Maintenance until tomorrow 10:00 · Backup night* in the list (with a wrench), a note with window and end on its page. The device page says at the top *Device in maintenance window "Backup night" until tomorrow 10:00*, the inventory shows the same in the status column instead of *Monitor down* or *missing*. A device in a maintenance window does not count as a problem (filter *With problems*) nor as missing on the overview; there the monitors in a maintenance window are listed quietly under *Monitoring*. Under *Maintenance windows* the one running now is marked. With several windows the one that lasts longest counts.

**What an alarm says:** web page, port and ping report "is down". A measured value reports "limit exceeded - 83.9 °C (≥ 80)" and later "back in the normal range", a state (service, VM, disk, container …) "fault" and "fine again", a sensor without current values "no current values".

**How it is checked:** every detail view of a monitor or sensor shows what exactly is asked (address, status code, keyword, OID, share, value of a device or hypervisor), where the values come from and how old they are (e.g. "new every 5 min · as of 2 min ago"), when it alarms - with the limit, the margin for the all-clear and the number of failed checks - and the last answer word for word. So every message can be traced back to its source.

### Changing several monitors or sensors at once

In the *Monitoring* list every row has a box; the box in the table header takes all rows shown right now (search and filter apply). A bar above shows the number and the buttons **Pause**, **Resume**, **Delete** (asks first) and **Edit together**. The dialog holds the fields of *Advanced*: check every, alarm after … failed checks, time limit, repeat the alarm, escalation and - after ticking *Change channels* - the escalation and notification channels; for sensors also condition and limit. Every field starts as *unchanged*: only what you fill in changes, everything else stays as it was for each monitor. If a value is invalid (e.g. less than 20 seconds), nothing changes. Condition and limit only go to sensors with a numeric value; state sensors (online, healthy …) are skipped, the message says how many. Editors limited to locations can only select monitors of their locations. Once something is ticked, a click anywhere in a row ticks or unticks it – opening is then only by a click on the name, so a missed click does not throw the selection away. The selection also stays when you open an entry and go back (in the same browser tab). The same holds in the inventory.

### Escalation

When an outage lasts too long, someone else should know as well, e.g. the management or a second on-call team. That is what **escalation** is for.

- **For all monitors:** *Settings → Notifications → Escalation*. There you choose after how many minutes still down (15 min to 8 h) it escalates, and to which channels. You add those channels beforehand as usual, e.g. an extra e-mail or a second Telegram chat.
- **Per monitor:** in the form under *Advanced → Escalation* you set another time, switch it off (*never escalate*) or choose own channels. Without an own choice the settings for all apply.
- The escalation arrives **once per outage**, with high priority: "🚨 Escalation: Firewall has been down for 30 min". When the outage is solved, the all-clear also goes to the escalation channels.
- Follow-up outages (see dependencies) and maintenance windows do not escalate. The history of the monitor shows *Escalated* with the channels that were reached.

### History over months

On the page of a monitor you choose the range: **24 h, 3 d, 7 d** show every single check, **30 d, 90 d, 1 y** the summary.

- **Line:** the average, per 6 hours for 30 days, otherwise per day. Depending on the monitor this is the response time or the measured value, such as CPU or how full a drive is.
- **Area:** the range from the lowest to the highest value.
- **Strip below:** shows the availability. Green means always up or fine, yellow briefly down, red down for longer. Pointing the mouse at a section shows the date, percentage and values.

**Outages in the chart:** above the chart you see how often the monitor was down in the chosen range, for how long in total and the longest (for sensors: how often there was an alarm). Every outage has a red background, from the first failed check to the next good one. Below the chart the outages are listed with start, end, length and reason, for sensors with the highest (or lowest) value during the alarm. Pointing at a row highlights the outage in the chart; clicking into an outage in the chart takes you to its row.

**Point instead of search:** moving the mouse over the chart (on a phone: tap) shows a line at that spot and a box with time and value, the reason of a failed check, and within an outage its period. For sensors a dashed red line shows the alarm limit.

Single checks are kept for 7 days, the hourly summary for a good year. For the first months after the update to 0.9: older hours only know the average, so the area appears only for new data.

### Groups

Monitors and sensors can be put in **groups**, e.g. "Websites", "Telephony", "Storage" (form → *Group*; the ones in use are offered). Without a group of its own, the **location of the device** counts as group, else *No group*. Several at once: tick them in the list → *Change* → *Group* (or *Take out of the group*).

- **View "By group"** as in Uptime Kuma (choice above the list; as soon as there is a group of its own it is the default, the browser remembers the choice): every group is a row of its own with state, one bar for all members (red where one was down – the tooltip names it), the mean of their uptime and "2 of 6 down"; the members are indented below it. If the group has a group monitor, it is that row – with its own checks and uptime, a click opens it. Groups with something down come first and are always open, the others can be folded. The search finds group names too. The same for sensors.
- **One alarm for the whole group:** *Add monitor* → *Group*. It is down when **one** member is down – or only when **all** are (e.g. two redundant internet lines). Members down or unreachable count; paused ones, ones in a maintenance window and ones not checked yet do not. It has channels, escalation and maintenance windows of its own like every monitor. Tip: set channels only on the group monitor, not on the members – then one alarm comes instead of many.
- **Maintenance windows:** monitors with a group of their own are listed there under *Group …* – one tick takes the whole group.
- A website without a device belongs somewhere this way too. If it runs on a server of its own, it can also **depend** on that server's ping (below): when the server fails, only its alarm comes.

### Status pages without login

![Status page](img/statuspage-en.png)

As in Uptime Kuma: a page that shows without login what runs and what does not – for colleagues, the reception desk or a screen in the corridor. It exists only once an administrator makes one: *Monitoring → Status pages → Create status page*.

- **What it shows** is up to you: groups and single monitors, in your order, each under a **name shown** (empty = the name in WhatsOnMyNet). A group is one line ("Partly down" when part of it fails) – or, with *Show each one*, a section with its monitors.
- Per line: state (*Operational*, *Down*, *Partly down*, *Maintenance*, *Not monitored*), the **last 90 days** as bars (30 on a phone) and the uptime in percent (can be switched off). At the top the overall state ("Outage at 2 of 6" - counting the lines with a state of their own, not switched-off or not yet checked ones), below it a **notice** if you like (e.g. an announced maintenance) and a description.
- **Never** on the page: addresses, targets and error texts – only names: those you give, else those of the monitors (with *Show each one* e.g. "DC01 Ping" – then rather the group as one line). It loads nothing from the internet, has no JavaScript and refreshes every minute; search engines are asked not to index it.
- **Access:** *Secret link* (default) – an address of random characters, only those who get it see the page; *New link* makes the old one invalid at once. Or *Own address* such as `/status/it` – anyone who knows it can open it. Both can be **limited to networks** (e.g. `10.0.10.0/24`); behind a reverse proxy the address it passes on counts (`WOMN_TRUST_PROXY`).
- A deleted monitor leaves the page (when duplicate monitors are merged, the line points to the one that stays, with its name).
- A page that is switched off, deleted or not open to the network answers just like one that never existed: "not found".

### Dependencies: no alarm flood

When a switch fails, every device behind it is unreachable too. So that twenty messages do not arrive at once, every monitor can **depend on** another one (form → *Depends on*, e.g. the ping of the switch or the internet router).

- While the monitor in front is down, the one behind it is a **follow-up outage** (hollow red dot) and sends nothing. Only the cause is reported.
- When both fail at the same time, the one behind waits briefly for the result of the one in front instead of raising its own alarm.
- When the monitor in front is back, the ones behind are checked again right away. Whatever still fails has a problem of its own and is reported as usual.
- Chains are possible (internet router → core switch → floor switch → printer). Circles are refused.

**Automatically by switch port:** When a switch is queried by SNMP, WhatsOnMyNet knows which switch a device is plugged in at. When you **Monitor** a device, the monitor of its switch is already chosen as dependency. The page of the switch monitor also tells how many monitored devices are plugged in at it and depend on nothing yet. **Put them behind this monitor** sets them all at once.

## Messages of the devices: SNMP traps and syslog

Many devices report a problem by themselves the moment it happens: a switch reports a port down, a UPS the change to battery, a NAS a disk warning, a firewall a line failure. WhatsOnMyNet receives these messages - **SNMP traps** (v1, v2c, informs too) and **syslog** (RFC 3164 and 5424, over UDP, TCP or encrypted over TLS) - and matches them to the device in the inventory by its address.

1. *Messages* → **Switch on receiving**: tick SNMP traps and/or syslog. Traps are only taken with a known community (empty = the communities of the scan).
2. In the devices enter WhatsOnMyNet as the target - trap receiver or syslog server.

![Messages of the devices](img/events-en.png)

**Ports:** WhatsOnMyNet runs without root rights and therefore listens on **UDP 1162** (traps) and **UDP 1514** (syslog), not on 162/514. Either enter these ports in the devices, or redirect once on the Docker host:

```
iptables -t nat -A PREROUTING -p udp --dport 162 -j REDIRECT --to-ports 1162
iptables -t nat -A PREROUTING -p udp --dport 514 -j REDIRECT --to-ports 1514
iptables -t nat -A PREROUTING -p tcp --dport 514 -j REDIRECT --to-ports 1514
```

Other ports: `WOMN_TRAP_PORT`, `WOMN_SYSLOG_PORT` (UDP), `WOMN_SYSLOG_TCP_PORT` and `WOMN_SYSLOG_TLS_PORT` in `.env`.

**Syslog over TCP and TLS:** over UDP messages can get lost or be forged. For more reliability switch on **TCP** too (port 1514, RFC 6587 - both kinds of framing: length first or line by line) and/or **TLS** (port 6514, RFC 5425). TLS uses the certificate of this server; it can be downloaded under *Settings → Prometheus & Grafana* so the sender can check it (e.g. rsyslog: `StreamDriverAuthMode="x509/name"`). At most 10 connections per sender, 200 in all; an hour without a message ends the connection; a single message that is too long (over 8 KB) is skipped, nonsense lengths end the connection.

### A computer runs but sends nothing any more

When the service that sends the messages crashes on a computer (NXLog, rsyslog), or someone switches logging off, ping stays green - and you see nothing from there any more. So WhatsOnMyNet warns when a sender **goes silent although it runs**, and says so when it sends again.

- **Only senders with a steady rhythm** in the week before are watched (at least three days of messages are needed): one that sends almost every hour counts as silent after 3 hours - or after twice its longest pause. Windows computers that send on most days, after 24 hours of running without a message. A switch that sends something now and then sets off nothing.
- **The computer has to be running for certain:** it is in the inventory with its IP address, and a monitor (ping, web interface, port) is fine or the host script reports. When it is off, down or in maintenance, nothing is said here.
- Messages a filter drops count as a sign of life. After a restart of WhatsOnMyNet the silence counts anew.
- Several computers come in **one** notification. With at least half of all senders it is rather the receiving side (firewall, address, certificate).

Switch it on or off and choose channels: *Messages → Receiving settings*. For a single sender: *Messages → By sender → Filter*.

### Event console: counting, regular expressions, open events

Event rules can do more than "a mail at every match":

- **Counting:** *only from this many matches within … minutes*, **per sender** if wanted - e.g. 5 failed SSH logons in 10 minutes on the same computer. Then **one** notification with all matches goes out; fewer in the window are dropped silently. Counting then starts again. With sending *collected* it waits for the end of the collecting time.
- **Regular expression** on the text (case does not matter), e.g. `Failed password|Invalid user` or `Port (\d+) link down`. When counting *per key*, a group named `page`, that is `(?<page>…)`, is a second key: only what is the same in both counts together. It is checked before saving: shapes that can backtrack without end (a repeated group that repeats itself or has alternatives, backreferences) are refused, and it is tried in a separate process with a time limit on hostile texts and real messages. While running it works in a thread of its own with a fixed time limit (0.2 s): whatever still runs away is stopped – the server never hangs. If it takes longer than 20 ms on a message or is stopped, the rule is switched off and shows why.
- **Open events** (*Keep as an open event*): the first match opens an event and notifies; further ones only count up instead of notifying again. Each event belongs to a sender and a **key** - the first group of the expression, e.g. the port number. It is closed by the **counter-message** (words, event ids or expression - with a group only the event with the same key, so "Port 7 link up" only closes port 7), by hand, or after a time without a new message. On request an all-clear comes with the counter-message. *Messages → Open* lists all open events; **Acknowledge** means "seen, being dealt with".
- Ready-made rules for it: SSH (5 in 10 min per computer), Windows failed logons 4625 (10 in 10 min per computer), switch port down (open until "up"), UPS on battery (open until back on mains).
- **Failed logons (4625)** count by default without the computer's own service logons (*logon type 5*) and without "no logon server reachable" (*0xC000005E* - e.g. a laptop starting up before its VPN is up): neither is an attack. What is left are wrong passwords and unknown users over the network, at the device or by remote desktop. A rule made that way by an older version gets the exceptions with the update; one changed by hand stays as it is.
- **Summary for sign-in events:** for 4625, 4740, 4771 and 4776 the notification and the message list show what it is about instead of the start of the text - e.g. "account FIRMA\\m.muster · network (3) · wrong password (0xC000006A) · from 10.0.10.23". Message texts are kept up to 4000 characters; the list shows long texts shortened, *whole text* opens the rest.

### Windows events (NXLog, Fluent Bit)

Windows servers and clients send their event log by syslog to WhatsOnMyNet with a small free agent. WhatsOnMyNet recognises the **event id**, **log**, **source** and **account** in it and shows them below the text of the message - as in the event viewer. With the configuration below (readable form) and with Fluent Bit the account comes from the text: for failed sign-ins and changes to accounts (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) the account concerned, not the one that made the change. Under *Messages → Receiving settings* switch on **Syslog over TCP** (port 1514); in the agents only the address of WhatsOnMyNet is entered (here `womn.firma.local`).

**NXLog** (NXLog Community Edition, https://nxlog.co, free, runs as a service). A complete `C:\Program Files\nxlog\conf\nxlog.conf` as it runs in production:

```
Panic Soft
#NoFreeOnExit TRUE

define ROOT     C:\Program Files\nxlog
define CERTDIR  %ROOT%\cert
define CONFDIR  %ROOT%\conf\nxlog.d
define LOGDIR   %ROOT%\data

include %CONFDIR%\\*.conf
define LOGFILE  %LOGDIR%\nxlog.log
LogFile %LOGFILE%

Moduledir %ROOT%\modules
CacheDir  %ROOT%\data
Pidfile   %ROOT%\data\nxlog.pid
SpoolDir  %ROOT%\data

<Extension _syslog>
    Module xm_syslog
</Extension>

<Extension _fileop>
    Module xm_fileop
    # NXLog's own log: at most 8 files of 5 MB
    <Schedule>
        Every 1 hour
        Exec if (file_exists('%LOGFILE%') and (file_size('%LOGFILE%') >= 5M)) file_cycle('%LOGFILE%', 8);
    </Schedule>
    <Schedule>
        When @weekly
        Exec if file_exists('%LOGFILE%') file_cycle('%LOGFILE%', 8);
    </Schedule>
</Extension>

<Input in>
    Module im_msvistalog
</Input>

<Output out>
    Module om_tcp
    Host   womn.firma.local
    Port   1514
    # Windows writes many messages over several lines - over TCP every line would
    # become a message of its own. Line breaks become spaces: one message, complete.
    Exec   $Message = replace($Message, "\r\n", " ");
    Exec   $Message = replace($Message, "\n", " ");
    # Number and log in front of the text, the source (e.g. Microsoft-Windows-Ntfs)
    # goes as syslog tag - so WhatsOnMyNet can tell "1 of Ntfs" from "1 of Sysmon"
    Exec   if not defined $Channel $Channel = "";
    Exec   $Message = "[" + string($EventID) + "] [" + $Channel + "] " + $Message;
    Exec   to_syslog_bsd();
</Output>

<Route r1>
    Path in => out
</Route>
```

Then restart the service (`Restart-Service nxlog`). Under *Messages* each new message shows e.g. "Event 101 · Microsoft-Windows-Kernel-Cache/Operational · Microsoft-Windows-Kernel-Cache". Without the three `Exec` lines from `$Channel` on, NXLog only sends time, computer, level, id and text: rules then recognise the events by their id only, and leaving out for one source (`1@Ntfs`) does not apply. `Exec $Message = to_json(); to_syslog_ietf();` (all fields as JSON) is understood too, but makes the messages much longer. The NXLog Agent 6 (formerly Enterprise Edition) takes the same configuration; without the `Exec` lines it sends the fields there as key-value pairs, from which WhatsOnMyNet reads no event id.

**Events sent again:** NXLog CE remembers how far it has read the event log only when its service stops cleanly (file `configcache.dat`). If the service crashes or the computer is simply switched off - typical for computers in seminar and training rooms -, NXLog sends again at its next start what it had sent since it last stopped cleanly. WhatsOnMyNet recognises this by the time of the event that NXLog sends along: an event older than events the same computer has sent already shows under *Messages* marked **sent again** with its own time ("event of 2026-12-10 10:30:12"). It is kept and can be searched, but starts **no rule and no monitor** - otherwise old failed logons would look new, and a rule "10 in 10 minutes" would go off. The limit: 15 minutes older, without a time zone in the time (as with `to_syslog_bsd()` above) 90 minutes, because the clock goes back an hour in autumn; for the first event of a computer after WhatsOnMyNet started, more than 15 hours. This applies to Windows events only - a switch whose clock is back at 1970 after a power cut keeps its alarms. The diagnostic package counts them (`meldungen.json` → `sent_again`). Fluent Bit saves its position all the time (`DB` below) and sends nothing twice after a crash.

**Fluent Bit** (https://fluentbit.io, free, Apache licence, runs as a service) works just as well. `fluent-bit.conf`:

```
[SERVICE]
    Flush        5
    Log_Level    warn

[INPUT]
    Name                 winevtlog
    Channels             System,Application,Security
    Interval_Sec         1
    # remembers where it was - after a restart nothing is sent twice
    DB                   C:\ProgramData\fluent-bit\winevtlog.sqlite
    # only the readable text, not every field twice (keeps messages short)
    String_Inserts       false

[OUTPUT]
    Name                 tcp
    Match                *
    Host                 womn.firma.local
    Port                 1514
    Format               json_lines
```

Fluent Bit sends every event as a JSON line; WhatsOnMyNet reads id, source, log, computer and severity from it (also "audit failure" as a warning), and for failed sign-ins and changes to accounts (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) the account concerned from the text – Fluent Bit itself sends only the SID. Create the folder `C:\ProgramData\fluent-bit` first. This configuration is checked with Fluent Bit on a real Windows Server with every change to WhatsOnMyNet.

**Other agents:** Winlogbeat (Elastic) cannot send by syslog directly, only through another service (Logstash) - so it does not suit WhatsOnMyNet. If you do not want to roll out NXLog or Fluent Bit to every computer, use the **event forwarding** built into Windows (Windows Event Forwarding, by group policy): the computers send their events to a collector, and only there the agent runs. The sender is the collector then; the real computer is in every message as computer name.

The search finds an event id when only the number is entered. Umlauts in the code page of Windows (e.g. "NT-AUTORITÄT") are read right, also mixed with UTF-8 in the same line.

**What is kept:** under *Receiving settings* one limit applies to all senders, e.g. "warning and worse"; in the view *By sender* every sender gets its own limit with **Filter** - everything (an important server), error and worse (a chatty switch) or nothing (muted). A muted sender stays in the list with the number of dropped messages, so it can be found again. What is not kept fires no rule and no monitor either.

**Only some event ids:** under *Receiving settings* you set which Windows events are stored at all - *only take these ids* (e.g. `1116, 1117, 4740, 865-868`; empty = all) and *never take these ids*. A new installation starts there with the usual noise: logons/logoffs and special privileges (4624, 4634, 4647, 4672), process start and end (4688, 4689), object access (4656, 4658, 4663, 4690), token and group lookups (4703, 4798, 4799), firewall connections (5156, 5158), credentials read (5379), WMI (5858), uptime (6013), service state (7036), DCOM (10016), software protection (16384, 16394), user profile service (1531, 1532). An existing installation keeps its list; the button *Add the usual noise* adds to it without removing anything. Failed logons (4625), account lockouts (4740) and the ids of the ready-made rules are not in it, nor is 8004 (see below). That keeps the list and the space small; messages of switches, NAS and the like are not touched. An event rule for an id the receiving does not take cannot be saved, and the rule list warns when a rule can therefore never fire.

**Good to know:** the same id exists for different sources - 8004 is "program blocked" for AppLocker and "processing completed" for group policy. If NXLog sends without `Exec` (only the id, no source), a rule cannot tell them apart. With the `Exec` lines above the source comes along and the rule hits exactly.

**By sender:** the page first shows one row per computer or device - with the last message and the messages, warnings and errors of the last 24 hours - instead of all messages one below the other. A click on the sender shows only its messages; *All messages* shows everything as before. On the page of a device *More → Messages of the device* leads straight there. The list comes a page at a time (100 senders, below them *Show 100 more*), so it stays fast with thousands of computers too. Above it quick filters with their numbers: *Errors* and *Warnings* of the last 24 hours, *Silent for 24 h* (a computer that suddenly sends nothing any more - agent stopped, target changed, computer off) and *With a filter of its own*. Next to them the senders can be narrowed by device type from the inventory (*Server*, *Computer*, *NAS* …, *Not in the inventory*) and ordered: newest message first, most messages or by name. The browser remembers the order. Below each sender stands **how it sends**: *UDP*, *TCP*, *TLS* or *Trap* (the way of its newest message), plus *also UDP* when something came over UDP in the last 24 hours. The quick filter *Still over UDP* shows the devices that could be switched: over TCP nothing is lost in a flood, and the device notices when WhatsOnMyNet cannot be reached. Synology (*Log Center → Log Sending*), NXLog and Fluent Bit can do TCP - the same port as UDP. Many switches, printers and UPSs can only do UDP; they usually send little and stay as they are. SNMP traps always come over UDP.

**Searching:** the search finds **whole words and beginnings of words** in text, source, sender, log and account - upper or lower case and umlauts alike (`Lufter` finds *Lüfter*). `m.muster` finds the account *FIRMA\m.muster*, `print` the *printer*. **Several terms** separated by spaces must all be there, in any order and any field: `PC-0001 4104 svc-pocketknife` finds the events 4104 of PC-0001 that mention *svc-pocketknife*. **Quotes** make a fixed sequence of words (`"link down"`), a **minus** leaves out (`4625 -svc-backup`: every 4625 except those of the service account). A number like `4625` also finds the Windows event id, a name also the device in the inventory. **Only the event id** (not the number anywhere in a text): `Event 1002`, `ID 1002` or `id:1002`. Below the search field there are examples to click. When a search for an event id finds nothing, the page says why: not kept (settings), came last on … (outside the time range – with a button *Show the whole time range*) or never came in – then the machine probably does not send it (forwarders such as NXLog or Fluent Bit often send only System and Security, not Application). For this WhatsOnMyNet keeps a **search index** - searching stays fast with many gigabytes and 30 or 90 days too. Parts in the middle of a word (e.g. `006A` of *0xC000006A*) are not found by the normal search; when it finds nothing, the page offers **Search parts of words too** - then every message in the time range is read, which is still quick with a short range.

**Saving searches:** what you need more often you save under **Saved → Save current search …** with a name - search term, severity, kind (traps/syslog) and time range (the presets like *Last 24 hours*, not a fixed day). A click in the list sets everything again, from the *By sender* overview too. With *Visible to everyone* all who see the messages see it; only who made it, or an administrator, can delete it. The same name again replaces the search; at most 50 per user.

After the update to 0.39 WhatsOnMyNet builds the index for the messages already stored once in the background (about half a minute per million messages); the page shows *Building the search index: … %*. You can search all the time, just more slowly until then. New messages go into the index every few seconds and are found before that as well.

**Time range and timeline:** in *All messages* and for a single sender you set the **time range** next to the severity - last 15 minutes, hour, 24 hours, 7 or 30 days, or a *custom range* with From and To. Above the list a timeline shows how many messages with the same filters came per step of time - errors in red at the bottom, warnings in yellow above them, the rest in grey. For a common word (e.g. `netlogon` over 30 days) the timeline counts hundreds of thousands of messages - that runs in the background: the list appears at once, the timeline shows "counting …" and follows; the server stays responsive meanwhile. If counting takes longer than two minutes it is given up - then choose a shorter time range or a more precise search term. Searching works as in Splunk or Wazuh:

1. Search for the event, e.g. `4625` or an account name - the timeline shows when it piled up.
2. Click a bar or drag the mouse across several: list and timeline show only that time, with finer bars (down to one minute). With the keyboard: focus the timeline, arrow keys, Enter.
3. A click on the **time** of a message shows what else came in the 5 minutes before and after - without the search term, so the messages around it too.
4. *Back* goes one step back (with the search term from before), *Whole time range* lifts the narrowing.

The browser remembers the preset chosen (e.g. *Last 24 hours*); a custom range only holds while the page is open. The *By sender* overview still counts the last 24 hours.

**What takes the space?** The button at the top of the page shows for the last 24 hours, 7 or 30 days which **Windows events** and **senders** send the most messages: amount a day, share, estimated space over the days set, from which computers, an example and whether it is info only or warnings and errors too. Hints help to decide: *a rule needs it* (a notification rule waits for this id - it cannot be left out then), *usually important* (security, crashes, restarts such as 4625, 4740, 1102, 7045 - leave out only with a good reason) and *usual noise*. Admins leave an event out with **Do not keep**; it goes into the list *Windows events: never take these ids* and can be taken out there again. Messages already stored stay until the cleanup. For devices without event ids (switches, NAS) the table *Senders* shows how much of it is info only - the filter "warning and worse" is often enough there. "from 1,204 computers" is counted exactly, with thousands too (whole days: in the period *Last 24 hours* the first day counts whole). Below the 15 biggest senders stands what **all the others together** send - in large networks most of the space is often there: many clients with a little instead of one server with a lot. With the senders in the inventory, *By type of device* shows how the messages are spread over clients, servers, NAS and so on. Events left out already are folded at the end under *Left out already*: their older messages are still stored and go by themselves - "gone by" names the day. At the top it says how much of the messages a day are only such leftovers.

**One number, several sources:** 1 of NTFS is noise, 1 of Sysmon a process start. When a number comes from several sources, the overview shows a row of its own per source, and **Do not keep** then leaves out that source only. In the list *Windows events: never take these ids* it reads `1@Microsoft-Windows-Ntfs`; by hand part of the name is enough (`1@Ntfs`), any case. Below the field it says which entries apply to one source only. This only works when the message brings its source along - with NXLog with the configuration of this manual (JSON or the readable form); without it the message is kept. A notification rule for another source does not prevent leaving it out.

**Copy for AI** turns the list into a ready question for an AI chat (which events are of no value, which to keep?). Events already left out are not asked again, they are only in the list at the end; the source is given per event, and the AI is asked to name numbers that mean something important for other sources as `ID@source`. Computer names, IP addresses, accounts, SIDs, email addresses and domains are replaced by placeholders such as *<Computer 1>* or *<Account 2>*; the text is shown before copying, so you see what leaves the house. The answer is a suggestion - the hints above and your own rules come first.

**Fast with millions of messages too:** for the timeline without a search term, the figures in *By sender* and the space details WhatsOnMyNet keeps counts per minute and hour (sender, kind, severity, Windows event id) - so it does not read every message each time. New messages go into the counts every few seconds and are counted directly until then; the figures are always exact. The counts take only a few per cent of the messages file. After the update to 0.41 an existing file is counted once in the background (a few seconds per million messages). Old messages are removed in small pieces (about a tenth of a second a round), so that a big day does not hold up the receiving.

### Event rules: chosen messages by mail or to the ticket system

Under *Messages → Event rules* you set which messages go where - **apart from the monitors**: a rule only sends to the recipients ticked in it, never to the default recipients. So "virus found" lands in the mailbox of the ticket system and not on the phone.

![Event rules](img/eventrules-en.png)

- **On and off:** the switch in the *Active* column of the rule list turns a rule on or off right there. Switched off, matches not yet sent are dropped and open events of the rule are closed.
- **Protected against accidents:** ready-made rules have no delete button in the list, there they can only be switched off. Deleting is under *Edit*, with a question first. If you changed one by mistake, *Put the original conditions back* restores it; the recipients stay.
- **Sorted by system:** the choice *Ready-made rule* and the list are divided into Windows, Linux and NAS, websites and reverse proxy, FRITZ!Box, switches and UPS, all systems and own rules. Below the name is **from when the rule notifies** (e.g. *from 3 matches in 10 min from one address*), as it is set at the moment.
- **Ready-made rules:** virus found (Defender 1116/1117), software restriction (865-868), AppLocker (8004/8007), App Control for Business (3077, the successor of AppLocker), user account locked (4740), member added to a security group (4728/4732/4756), event log cleared (1102 security, 104 system), new service (7045), new scheduled task (4698), user account created (4720), Defender real-time protection turned off (5001), PowerShell: suspicious script (4104, warnings only) and error of a command (4100), errors of a device or computer (syslog from severity *error*, which includes Windows events), and counted: failed logons (4625) and SSH failures. Everything can be changed afterwards.
  - Windows writes 4698 and 4720 only with advanced auditing (group policy *Advanced Audit Policy Configuration*: *Object Access → Other Object Access Events* and *Account Management → User Account Management*, *Success* each). The PowerShell rules need script block logging (*Administrative Templates → Windows Components → Windows PowerShell*).
  - The PowerShell rules say the most when your own tools are quiet: the Windows script of WhatsOnMyNet causes no warnings 4104 and no 4100.
- **Conditions:** event ids (ranges too), source, log, sender (part of the computer name or of the inventory device, any case - `switch` matches *core-switch-01*, `*` stands for any characters: `core-*-01`; an IP address exactly - `10.0.10.1` not for 10.0.10.15; a network such as `10.0.10.0/24` or the start of an address such as `10.0.10.` or `10.0.10`. Addresses apply to the sending machine and to an address a message gives as its computer name - e.g. behind an rsyslog relay), words in the text, words that must not be there, kind and severity. All conditions given must match. If source and log are missing in the message (NXLog without `Exec`), the id decides; a rule without an id does not match such messages.
- **Test** shows which of the messages of the last 7 days the rule would have matched - before it is saved. At every message **Rule** turns it into a new rule.
- **Sending:** *one by one* - one notification per message (with a ticket system: one ticket per event), at most as many per hour as set (default 20); what comes beyond follows collected after the collecting time. *Collected* - one notification with all messages once the oldest is as old as the collecting time (default 15 minutes).
- **Nothing is lost:** every match is stored first and only marked done once sent. If a recipient cannot be reached it is tried again every 5 minutes - for an hour; the list shows waiting and undelivered messages.
- The mail names rule, computer, event id and source in the subject, and sender, time, severity, log, account and the whole message in the text. A webhook gets the same as JSON (`rule`, `count`, `events`).
- With failover only the active installation sends; the rules themselves go to the standby too.

**Watching:** at every message **Watch** turns it into a monitor of the kind *Message (trap/syslog)*: from the same device (or any sender), trap or syslog, from which severity on, optionally with a text the message must contain. When a matching message comes in, the monitor alarms **at once** and stays down as long as set (default 15 minutes); if it comes again, the time starts over.

**Good to know:**
- The messages are in a **file of their own** (`data/events.sqlite`) - not in the database and not in the daily backups. They are kept 30 days in at most 2 GB (both under *Receiving settings*); whichever comes first counts, the oldest go first. When the disk gets short, at least 10 % (and 1 GB) stay free - the cleanup then starts earlier. The page shows the space used, the messages per day and how many days the space lasts; if it does not last for the days set, it says who sends the most.
- **Flood protection:** over UDP (and for traps) at most 100 messages a second per sender and 3,000 in all - what comes beyond is dropped and counted at the top of the page ("… dropped (flood)"). Over **TCP and TLS nothing is lost:** up to 500 a second per sender are taken, the rest waits - the connection pauses until the next second, NXLog or Fluent Bit keep the messages meanwhile. So use TCP for Windows computers and domain controllers. The limit in all can be changed with `WOMN_MESSAGES_PER_SECOND` in `.env` (100 to 100,000).
- *Only from devices in the inventory* drops messages of other senders. Syslog over UDP can be forged - for alarms better use traps with a community of your own.
- With failover every installation receives for itself: enter master **and** standby as targets in the devices.
- SNMPv3 traps are not taken (yet).


### Websites and reverse proxy: noticing attempted attacks

A reverse proxy (Nginx Proxy Manager, nginx, Traefik, Caddy, Apache, HAProxy) sees every request to your websites. When it sends its access log by syslog, WhatsOnMyNet reports what stands out. **Nothing is blocked by this** - tools such as CrowdSec or fail2ban at the proxy do that.

**Nginx Proxy Manager:** create two files in its data folder, under `data/nginx/custom/`. The web interface cannot do this.

1. `http_top.conf` - decides what is sent: only errors (status 4xx and 5xx), attempts to sign in and requests for well-known attack paths. Normal requests stay at the proxy, which saves space and visitor data.

```
map "$status $request_method $request_uri" $womn {
    default 0;
    "~^[45]" 1;
    "~*(/\.env|/\.git/|/\.aws/|wp-login\.php|xmlrpc\.php|phpmyadmin|/cgi-bin/|/etc/passwd)" 1;
    "~* POST [^ ]*(log_?in|logon|sign_?in|auth|/ticket|/token|xmlrpc|firstfactor)" 1;
}
```

2. `server_proxy.conf` - applies to all proxy hosts. The address is that of the WhatsOnMyNet server, `1514` the UDP port from the receiving settings of the messages. With a standby, enter the line a second time with its address.

```
access_log syslog:server=10.0.10.20:1514,tag=npm proxy if=$womn;
```

3. Check and reload: `docker exec <container> nginx -t`, then `docker exec <container> nginx -s reload`. The proxy manager's own log goes on unchanged.
4. In WhatsOnMyNet switch on syslog (UDP) in the receiving settings of the messages.

5. Otherwise the sender is shown as the ID of the container (e.g. `e9662a841870`), and it changes whenever the container is built anew. For a readable name add the line `hostname: npm` to the proxy manager in `docker-compose.yml`, indented like `image:`, and run `docker compose up -d`.

**How to check, with every system:** switch on syslog (UDP) in the receiving settings of the messages, then open one of your websites with `/.env` at the end. The request shows up under *Messages* shortly after (with Traefik only if the site answers with an error such as 404). In all examples `10.0.10.20` stands for the WhatsOnMyNet server.

**nginx without the proxy manager** (also SWAG and others based on nginx): the same `map` as above into the `http` block, and this line into the `server` block:

```
access_log syslog:server=10.0.10.20:1514,tag=nginx combined if=$womn;
```

An `access_log` that already stands in the `server` block stays next to it. One that came from the `http` block so far has to be named again in the `server` block, otherwise nginx no longer writes a log of its own there. Then `nginx -t` and reload.

**Traefik** (in Docker): switch on the access log in `docker-compose.yml`, errors only, and Docker passes it on. Add these lines to the service `traefik`, then `docker compose up -d`:

```
services:
  traefik:
    command:
      - --accesslog=true
      - --accesslog.filters.statuscodes=400-599
    logging:
      driver: syslog
      options:
        syslog-address: "udp://10.0.10.20:1514"
        tag: traefik
```

If you set up Traefik with a `traefik.yml`, put the two `accesslog` lines there (`accessLog:` → `filters:` → `statusCodes: ["400-599"]`); Traefik does not allow mixing both. Traefik can only filter by status: sign-in attempts and attack paths a site answers without an error are therefore missing. If you need them, leave out the line with `filters` - but then every request arrives. Traefik's own messages arrive in WhatsOnMyNet this way too.

**Caddy:** at the top of the `Caddyfile`, before the sites:

```
(womn) {
    log {
        output net udp/10.0.10.20:1514
        format filter {
            wrap json
            fields {
                request>headers delete
                resp_headers delete
            }
        }
    }
}
```

and the line `import womn` into every site to be watched. If the site already has a `log` of its own, both get a name (`log womn {` in the example, `log file {` in your own), otherwise Caddy does not accept them. Then `caddy reload`. Caddy cannot leave out normal requests; WhatsOnMyNet still keeps only errors, sign-in attempts and attack paths from Caddy.

**Apache** (Debian, Ubuntu): into the `VirtualHost`, next to the existing `CustomLog`:

```
CustomLog "|/usr/bin/logger -n 10.0.10.20 -P 1514 -d -t apache" combined "expr=%{REQUEST_STATUS} -ge 400 || %{REQUEST_URI} =~ m#/\.env|/\.git/|/\.aws/|wp-login\.php|xmlrpc\.php|phpmyadmin|/cgi-bin/|/etc/passwd#i || (%{REQUEST_METHOD} == 'POST' && %{THE_REQUEST} =~ m#log_?in|logon|sign_?in|auth|/ticket|/token|xmlrpc|firstfactor#i)"
```

Then `apachectl configtest` and reload. Apache starts the program `logger` for this (package *bsdutils*, always there).

**HAProxy:** into the `frontend` section. Remove an existing `option httplog` there, it sets another format. If HAProxy already writes a log of its own, format and selection apply to it as well:

```
log 10.0.10.20:1514 local0
log-format "%ci - - [%trl] %{+Q}r %ST %B \"-\" \"-\""
http-request set-var(txn.womn) bool(true) if { path_sub -i /.env /.git/ /.aws/ wp-login.php xmlrpc.php phpmyadmin /cgi-bin/ /etc/passwd }
http-request set-var(txn.womn) bool(true) if METH_POST { url_sub -i login log_in logon signin sign_in auth /ticket /token xmlrpc firstfactor }
http-response set-log-level silent if { status lt 400 } !{ var(txn.womn) -m bool }
```

Then `haproxy -c -f /etc/haproxy/haproxy.cfg` and reload.

Other systems work too when they send the common format *combined* by syslog. With the proxy manager and Caddy the line also names the website, with the others it does not.

**Ready-made rules** (new event rule):

- **Refused requests:** from 20 times 401 or 403 in 10 minutes from one address **on the same page** - someone is trying passwords. A scanner that asks for many different pages once each does not set it off.
- **Many sign-in attempts:** from 10 in 10 minutes from one address, whatever the site answers - many programs do not answer a wrong password with an error. Recognised are the sign-in addresses of Nextcloud, ownCloud, WordPress, Bitwarden/Vaultwarden, Open WebUI, Home Assistant, Jellyfin/Emby, Immich, Paperless, Gitea/Forgejo, GitLab, Grafana, Portainer, Proxmox, Nginx Proxy Manager, UniFi, authentik, Authelia, Keycloak, Roundcube, Exchange (OWA), Synology, QNAP and FRITZ!Box, and any other that ends in `/login`, `/signin` or `/logon`. When many people sit behind one address (e.g. an office), raise the number. Some sites also send to their sign-in address without a password, e.g. to prolong a session.
- **Secret file handed out:** a request for `.env`, `.git/` or `.aws/` was answered with 200. That is urgent: check whether the file really lies in the web folder, remove it and change all passwords in it. At most one notification a day per website (where the log does not name the website: per address). Traefik does not report this with the setting above, it only sends errors.
- **Looking for holes:** from 3 requests in 10 minutes from one address for files such as `.env`, `wp-login.php` or `.git`. Bots do this to every public site all the time. If the site answers 404, nothing happened; so it is preset to one collected notification a day, best by email.
- **Server errors:** from 20 answers 5xx in 10 minutes, with the proxy manager and Caddy per website - the application behind it is in trouble.

**What goes where?** *Many sign-in attempts*, *Refused requests* and *Secret file handed out* belong on the phone and in the ticket system. *Looking for holes* is background noise.

**Recommended: turn such requests away at once.** Some programs (e.g. Open WebUI) answer every address with their start page and 200, `/.env` too. Then *Secret file handed out* notifies without a real find. This line in the `server` block turns the requests away at the proxy already, with the Nginx Proxy Manager in `server_proxy.conf` for all websites at once:

```
location ~ ^/\.(env|git/|aws/|ssh/|svn/) { return 404; }
```

It only holds directly below the web address; `/.well-known/` (certificates) and people's own files in Nextcloud stay reachable. The requests are still in the log, with 404.

Each address is reported only once as long as it goes on; after an hour of quiet the event closes. More than 20 notifications an hour go out collected. Some programs (e.g. sync clients) get many 401 in normal work: then raise the number, or enter their address under *Text contains none of*. When all requests show the same address such as `172.17.0.1`, the proxy does not see the real visitors in the Docker network; then nothing can be counted per visitor. IP addresses of visitors are personal data - they are deleted after the retention time that is set.

### Failed sign-ins at a NAS

The ready-made rule *NAS: failed sign-ins* counts per address they came from, from 5 in 10 minutes. It reads what the NAS itself sends by syslog, so it also notices attempts over SMB or from your own network. Switch it on once at the NAS; the target is the WhatsOnMyNet server, port 1514, UDP:

- **Synology:** *Log Center → Log Sending*, format BSD (RFC 3164).
- **QNAP:** *QuLog Center → QuLog Service → Log Sender → Send to Syslog Server*, with the **access log** as log type too, format RFC 3164.
- **TrueNAS:** *System → Advanced Settings → Syslog*, with the audit logs included if offered.
- **Unraid:** *Settings → Syslog Server*, remote server. **openmediavault:** *Diagnostics → System Logs → Remote*.
- **UGREEN and Asustor:** it is not documented that they send their sign-ins by syslog. If they can be reached through a reverse proxy, the rule *Many sign-in attempts* helps.

The wording is up to the maker and can change with version and language. So sign in wrongly once on purpose and use the test with the messages of the last 7 days in the form of the rule.

### How much space do the messages need?

A stored message takes, measured in `data/events.sqlite`, about **0.5 KB** (a line from a switch, NAS or UPS) up to **5 KB** (a long Windows event such as a failed sign-in 4625); mixed, reckon with **2 KB**. That includes the search index (from version 0.39), about a quarter of it, which keeps searching fast in many GB too. So:

**Space ≈ messages per day × days × 2 KB**

| Messages per day | 30 days | 90 days |
|---:|---:|---:|
| 1,000 | 60 MB | 180 MB |
| 10,000 | 600 MB | 1.8 GB |
| 50,000 | 3 GB | 9 GB |
| 100,000 | 6 GB | 18 GB |
| 300,000 | 18 GB | 54 GB |

How many messages come in? Rough values per sender and day, with the noise list left out by default:

| Sender | Messages per day |
|---|---|
| Windows client | 100 - 1,000 (mostly around 300) |
| Windows server (files, print, applications) | 500 - 5,000 |
| Domain controller | 10,000 - 100,000 (Kerberos and NTLM sign-ins 4768, 4769, 4776) |
| Switch, NAS, UPS, printer | 50 - 500 |
| Firewall or router logging connections | 100,000 and more - send warnings and errors only |

Typical setups:

| Setup | Example | Messages per day | Space for 30 days | Setting |
|---|---|---:|---:|---|
| Small | 5 - 20 PCs, 1 server, NAS, switches | 5,000 - 10,000 | 0.3 - 0.6 GB | default: 30 days, 2 GB |
| Small with domain controller | plus one DC | 20,000 - 40,000 | 1.2 - 2.4 GB | 4 GB - or the DC *warning and worse* |
| Medium | 20 - 100 PCs, 3 - 5 servers, 2 DCs | 50,000 - 150,000 | 3 - 9 GB | 10 GB |
| Large | 100 - 500 PCs, 10 - 20 servers, 2 - 4 DCs | 150,000 - 500,000 | 9 - 30 GB | 40 GB, filter noise and DCs; from here a SIEM (e.g. Wazuh) is worth it as well |

For 90 days, three times as much. On top comes what WhatsOnMyNet keeps free anyway: at least 10 % of the disk and 1 GB.

**How to go about it:**

1. Start with the defaults (30 days, 2 GB).
2. After a week read under *Messages*: "… messages a day" and "lasts about … days".
3. Not enough space: *By sender* shows who sends the most. Start there - chatty senders to *warning and worse* (domain controllers, firewalls), add the usual noise under *Receiving settings*. Only then raise *At most space (GB)* under *Receiving settings*.
4. **Days:** 30 days cover everyday work (what happened last week?). To trace incidents later as well - an attack is often noticed only after weeks - take 90 days. The messages contain user and computer names: agree the time with data protection or the works council and keep them no longer than needed.
5. The messages file is not in the daily backups - its size counts only once.

### How many messages does the server take?

New messages are written in batches: all that arrives in one moment, in one go. How many a second a server takes for good depends mostly on the disk (SSD or not) - the load test measures it on your hardware, next to the running program:

```sh
docker compose exec whatsonmynet womn-admin loadtest
```

It makes a test file of its own next to the data (`data/loadtest-…`, needs 3 GB free, removed at the end - your messages are not touched), sends Windows events over TCP as NXLog does, faster step by step (250, 500, 1,000 … a second, 6 seconds each), and stops as soon as the server no longer keeps up: messages are left lying, search index and counts fall behind, or the program has to wait longer than a quarter of a second for its turn. At the end it says what that means in computers and how much space a message takes. Example on a small server with 2 cores and an SSD:

```
  asked/s  stored/s  index behind  waits (p99)
    4,000     3,949           380        18 ms
    8,000     7,926         9,326        46 ms
   16,000    15,710        16,041        73 ms
   32,000    31,924        86,745       253 ms   ← no longer keeps up

Kept up with 16,000 messages a second.
For every day count half of it (logon peaks, cleanup, the web pages): 8,000 a second ...
```

Count half of it for every day - in the morning everybody signs in at once, and cleanup and web interface need their share too. Usually the **space** limits anyway, not the speed: a Windows computer sending everything takes a few MB a day. With very many computers (from about 1,000 sending everything) the events belong in a log platform such as Graylog, Wazuh or Elastic as well; WhatsOnMyNet then gets what matters (*warning and worse*, event rules).

### What hardware does the server need? (load test with millions of messages)

Measured with 3.6, 20 and 50 million stored messages (Windows events over 7 days) on a small server: 2 cores, 8 GB RAM, SSD, as a VM. Stored = messages per day × days, e.g. 120,000 a day × 30 days = 3.6 million. "Server held up" means: for that long no page answers and no message is taken in.

| Stored messages | 3.6 million | 20 million | 50 million |
|---|---:|---:|---:|
| Messages file (test texts, about 0.75 KB per message) | 2.7 GB | 15 GB | 38 GB |
| Memory of the program | 220 MB | 300 MB | 420 MB |
| List, common word (e.g. *netlogon*) | 0.07 s | 0.36 s | 0.9 s |
| List, rare word or event id | below 0.01 s | below 0.01 s | below 0.03 s |
| Timeline, common word, 7 days | 1.6 s | 26–35 s | 69–79 s |
| Timeline, common word, 24 hours | 0.2 s | 1 s | 5–7 s |
| Server held up by search and timeline | below 0.02 s | below 0.02 s | below 0.02 s |
| Server held up by the cleanup, at most | 0.24 s | 0.22 s | 0.48 s |
| Server held up in operation afterwards, at most | 0.04 s | 0.15 s | 0.15 s |
| Server held up while old index parts are removed, at most | | 0.2 s | |

List, timeline and the figures at the top of the page run in threads of their own: even a long count does not hold up the server, it only takes its time. A timeline that counts for longer than 2 minutes stops ("takes too long") - then shorten the time range or search more precisely (two words, a computer, an event id).

**Recommendation:**

| Stored messages | Example | Processor | RAM (for the whole server) | Disk |
|---|---|---|---|---|
| up to 5 million | 150,000 a day × 30 days | 2 cores | 4 GB | SSD |
| up to 20 million | 650,000 a day × 30 days or 220,000 × 90 days | 2–4 cores | 8 GB | SSD |
| up to 50 million | 1.6 million a day × 30 days | 4 cores | 16 GB | SSD, preferably NVMe |
| more | | not tested - the events then belong in a log platform (Graylog, Wazuh, Elastic), WhatsOnMyNet gets only what matters | | |

Work out the space as above (*How much space do the messages need?*) with 2 KB per message - real Windows events are often longer than the test texts. Memory beyond the program serves the operating system as a cache for the messages file: the more of it fits, the faster the search. An SSD is a must; on hard disks every search takes many times as long.

**The search index in parts (from 0.65):** the index is split into parts, one per day (at most a million messages per part). Old messages no longer take their words out of the index one by one; their part goes as a whole once none of its messages is left (piece by piece, so that this does not hold up the server either). Until then it still takes its space - on average one day of index more than needed. The index from before the update stays as the first part and goes the same way once its messages are gone.

## Printers, switches and NAS

Devices of type *Printer*, *Switch* and *NAS* are queried via SNMP (read-only). Set the community under *Settings → Scan*; SNMP has to be on at the device - v1/v2c or v3.

**SNMPv3 (authentication and encryption):** if a device no longer speaks v1/v2c - or you want sign-in and encryption -, add up to five users under *Settings → Scan → SNMPv3 accesses*: name, security level (*authPriv* = authentication and encryption, *authNoPriv* = authentication only, *noAuthNoPriv*), procedures (SHA-1/224/256/384/512 or MD5; AES-128, AES-256 or DES) and the two passwords (8 to 128 characters), rarely a context. On the device, add the same user with *read only*.

- WhatsOnMyNet tries the communities first, then the v3 users, and remembers per device what answered - next time it asks with that one right away. If a device does not answer v3 at all, not every user is tried one after another.
- This applies wherever SNMP is asked: scan, printers, switches, NAS, UPS, ARP tables of routers and sensors of type *SNMP value*. Scan agents get only what is chosen for them (see *Scan agent for branch offices*).
- **Test access** asks one device with all stored accesses and shows which one answers (e.g. "v3 · womn-read · authPriv") - save first.
- The passwords are stored encrypted and never sent to the browser: the field stays empty and keeps the stored password; what you type replaces it. The diagnostics package only says "(set)".
- Traps are still accepted with a community (v1/v2c).

**Access of its own for a single device (from 0.67):** when every device has its own access data - e.g. three NAS with the same user and three different passwords -, enter them on the device: open it in the inventory, *Edit → Access data* (administrators only). Choose *as in the settings* (default), *its own community* or *its own SNMPv3 user*. **Test** asks the device with what the window shows right now, without saving it. There is no limit to the number of devices.

- Its own access is always tried first. If the device does not answer to it, the accesses of *Settings → Scan* follow as for any other device.
- It applies to everything that asks this device by SNMP: printer, switch, NAS and UPS queries, watched ports, the ARP table of a router, the scan and sensors of type *SNMP value*. The scan and sensors without a device find it by the IP address; when two devices carry the same address (two locations), they use only the accesses of the settings there.
- It is stored encrypted. Community and passwords are not shown again; an empty field keeps the stored one. The diagnostic package only says whether a device has its own access.
- Scan agents do not get the own accesses of devices. For branch offices there is the SNMP choice of the agent.
- If the device also sends traps with a community of its own, enter that one under *Messages → Receiving settings* as well.

**Recommendations: SNMP, safe and with little effort**

Switching hundreds of printers to SNMPv3 one by one is rarely worth it. Limiting **who** may ask at all often does more - then even the community `public` is acceptable.

1. **Let only WhatsOnMyNet ask.** A rule in one central place is the least work: when printers and switches are in a network of their own (VLAN), the firewall allows UDP 161 to it only from the IP address of the WhatsOnMyNet server. One rule replaces hundreds of settings. It has no effect between devices in the same network, though.
2. **Or on the device itself.** Many switches, NAS and printers have a list of allowed addresses for this (depending on the vendor *access list*, *ACL*, *trusted hosts*, *IP filter* or the built-in firewall). For many printers at once, use the management software of the vendor.
3. **Enter the standby too.** If you use the failover, the standby asks after an outage - from **its own** address. So enter both addresses, that of the master and that of the standby. If a device takes only **one** address, there are three ways: set the limit on the firewall (point 1, any number of addresses fits there); enter a small address range that holds both servers (e.g. `10.0.10.8/30` for 10.0.10.8 to 10.0.10.11), if the device knows ranges; or use SNMPv3 for this device instead of the limit. Otherwise the standby gets no answer after taking over and reports the SNMP sensors of this device as down.
4. **Forget nobody else who asks:** the scan agent of a branch office, other monitoring programs - and for printers the **print server** or the workstations. Windows asks network printers by SNMP too (*SNMP Status Enabled* on the port); when that is blocked, the printer may show as "Offline" there.
5. **Read only.** WhatsOnMyNet never writes. Switch write access off on the device (community `private`, *Read/Write*, *Set Community*).
6. **SNMPv3 where it pays off:** switches, routers, firewalls and NAS. With v1/v2c the community and the values cross the network unencrypted, and a sender address can be forged within the same network - so the limit to one address does not replace v3 where confidentiality matters.
7. **Nothing to the outside:** never open UDP 161 and 162 to the internet.

Afterwards check on one device with *Edit → Access data → SNMP → Test* that WhatsOnMyNet still gets an answer, before you roll the setting out to all of them.

![Printer](img/printer-en.png)

- **Printer**: toner or ink per colour, drum, waste toner, page counter, faults and display text. Below 15 % a notice is sent - once per cartridge. Many colour printers give no level for colour toner, only "available" (striped bar); when the printer itself reports "low" or "empty" (as on its display), WhatsOnMyNet shows and reports it that way.
- **Switch**: ports as tiles, which devices hang at which port (VLAN-aware), LLDP neighbours, firmware. Every device page shows "Plugged in at". From the second query on also the **load** of every port (in and out, in Mbit/s and percent of the port speed) - the average between two queries (default 15 minutes). Busy ports are marked in the tile; the sensor *Load port …* alarms from 80 %.
- **NAS**: volumes; on Synology also disks, RAID, temperature, fans, power supply and DSM update. Problems are reported - and again when everything is fine.
- **Taken into the inventory**: what the device says about itself - serial number, model, firmware or operating system (e.g. DSM version), for Synology/QNAP the manufacturer - goes right into the details of the device and stays current (e.g. after a firmware update). What you entered yourself with another value stays. The history shows every takeover.
- **Device exchanged**: if the device at the same IP reports another serial number, it is new hardware. Serial number, model, manufacturer and firmware then come from the new device, the old MAC address is dropped and replaced by the new one on the next scan (instead of a "new device"). The history notes the exchange - please check purchase date and warranty yourself.

![Switch](img/switch-en.png)

![NAS](img/nas-en.png)

### Network ports of NAS, router, firewall and machines

On switches WhatsOnMyNet always reads the ports. On other devices you switch it on **per device**: device page → *Network ports* → **Watch ports**. It is off by default, and then nothing extra is queried.

- **NAS, router, firewall, access point, server without the machine script:** by SNMP via the standard **IF-MIB** - nearly every managed device speaks it, whatever the vendor (LANCOM, Cisco, HPE/Aruba, Netgear, Zyxel, MikroTik, Sophos, OPNsense, Synology, QNAP …). Queried with the same SNMP access data and at the same interval as switches and NAS.
- **Machines with the machine script** (Windows and Linux): the script sends state, speed, errors and traffic of the network cards along, from script version **0.58**. Roll out an older script once more; until then the device page shows a hint. The values are stored only when the ports of the machine are watched.
- **Unmanaged switches** (no web interface, no SNMP) count nothing and give nothing out - no program can watch them.

The device page shows the ports as tiles; a click shows speed, errors since start, **new errors since the last query** and the load. Set up **warnings** with **Add sensor**:

- **Port connected** - reports when the port loses its link.
- **Speed** - reports when the port negotiates less than when the sensor was added, e.g. 100 instead of 1000 Mbit/s: mostly cable, plug or port.
- **New errors** - reports as soon as errors come up between two queries. A failing network card or a bad cable usually shows here earlier than in the traffic.
- **Load** - optional, from the second query on, in percent of the port speed.

Switching the watch off again drops the port values read for the device; sensors on them then report "not found".

### UPS (uninterruptible power supply)

WhatsOnMyNet reads UPS values along the way, without anything to set up. The values are always the same: **on mains or battery**, **battery charge**, **how long the battery lasts** and **load**. With **Add sensor** you pick e.g. "UPS: mains or battery" (alarm as soon as it runs on battery) or "UPS runtime left (min)".

- **UPS at a Synology** (USB or network): when the UPS service of the Synology is on, the NAS area shows a *UPS* section. It is read over the same SNMP as the NAS. You do not have to add WhatsOnMyNet as a trusted device in the UPS server.
- **UPS with its own network card:** APC, or any card with the standard UPS-MIB, e.g. Eaton, CyberPower or Riello. Set the device in the inventory to type *UPS*, then it is read by SNMP like switches and NAS. Serial number, model and firmware go into the inventory.
- **UPS at a Linux machine:** when NUT (`upsc`) or apcupsd (`apcaccess`) already runs there, the machine script reads the values locally.
- **UPS on USB at a Windows machine:** Windows sees it like a battery, and the machine script sends the values along. On laptops this is the built-in battery, so the section is called *UPS or battery* there.

A UPS at a **QNAP** does not give its values over SNMP, so WhatsOnMyNet shows no UPS there. Shutting down and control stay with the UPS software; WhatsOnMyNet only reads.

### Network map

The *Network map* shows from MAC tables and LLDP which device hangs at which port and how the switches are connected. Simple switches without SNMP show up as a branch behind the port they are plugged into. Behind routers the scan reads the ARP table of the routers via SNMP, so the MAC address stays the identity there too.

![Network map](img/topology-en.png)

## Sensors

![Sensor with limit](img/sensor-en.png)

Every value a device delivers can become a monitor of its own - with history, alarm and maintenance windows. All sensors are listed under *Monitoring* - the filter *Values* shows only them, by device. "Add sensor" is on the device page, at a connection (in the *Inventory* under its tile or the tab *Connections* of the device) and under *Monitoring*. It is always the same dialog: choose device or host, then value and condition. Values another sensor already watches are not offered again (also not through the hypervisor when the Linux script delivers the same value). Examples:

- "toner cyan less than or equal 10 %"
- "usage /volume1 greater than or equal 85 %"
- "temperature drive 2 greater than 50 °C"
- "port 10 (uplink) connected"

**Proxmox nodes:** a node that is also in the inventory (same name, e.g. `pve2` or `pve2.firma.local`) has one common list - whether opened from the device or from the host under Virtualization: "Node pve2 online" from Proxmox and, if the Linux script runs there, every temperature, CPU, RAM, drives and services from the script. What both deliver (CPU, RAM, the highest temperature) is listed only once. Under Virtualization the list is grouped by node. Likewise a server with a management chip (Redfish) shows its hardware values and a Proxmox Backup Server its datastores and backups at the device.

When editing, an existing sensor can be switched to any other value of this list, for example from "Temperature pve2" to "Temperature: NVMe nvme0 Sensor 2". The name follows ("pve2: Temperature: NVMe nvme0 Sensor 2") - unless it is changed by hand in the same dialog.

The kind **SNMP value (OID)** reads any SNMP value (e.g. runtime left of a UPS) and compares with less, greater, equal or "contains text".

In the monitor list the column **Now** shows the value right away: number and unit, a small bar for percentages, "used of total" for storage and RAM, and the alarm limit ("alarm from 90 %"). Close to the limit the value turns yellow, at the alarm red. **All-clear with a margin:** a sensor in alarm because of a limit only reports "fine" again once the value has clearly left the limit - by 2 °C for temperatures, by 2 points for percentages (alarm from 86 °C → all-clear below 84 °C). So a sensor swinging around its limit does not send alarm and all-clear every 5 minutes. When a NAS delivers a table only halfway (busy, late answer), the missing disks and volumes stay with their last values for up to two polls - a "not found" alarm only comes once they are really gone. Nodes and VMs show their state with CPU and RAM, network drives the free space.

## Network drives (SMB)

![Network drive](img/smb-en.png)

The kind **Network drive (SMB)** really signs in to a share - not just to the open port. So you also notice when the password expired, the rights changed or a folder is missing.

1. Create an account of its own with **read rights** on the share (in AD e.g. `COMPANY\monitor`, on a NAS a local user).
2. *Add monitor* → kind **Network drive (SMB)**. Just paste the path, e.g. `\\fs01\Department\Projects` - server, share and folder are taken from it.
3. Enter user, domain (empty for NAS accounts) and password. Optional: warn below … % or … GB free.

The check runs over SMB 2/3: sign in, read the share (or the folder or file), ask for the free space. WhatsOnMyNet writes nothing to the share. The detail page shows the free space; reports have the section *Network drives* for it.

## Proxmox VE and Backup Server

![Proxmox](img/proxmox-en.png)

WhatsOnMyNet reads Proxmox VE and the Proxmox Backup Server through their built-in interface (API). Nothing is installed on Proxmox. WhatsOnMyNet gets a user of its own there that may **only read**, and a key for it (API token). The dialog *Connect → Proxmox VE* (tab *Connections* of the node or *Inventory → Virtualisation and backup*) shows the same steps, with a button to copy.

**Cluster:** entering one node is enough. WhatsOnMyNet asks the cluster which nodes there are, at which address they are reachable and which certificate they have (again every 6 hours). If the entered node does not answer, the next node is asked - with the same token (it is valid in the whole cluster) and only after its certificate has been checked. The virtualisation page then shows "read through node pve2". The Proxmox Backup Server knows no cluster: each one is entered on its own.

**What the script reports is shown under Virtualization too:** if a node, a VM or a container runs the Linux or Windows script, WhatsOnMyNet joins both - the interface of the hypervisor and the script of the system. They are matched by name as for the temperatures (node or guest `fileserver` ↔ machine `fileserver` or `fileserver.firma.local`).

- **At the node**, next to "online" and CPU/RAM, you see what needs a look: pending updates (red with security updates), *restart needed*, failed services, a storage pool not fine, a drive 90 % full or more, a disk with a warning, own checks not OK - or *Script: all fine*. **Everything from the script** unfolds the whole system view, as in the inventory; the node's name leads to the device.
- **VMs and containers** with the script have a small computer icon and lead to the inventory with a click; a dot means "needs a look". Below, only the guests whose script reports something are listed - the others stay quiet.
- **In the overview**, the row of the host shows the most important things with names: *Service failed: fileserver*, *Storage/disk: …*, *Security updates: pve01*, *Restart needed: …*, *Script silent: …*. So the *Problems* filter finds such hosts as well.
- A script that has not reported for 15 minutes is shown as "not reporting"; after a day without a report it drops out of the view.

**Temperatures of the nodes:** the Proxmox interface knows no temperatures. If a node also runs the Linux script (see *Windows and Linux machines by script*), its highest temperature is shown at the node on the virtualisation page. A sensor for it: at the Proxmox host or at the device **Add sensor** → *Temperature: the highest of all sensors* (alarm from 85 °C, can be changed; single sensors with the chip's warning limit); single sensors (CPU, NVMe …) are in the same list under "Node pve1". They are matched by name: node `pve1` ↔ machine `pve1` or `pve1.firma.local`.

### Step 1: prepare Proxmox (once)

**With commands (recommended) - Proxmox VE**

1. In Proxmox click a node on the left and open **>_ Shell** at the top. One node is enough - in a cluster it applies to all.
2. Copy these three lines, paste them into the shell and press Enter:

```
pveum user add whatsonmynet@pve --comment "WhatsOnMyNet (read only)"
pveum acl modify / --users whatsonmynet@pve --roles PVEAuditor
pveum user token add whatsonmynet@pve womn --privsep 0
```

3. The output shows a table. The row `value` holds the **secret** (a long string with dashes). Copy and keep it - Proxmox shows it only this once.

**With commands - Proxmox Backup Server**

1. In the Backup Server open *Administration → Shell* on the left.
2. Paste these four lines and press Enter:

```
proxmox-backup-manager user create whatsonmynet@pbs --comment "WhatsOnMyNet (read only)"
proxmox-backup-manager acl update / Audit --auth-id whatsonmynet@pbs
proxmox-backup-manager user generate-token whatsonmynet@pbs womn
proxmox-backup-manager acl update / Audit --auth-id 'whatsonmynet@pbs!womn'
```

3. After the third command `"value"` holds the **secret**. Copy it - it is shown only once.

**By clicking - Proxmox VE**

1. *Datacenter → Permissions → Users* → *Add*: user name `whatsonmynet`, realm *Proxmox VE authentication server*, any password → *Add*.
2. *Datacenter → Permissions* → *Add* → *User Permission*: path `/`, user `whatsonmynet@pve`, role `PVEAuditor` → *Add*.
3. *Datacenter → Permissions → API Tokens* → *Add*: user `whatsonmynet@pve`, token ID **only** `womn` (no @ or !), **untick** *Privilege Separation* → *Add*.
4. Proxmox now shows the *Secret* - only this once. Copy and keep it.

On the Backup Server it works the same under *Configuration → Access Control*: user `whatsonmynet` (realm *Proxmox Backup authentication server*), tab *API Token* with token name `womn`, then under *Permissions* the role `Audit` on the path `/` twice - once for the user `whatsonmynet@pbs`, once for the token `whatsonmynet@pbs!womn`.

### Step 2: enter it in WhatsOnMyNet

1. On the page of the Proxmox node in the inventory, tab *Connections* → **Connect** (or **Add** → *Virtualisation and backup*) → *Proxmox VE* or *Proxmox Backup Server*.
2. Give it a name.
3. Enter the **address** the way you open Proxmox in the browser, e.g. `https://192.168.1.10:8006` (Backup Server: port `8007`).
4. Click **Fetch certificate**. WhatsOnMyNet shows the fingerprint of the Proxmox certificate. Compare it - Proxmox VE: click the node → *System → Certificates* → row `pve-ssl.pem`; Backup Server: *Dashboard* → *Show Fingerprint*. If it matches, **Fingerprint matches - trust**.
5. The **token ID** is already filled in (`whatsonmynet@pve!womn` or `whatsonmynet@pbs!womn`). Paste the copied secret into **Token secret**.
6. **Save and connect.** After a few seconds nodes, storage, VMs and containers and the backups appear.

### Adding sensors

In the detail view **Add sensor** - e.g. "VM 101 running", "storage local-lvm below 85 %" or "last backup older than 26 hours". Every sensor is a monitor with history and notification.

### Failed tasks

Failed tasks (backup, verify, prune, package lists …) are shown with a plain name and below it the error lines from the Proxmox task log - so one sees *why* something went wrong. Backups, verifications and syncs count as a fault (red), upkeep tasks like pruning or package lists as a note (yellow). When updating the package lists fails only because of a third-party repository (e.g. Webmin), it is just a note and not counted as an error; when an official Proxmox or Debian repository fails, it still alarms.

### If something does not work

- **"tokenid: value does not match the regex pattern" in Proxmox**: when adding the token enter only `womn` - without user, @ and !.
- **"sign-in refused (401)"**: token ID or secret are wrong. Delete the token in Proxmox, add it again and enter the new secret.
- **Notice "The token lacks read rights"**: usually *Privilege Separation* stayed ticked on the token. The notice shows two commands - paste them into the Proxmox shell, Enter, then **Query now**.
- **"certificate changed"**: Proxmox got a new certificate. *Edit* → **Fetch certificate** → confirm. From Proxmox VE 9.3 on the cluster renews its own certificate authority by itself (and `pvecm ca rotate` replaces it) - if you stored it, fetch it once more afterwards.

### Many hosts at a glance

From two connections on, the list of a tile in the *Inventory* (say *Virtualisation and backup*) shows the situation in numbers at the top: hosts with problems, nodes online, running VMs, full storage, backup problems. Below there is **one line per host** with the key values and what is wrong. Hosts with problems come first. A click on the line unfolds the details (the browser remembers that until the tab is closed).

The **search** finds hosts, nodes, VMs (name or ID), datastores and backup groups. The buttons filter by *Problems* or by kind (Proxmox VE, Backup Server …).

## More hypervisors: VMware, XCP-ng, Hyper-V, Nutanix, oVirt, KVM

Under **Add** → *Virtualisation and backup* (or on the page of the host, tab *Connections* → **Connect**) further hypervisors are offered beside Proxmox. All appear the same way: hosts with CPU and RAM, storage, VMs - and sensors can be added from everything ("host online", "CPU esx01", "storage vsan", "VM dc01 running"). It only reads.

**Asked through their interface** - an account that may only read is enough; enter the address, **Fetch certificate**, compare the fingerprint, enter the account:

| Hypervisor | Account with read rights | Address |
|---|---|---|
| **VMware ESXi / vCenter** | user with role *Read-only*, given at the top of the inventory, "propagate to children" | vCenter or ESXi, e.g. `https://vcenter.firma.local` |
| **XCP-ng / XenServer** | with AD: role *read-only*; without AD there is only `root` | pool master, e.g. `https://xcp01.firma.local` |
| **Nutanix AHV** | Prism user with role *Viewer* | Prism with port, e.g. `https://prism.firma.local:9440` |
| **oVirt / RHV / OLVM** | `whatsonmynet@internal` with role *ReadOnlyAdmin* (commands are in the dialog) | engine, e.g. `https://engine.firma.local` |

**Hyper-V and KVM/libvirt report on their own.** Neither has an interface to ask. Instead a small script on the host sends load, volumes or storage pools and VMs every 5 minutes. It only reads and needs no open port on the host.

1. *Add host* → **Microsoft Hyper-V** or **KVM / libvirt**, give a name, save.
2. The dialog shows the script with a key of its own (only this once) - **Download script**.
3. Run it once, it sets itself up. **Hyper-V** as administrator: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\womn-hyperv.ps1` (scheduled task *WhatsOnMyNet-HyperV*, every 5 minutes as SYSTEM). In a cluster on every node - all nodes land in the same entry.
   **KVM:** `sh womn-libvirt.sh` as root or as a user of the group `libvirt` (cron entry, every 5 minutes) - otherwise `virsh` may not see the VMs of the system. It needs `virsh`, `awk` and `curl`; it reads with `virsh -r`.
   Removing again: the **uninstall script** from the dialog or *Settings → Machine scripts* - it also removes the setup of version 0.6.0.
4. After a few seconds the host appears. If it does not report for more than 15 minutes it counts as offline - a sensor "host online" then raises the alarm.

If the key is lost or should be renewed: **New script** - the old one stops working then.

The script trusts the key of the certificate of WhatsOnMyNet (built in) and the keys WhatsOnMyNet named in its last answer (see above: changing the certificate). So no certificate authority has to be installed on the machines, also with an own certificate. A Windows script made with an uploaded certificate also trusts what Windows trusts (e.g. the company CA by group policy). Scripts before 0.63 made with an uploaded certificate checked only against the certificate authorities of the machine. When WhatsOnMyNet renews its certificate (30 days before it expires, after a new IP address or `WOMN_BASE_URL`), the key stays the same and the scripts go on reporting. Exception: Windows scripts made with versions up to 0.10.1 only know the certificate itself - create them once more. Scan agents with `WOMN_AGENT_CA` take over a renewal with the same key by themselves from 0.63 on (before, they needed the new value from *Settings → Scan agents*).

## Network controllers: UniFi, Omada, MikroTik

Under **Add** → *Network and firewall* WhatsOnMyNet reads the widespread network systems - with an account that may **only read**; enter the address, **Fetch certificate**, compare the fingerprint, enter the account. The dialog shows the steps for each system.

| System | Account | Address |
|---|---|---|
| **UniFi Network** - UniFi OS consoles (UDM, UCG, Cloud Key Gen2+) or the installed Network app | local account (without two-factor) with role *View only*/*Site Viewer* | console, or `https://server:8443` |
| **TP-Link Omada** - software controller, OC200/OC300 | account with role *Viewer* | usually `https://server:8043` |
| **MikroTik RouterOS 7** - every router/switch on its own | user in a group with `read,api,rest-api` | router with service *www-ssl* |

The page shows all access points, switches and gateways of each controller with model, IP, firmware (with "Update" when a new one is ready), clients and state.

**Matched with the inventory:** every device that is in the inventory by its MAC address gets model, serial number, firmware, manufacturer and the right **type** from the controller - by the same rules as for SNMP (empty or still device-reported details are filled or kept current, your own different entries stay, an exchange is recognised). Devices that are not in the inventory yet carry the note *not in the inventory* - adopt them by scan.

**Sensors:** "AP hall online", "Clients on AP hall", "CPU …", "RAM …", "Clients in total" and "Devices with firmware update".

The **scan** now also recognises these devices better by their model names: UniFi (USW = switch, UAP/U6/U7 = access point, UDM/UCG/USG = gateway, Network app = server), Omada (EAP = access point, ER = gateway, OC200/OC300 = controller), MikroTik (CRS = switch, cAP/wAP = access point) and Aruba Instant On.

## FRITZ!Box: internet line

WhatsOnMyNet reads from a FRITZ!Box whether the internet connection is up and since when, how fast the line is, how much runs over it right now and which public IP address it has. This works over UPnP, without a password and read-only.

1. In the FRITZ!Box, under *Home Network → Network → Network Settings*, switch on **Transmit status information over UPnP** (if you do not see it: advanced view or "additional settings"). Allowing programs to open ports by themselves is not needed.
2. In WhatsOnMyNet open the device and tick **Watch the internet line** in the panel *Internet line*. If the box does not answer, it says there what the reason may be.

It is read every minute over port 49000. Two sensors are created right away (when new devices are watched by themselves):

- **Internet connection**: alarm after three failures, about three minutes. The short disconnection some providers make at night sets off nothing.
- **Download speed**: alarm when the line is negotiated slower than 80 % of the value when you switched it on.

*Add sensor* also offers upload speed, load in both directions and *Public IP address stays …* for lines with a fixed address.

- **When the internet is down, mails or Telegram messages sent over the internet arrive only once it is back.** To know at once, also use a channel in your own network (own mail server, Gotify, Home Assistant).
- The speed is what the box has negotiated with the other end, not a speed test. Behind another modem or router it may be the speed of the network port.
- With DS-Lite there is no public IPv4 address of its own.
- Repeaters, and a FRITZ!Box that only serves as a WiFi access point, have no internet connection of their own.
- Unticking *Watch the internet line* deletes its sensors with their history, and a user entered here too.

### More values with a FRITZ!Box user

Optional. With a user of the FRITZ!Box its interface TR-064 also gives:

- **DSL**: noise margin and attenuation in both directions and what the line could do. A small noise margin (below about 5 dB) means the connection breaks more easily. Cable and fibre have no such values.
- **FRITZ!OS**: whether an update is waiting.
- **Port forwards**: which ports lead from the internet to which device, also those opened by devices themselves. When one is added, or a port suddenly leads somewhere else, a message goes to the default channels within about 15 minutes - also when you set it up yourself. At the first reading all that exist count as known. A forward that was open in the last 30 days is not reported again (a games console often opens its port anew every day). The message can be switched off on the device under *Port forwards from the internet*. **Limits:** permissions for IPv6 only are not listed by the FRITZ!Box this way; an "exposed host" and VPN may be missing. What counts is always *Internet → Permit Access* in the FRITZ!Box.
- **Access to the box from the internet**: whether the web interface of the FRITZ!Box itself can be reached from outside (*Internet → Permit Access → FRITZ!Box Services*), and on which port. If so, there is a message - here already at the first reading, in case someone forgot to switch it off. A MyFRITZ! account alone opens nothing.
- **Events**: new entries of *System → Events* go into the *messages* every 15 minutes, like syslog, with the time of the box in front. What is in the log already when you set it up is not taken over. Refused sign-ins at the box are warnings; the ready-made event rule *FRITZ!Box: refused sign-in* is for them. WhatsOnMyNet's own sign-ins are left out; when the same user signs in from another address, that shows. The log also tells when which device joins and leaves the WiFi - if you do not want that, switch it off in the same dialog, or take only notices and worse from this sender.
- **Devices signed in**: name, address, LAN or WiFi, guest access and whether the device is in the inventory. Devices of the inventory without a host name get the one from the FRITZ!Box; existing ones stay as they are. They are compared by MAC address. A repeater has several: when the IP address fits and both MAC addresses look like the same device, it says "another interface", and the device keeps the second one as a further MAC address. "Same IP, other MAC" is only a hint - another device may have the address by now.

1. In the FRITZ!Box, under *System → FRITZ!Box Users*, create a user of its own, e.g. `whatsonmynet`, with the permission **FRITZ!Box Settings** and no other, without access from the internet.
2. Under *Home Network → Network → Network Settings* switch on **Allow access for applications**.
3. In WhatsOnMyNet, on the device, choose **Edit → Access data → FRITZ!Box user** (administrators only). Saving checks the sign-in.

It is read every 15 minutes. Sensors for *DSL: noise margin download* and *FRITZ!OS update* are created right away, more with *Add sensor*.

**Security:** the permission "FRITZ!Box Settings" also allows changes in the FRITZ!Box, there is no read-only one. WhatsOnMyNet only asks for values. The password is stored encrypted in the database and is not sent itself when signing in (digest). The connection uses TLS (port 49443), and WhatsOnMyNet remembers the certificate of the box: if it shows another one, nothing is sent any more until an administrator saves the access again. If the box refuses the sign-in, WhatsOnMyNet asks again only after six hours, so that the box does not lock.

## Firewall: OPNsense and pfSense

In small networks the firewall is the point everything hangs on: internet line and VPN to branches, data centre and field staff. Under **Add** → *Network and firewall* → *OPNsense* or *pfSense* WhatsOnMyNet reads its own interface - **with GET only**, nothing is changed, no check and no update is started.

- **Internet lines (gateways):** state (online, down, packet loss, high latency, off by hand), latency and loss as the firewall measures them itself. The limits for "packet loss" and "high latency" are set in the firewall (in OPNsense *System → Gateways*).
- **VPN tunnels:** IPsec (connected or not), WireGuard (connected while the last handshake is at most 5 minutes old) and OpenVPN (client connected; server running, with the number of dial-ins).
- **Firmware:** the version; on OPNsense also whether updates or a new version are waiting (and whether they need a reboot). This is the result of the firewall's own last check - if it has never looked for updates, the sensor says exactly that instead of reporting "up to date".

| System | What it needs | Account |
|---|---|---|
| **OPNsense** (current versions) | nothing, the REST API is built in | a user of its own with an API key; privileges *Status: IPsec*, *Status: OpenVPN*, *VPN: WireGuard: Status*, *System: Gateways*, for the updates *System: Firmware*, for the port forwards (from 26.1 on) *Firewall: NAT: Destination NAT*. Enter the key as user, the secret as password |
| **pfSense** (the versions the package supports - as of 12/2026 CE 2.8.1 to 2.9.2, Plus 25.11.1 to 26.07.2) | the package **pfSense-pkg-RESTAPI** v2 from pfrest.org | a user of its own with only these privileges: `api-v2-status-gateways-get`, `api-v2-status-ipsec-sas-get`, `api-v2-status-wireguard-peers-get`, `api-v2-status-openvpn-servers-get`, `api-v2-status-openvpn-clients-get`, `api-v2-system-version-get`, `api-v2-firewall-nat-port-forwards-get` |

**Port forwards:** the connection of the firewall also shows its port forwards (NAT) with interface, port, target and source. WhatsOnMyNet reports a new or changed one to the default channels; this can be switched off right below the list. At the first reading all that exist count as known, and what was active in the last 30 days is not reported again. Rules of your own without NAT (e.g. for IPv6) and changes to the content of an alias are not included. OPNsense before 26.1 has no interface for this.

**Important about OPNsense:** OPNsense grants privileges per page; there are no pure read privileges. With *System: Gateways* the key could also change gateways, with *System: Firmware* also start updates and a reboot, with *Firewall: NAT: Destination NAT* change port forwards, the status privileges allow e.g. disconnecting a tunnel. WhatsOnMyNet sends GET requests only (a test makes sure of it), the key is stored encrypted and only goes to the address entered, with a confirmed certificate. If you do not want to grant a privilege, leave it out: the rest is read anyway, and the page says which privileges are missing.

**pfSense:** Without the REST API package pfSense has no interface to read from. It shows no pending updates; IPsec tunnels only appear while they are established (a sensor on a tunnel reports "not found" when it is gone). The configuration of the tunnels is deliberately not read, as it holds the pre-shared keys; the pre-shared key of a WireGuard peer that the status query delivers along is dropped by WhatsOnMyNet at once, too.

**Sensors:** "Line WAN" (state), "Latency WAN" (alarm from 150 ms), "Packet loss WAN" (from 10 %), "VPN Branch North" and "Firmware updates". When the firewall is watched automatically, all lines, the updates and the tunnels connected right now get a sensor - a tunnel that is disconnected on purpose (e.g. the WireGuard peer of a laptop) does not.

## Server hardware: iDRAC, iLO, XClarity, Supermicro (Redfish)

Fans, power supplies, temperatures, RAID controllers and the drives behind them are usually unknown to the operating system. The management chip of the server knows them, even while the server is switched off. All current chips speak the standard **Redfish**: Dell iDRAC, HPE iLO, Lenovo XClarity Controller, Supermicro, Fujitsu iRMC, Cisco CIMC.

1. Add an account of its own in the management chip that may **only read**: iDRAC role *Read Only*, iLO only the right *Login*, XClarity role *ReadOnly*, Supermicro role *User*.
2. On the page of the server, tab *Connections* → **Connect** → *Server hardware* (or **Add** → *Server hardware*): the address of the chip (not of the server), **Fetch certificate** and confirm the fingerprint, user and password.

Shown are:
- overall health and power state, consumption
- model, serial number (at Dell the service tag), BIOS, processors, memory, firmware of the chip
- fans, temperatures with warning limit, power supplies
- RAID controllers, volumes and drives, with life left and predicted failure

Whatever is not fine is listed at the top. WhatsOnMyNet matches the server to **its device in the inventory** by the MAC addresses of its network cards or by the serial number. Its page then shows the *Server hardware* area, and manufacturer, model and serial number are taken over.

Sensors (*Add sensor*): overall health, server switched on, every fan, temperature, power supply, drive (also life left), volume, and power consumption. It is asked every 5 minutes like Proxmox, read only.

## Cloud: AWS, Azure, Google Cloud

WhatsOnMyNet watches what runs in the cloud through the API of the provider - with an account that may **only read**, every 5 minutes. Nothing is installed or changed there. **Add** → *Cloud and services*; the dialog shows the steps for each provider.

![Cloud](img/cloud-en.png)

**What is read:**

| | AWS | Azure | Google Cloud |
|---|---|---|---|
| VMs: running, CPU | EC2 | Virtual machines | Compute Engine |
| Provider check | status checks (system and instance), scheduled maintenance | Resource Health | repair after a host failure |
| Databases: available, CPU, storage | RDS (Aurora without storage - it grows by itself) | Azure SQL, PostgreSQL and MySQL flexible server | Cloud SQL |
| Load balancers | target groups: healthy and unhealthy targets | through Resource Health | – |
| Alarms | CloudWatch alarms in state ALARM | fired Azure Monitor alerts | – |
| Costs (if wanted) | Cost Explorer (0.01 USD per request, twice a day) | Cost Management (free) | – (only through a BigQuery export) |

**Rights:**
- **AWS:** an IAM user with an inline policy that allows only the read actions needed (the dialog shows it for copying), and an access key.
- **Azure:** an app registration with a client secret and the role **Reader** on the subscription. The secret expires - WhatsOnMyNet says so plainly when it has.
- **Google Cloud:** a service account with the roles *Compute Viewer*, *Monitoring Viewer* and *Cloud SQL Viewer* and a JSON key.

If the account lacks a right, WhatsOnMyNet reads the rest and names exactly which right is missing. Services not switched on in the account (e.g. Cloud SQL) only show as a note.

**Security:** the secret is stored encrypted and never goes to the browser. WhatsOnMyNet sends it only to the fixed addresses of the provider (e.g. `*.amazonaws.com`, `management.azure.com`, `*.googleapis.com`) and checks the certificate - links to other addresses are refused too. Without a cloud account entered, none of this goes to the internet.

**Sensors:** "VM … running", "Provider check: …", "CPU …", "Database … available", CPU and storage of the database, "Load balancer …: unhealthy targets", "Alarms of the provider", "Unhealthy resources" and "Costs this month" (limit at first: last month + 20 %). A VM or database that does not run has no values - that is no alarm; whether it should run, its own sensor says. With *Watch new devices by themselves* a new account gets sensors for the alarms, the checks of the VMs, the databases and the load balancers right away.

## Veeam Backup & Replication

From version 12 on WhatsOnMyNet reads through the REST API (port 9419) - with Veeam 13 in its current revision 1.3, with Veeam 12 in revision 1.1, all by itself - the **jobs** with last result, last and next run, and the **repositories** with their space - under **Add** → *Virtualisation and backup* → *Veeam Backup & Replication* (or on the page of the Veeam server, tab *Connections*).

1. In Veeam under *Users and roles* create an account of its own with the role **Veeam Backup Viewer** - it may only read.
2. Enter the address with port (e.g. `https://vbr01.company.local:9419`), **Fetch certificate** and confirm the fingerprint, user and password.

Sensors: *Veeam job …* (alarm on **error or warning** in the last run; disabled jobs stay quiet), *Last run …* (alarm when a scheduled job has not run for more than 26 hours), *Repository …* (from 85 % full) and *Veeam jobs with error or warning* (all together).

## Storage pools: ZFS, Ceph, software RAID, Storage Spaces, TrueNAS

What is more than a disk, WhatsOnMyNet shows the same way everywhere: **state** (ONLINE, DEGRADED, HEALTH_WARN …) with the reason, **usage**, **failed members** (disks, OSDs) and for ZFS the **last scrub** with the errors it found. Read only.

- **Proxmox VE:** the ZFS pools of every node and - if there is one - the Ceph cluster, through the same connection and token (privilege `Sys.Audit`). Hosts added from now on get sensors for the state right away.
- **Linux machines with the script:** ZFS pools (`zpool`, root not needed) and software RAID (`/proc/mdstat`: degraded, failed disk, resync).
- **Windows machines with the script:** Storage Spaces - pools, their virtual disks and disks that are not healthy.
- **TrueNAS** (25.04 or newer): **Add** → *Virtualisation and backup* → *TrueNAS*. Create a user of its own with the role **Read-Only Administrator**, create an **API key** for it, enter the address and confirm the certificate. WhatsOnMyNet reads the pools, the open **alerts** of TrueNAS and the **replications** - through the WebSocket API (the old REST API is gone from TrueNAS 26).
- **Ceph without Proxmox:** *Add host* → *Ceph*, through the Ceph dashboard (mostly port 8443) with a dashboard user of the role **read-only**: health with the messages of Ceph, OSDs, usage, PGs.

Sensors: *State …* (alarm as soon as a pool is not fine - also when the last scrub found errors), *Usage …* (ZFS from 80 %, as ZFS gets slow above it; Ceph from 75 %), *Days since the last scrub …* (from 35 days) and *Failed disks/OSDs …*. For TrueNAS also *Open/Critical alerts* and *Replication …* (alarm on an error).

## Microsoft 365

Under **Add** → *Cloud and services* → *Microsoft 365* WhatsOnMyNet reads through Microsoft Graph the **health of the services** (Exchange Online, Teams, SharePoint …), the **open incidents and advisories** and the **subscriptions** with assigned and free licences.

1. In the Entra admin center create an **app registration**; note application ID and directory ID.
2. Under *API permissions* add the **application permissions** `ServiceHealth.Read.All` and `Organization.Read.All` and **grant admin consent** - both may only read.
3. Create a client secret and enter its **value**. It expires; WhatsOnMyNet says so plainly when it has.

Sensors: *Microsoft 365: service* (alarm on degradation or interruption), *open incidents* (incidents only, no advisories), *Subscription …* (alarm when it runs out or is suspended) and *Free licences …*. Newly connected accounts get sensors for incidents and subscriptions right away.

## Windows and Linux machines by script (without agent)

**What is the script for?** Many values of a machine are known only to its operating system: temperatures of CPU and NVMe, the health of the disks (SMART), services, pending updates. Big servers deliver part of it through their management chip (iDRAC, iLO, XClarity - see *Server hardware*). A mini PC, a self-built server or a Proxmox node in a homelab has nothing like that - here the script fetches this information. For Proxmox: the API delivers nodes, VMs, storage and backups; temperatures, disks, services and updates of the nodes only come with the script.

**The tip in the program:** machines, servers, VMs and hypervisors with Windows or Linux that have no system values yet show the tip "Monitor with script" on the device page; at a Proxmox connection it appears for nodes without the script. It disappears by itself as soon as the device delivers values - through the script or through the server hardware (iDRAC, iLO …). If you deliberately do not want the script for a device, **Do not show again** hides the tip there for good; *More → Monitor with script* still works at any time.

Servers and PCs can be monitored without an agent: a small script on the machine reports **CPU, RAM, drives, uptime and services** every 5 minutes, plus a connected **UPS** (see above).

On top comes what an administrator wants to know about a server. Everything is on the device page in the *System* area, and every value can become a sensor with alarm:

- **Updates and protection:** pending updates (how many important/security), whether a restart is pending, virus protection (Defender or another product registered in the Security Center: active, signatures current) and firewall (Windows: domain/private/public, Linux: ufw or firewalld). The update search runs only every 6 hours and after the report, so that the 5-minute report stays quick. It only searches and never installs anything.
- **Disks:** model, serial number, health, temperature, wear and power-on hours. On Linux this needs `smartctl` and root, otherwise there is only model, serial number and size.
- **Events:** critical entries and errors of the last 24 hours (Windows: system log, Linux: journal), the newest ten with text.
- **Certificates** of the machine (Windows, store "Personal" of the computer), with days until they expire.
- **Hardware:** manufacturer, model, serial number, BIOS, processors, memory modules and network cards. Manufacturer, model and serial number also go into the inventory. On Linux, serial number and memory modules only come as root (`dmidecode`).
- **Temperatures (Linux):** CPU, NVMe, chipset and - depending on the mainboard - further sensors, straight from the kernel (`/sys/class/hwmon`, the same source as `sensors`). Nothing has to be installed, not even lm-sensors, and root is not needed. The warning limit is the one the chip names itself, otherwise 80 °C. Sensors: *Temperature* (one sensor) or *Temperature: the highest* (all together, alarm from 85 °C). If a mainboard sensor is missing, the kernel does not load its driver by itself - `sensors-detect` from lm-sensors finds it and adds it to `/etc/modules`.

Fans, power supplies, further temperatures and RAID controllers are usually unknown to the operating system. They come from the management chip of the server (see *Server hardware* above).

No agent package, nothing downloaded, no open port, no account: the script only sets up itself and a scheduled task (cron) and only sends to WhatsOnMyNet. (On Windows the update search asks the WSUS server or Windows Update, like Windows itself.) On Windows it is a PowerShell script (runs as SYSTEM), on Linux a POSIX sh script (needs `sh`, `awk` and `curl`, root is not needed).

**One script for all machines:** there is one shared script per operating system - the same file on every Windows or Linux machine. It is created under *Settings → Machine scripts* → **Shared script** or right at the device: *Monitoring* → **Add monitor** → **Machine by script (Windows/Linux)**, on the device page with **Monitor** (kind *Machine by script*) or *More* → **Monitor with script**. If there is a shared script for the operating system already, the window says so: then simply run the file you have on the machine. If the file is gone, **Create another shared script** makes a new one - the ones before keep working (the key is kept only as a fingerprint and cannot be shown again).

1. **Download script** (it holds the address and the key - shown only this once).
2. Run it once or roll it out (software distribution, startup script by group policy, Ansible) - it sets itself up:
   - **Windows** as administrator: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\womn-host.ps1` - it puts itself into `C:\ProgramData\WhatsOnMyNet` (readable only for SYSTEM and administrators) and adds the scheduled task *WhatsOnMyNet-Host*.
   - **Linux**: `sh womn-host.sh` - as root into `/usr/local/sbin` with `/etc/cron.d/whatsonmynet-host`, otherwise into `~/.local/bin` with an entry in the own crontab.
3. After a few seconds the device page shows the section **System**. **Add sensor** turns it into monitors with alarms: "Machine reports", "CPU load", "Memory", "Drive C:", "Failed services" or "Service … running".

Each report is matched to its device in the inventory (MAC address, machine name, IP). Because all machines hold the same key, a report reaches a device with a known MAC only when it names that MAC, and it never changes serial number, model or MAC by itself - otherwise any machine with the shared key could take over another device by sending its name. Machines that are not in the inventory yet show up under *Settings → Machine scripts* in *Unknown machines* - nothing is created on its own.

**Hardware swapped:** when a machine gets new hardware under its old name, the MAC address no longer fits and it lands in *Unknown machines*. If there is a device with the same name, the button **Hardware swapped - to <device>** is shown there. The list shows the model, serial number and MAC address the machine reports. One click (with a question first) replaces the MAC address and serial number of the old hardware at the device with the reported ones (the old ones stay in the history); from then on only a report with that MAC reaches the device. Sensors, history and settings stay, and there is nothing to do on the machine. A device is not suggested while its script still reports - then the old machine still runs (a cloned or a second machine with the same name).

**Exception - a script of its own for one device:** a notebook that reports the MAC address of changing docking stations is not recognised for sure by the shared script. For it the same window has a key of its own under *Exception: a script only for this machine*. Such a script may also change serial number, model and MAC address of its device. Scripts of their own from before keep working.

**Failed services:** Windows - services that start automatically and stopped with an error code (trigger-start services that stopped normally do not count); Linux - systemd services in the state *failed*.

**New version of the script - it updates itself:** when an update of WhatsOnMyNet brings a new version of the script, WhatsOnMyNet names it in the answer to the next report. The script then fetches it by itself - from the same address, with its own key and the same certificate check as its reports. Only over HTTPS (over plain HTTP anyone on the way could name a fingerprint of their own). It checks the fingerprint (SHA-256) and the version number, puts in the address, key and certificate of its own copy (the downloaded template holds no key) and replaces itself. From the next run on the new version runs; scheduled task or cron entry, key and settings stay. If something goes wrong, the old copy stays and the next run tries again; the result goes with the next report (`womn-host-update.json` next to the Windows script, `update.json` in the cache folder of the Linux script).

- On by default; switch it off under *Settings → Machine scripts* → *Scripts update themselves*. Then you roll out new versions yourself, as before.
- **Needed once:** scripts from before 0.59 do not know this yet. They have to be rolled out one last time; never again after that. The overview reports *Machines with an older script*, and *Settings → Machine scripts* lists them under *Older scripts* - with the reason (roll out once more, update failed, updates itself shortly).
- Hyper-V and KVM scripts do not update themselves.
- Startup script by group policy: it copies the rolled-out file back on every start, which then updates itself again. Better set up the scheduled task once (software distribution with a detection rule on the registry value, see below) or keep the file in the startup script current.
- Only the copy that was set up is replaced (`C:\ProgramData\WhatsOnMyNet`, `/usr/local/sbin` or `~/.local/bin`). If another one runs, the list says *not updated for over an hour*.
- The check is the same as for plugins: pinned certificate plus fingerprint. It is not a cryptographic signature - whoever controls WhatsOnMyNet itself could hand out another script too.

**Script block logging (event 4104):** the Windows script reads network cards, disks, Defender and firewall straight from WMI and loads no PowerShell modules for it. With script block logging on, a run therefore leaves only a few entries of level *Verbose* with the path `C:\ProgramData\WhatsOnMyNet\womn-host.ps1` - no warnings. The script also contains none of the words PowerShell rates as suspicious (such as embedded C# code with `Add-Type`, or `Bypass`): it checks the pinned certificate in PowerShell itself, the scheduled task runs under *RemoteSigned* and without progress bar. No "System error" (event 4100) either: the script takes the first entries of a list by index instead of `Select-Object -First`, which Windows PowerShell logs as system error when it stops the query. Older scripts caused warnings 4104 on every run - before 0.33 some 70 without a path, up to 0.33.2 one with the path of the script; a newly rolled out script makes them go away.

**For software distribution and inventory:** which script version runs on a computer is in the registry - so every inventory or distribution tool finds it (PDQ Inventory, Intune, SCCM/MECM, own solutions):

| | Windows script | Hyper-V script |
|---|---|---|
| Key | `HKEY_LOCAL_MACHINE\SOFTWARE\WhatsOnMyNet` | `HKEY_LOCAL_MACHINE\SOFTWARE\WhatsOnMyNet` |
| Value | `HostScript` | `HyperVScript` |
| Type | string (REG_SZ) | string (REG_SZ) |
| Data | version, e.g. `0.42.0` | version, e.g. `0.42.0` |

The value is written when the script is set up (the first run as administrator); the uninstall script removes it again - the key only when nothing else is left in it. If the value is missing or the version is lower than the one WhatsOnMyNet hands out now (shown in the window where the script is downloaded), an older script runs there: before 0.59 roll it out once more, from 0.59 on it fetches the new version by itself (the value follows on the next run). Computers with a script from before 0.42 do not have the value yet. To query by hand:

```
reg query "HKLM\SOFTWARE\WhatsOnMyNet" /v HostScript
(Get-ItemProperty 'HKLM:\SOFTWARE\WhatsOnMyNet' -ErrorAction SilentlyContinue).HostScript
```

As detection rule (Intune, SCCM): registry, key and value as above, comparison *version greater than or equal to* the current script version.

**Version and refused reports:** every Windows script carries a version number: in the first line, in the registry under `HKLM\SOFTWARE\WhatsOnMyNet` (value `HostScript`, `HyperVScript` for the Hyper-V script) and in the report. The device page shows it under *System* and marks an older script as *outdated*; in software distribution, filter on the registry value. The number only changes when the script itself changes - not with every update of WhatsOnMyNet. When WhatsOnMyNet refuses a report (key no longer valid, device deleted) or cannot be reached, the answer is in `C:\ProgramData\WhatsOnMyNet\womn-host-send.json` (time, status, message) and the scheduled task ends with result 2 - with no entry in the PowerShell log. Scripts before 0.42 wrote a warning 4100 for it on every run.

**Removing again:** every script comes with an **uninstall script** (in the script dialog under *Remove again* and under *Settings → Machine scripts*). It removes the scheduled task or cron entry and the script - run or distribute it the same way. Afterwards the machine is as before. Deleting or recreating a script under *Settings → Machine scripts* locks the old key; for the script of a single machine its last report goes as well.

**No longer reporting:** when the script of a machine has not reported for a day (removed, or the machine is gone), the machine is no longer offered for new sensors. Its device page shows *The script no longer reports* with **Monitor with script** and **Remove script data**. The latter deletes the last report and the key of the machine - afterwards the tip *Monitor by script* is back. Existing sensors on these values stay and then report "script data removed" until you delete them.

If a machine does not report for 15 minutes it counts as offline - the sensor "Machine reports" then raises the alarm.

### Own checks

What WhatsOnMyNet does not know by itself - a licence server, a queue, a backup log, a line-of-business application - an **own small script** on the machine checks. On every report the machine script runs all scripts in the *checks* folder and sends their result along. Each prints one or more lines in the well-known format of Checkmk ("local checks"):

```
<status> <name> <value or -> <text>
0 Backup_NAS count=12 last backup 2 hours ago
2 Licence_server - lic01 not reachable
```

Status `0` = OK, `1` = warning, `2` = critical, `3` = unknown. The name has no spaces; the value is `-` or e.g. `count=12` (it shows in the history).

- **Linux:** `/etc/whatsonmynet/checks/` (script runs as root) or `~/.config/whatsonmynet/checks/` (other user). Every executable file is started.
- **Windows:** `C:\ProgramData\WhatsOnMyNet\checks\` - `.ps1`, `.cmd` and `.bat`.

**Security:** the check scripts run with the rights of the machine script (on Windows as SYSTEM). So it only starts files **nobody else can change**: folder and files belong to root or the user (Windows: SYSTEM, Administrators or TrustedInstaller), are not writable for group and others and are no link. Unsafe files do not run and show as *unknown* with the reason. Every check has at most 30 seconds, at most 50 run.

On the device page the checks are under *Own checks*; as the sensor *Own check …* everything but OK alarms (warning and unknown too). New machines get the sensors right away. For this, roll out the machine script of this version once again.

### Plugins for the host script

A **plugin** is a small script you write in WhatsOnMyNet and that the host script runs with every report - like the own checks, but kept in one place, with a version and with the machines it is for. So every administrator keeps his own checks: for all machines together or for single systems.

1. *Settings → Plugins → New plugin*: name, description, system (**Windows** = PowerShell, **Linux** = sh), and the code. "Insert example" gives a ready example (age of the newest backup).
2. **For whom?** *All machines of this system* - or only some: **tags** from the inventory (e.g. `dateiserver` - also for machines that get the tag later), **locations** or single **devices**.
3. **Save** and **Download**. The file (e.g. `womn-plugin-3-backup-age.ps1`) goes into the plugins folder - by software distribution, GPO, Ansible or by hand:
   - Windows: `C:\ProgramData\WhatsOnMyNet\plugins\`
   - Linux: `/etc/whatsonmynet/plugins/` (script as root) or `~/.config/whatsonmynet/plugins/`
4. From the report after next on (at most 10 minutes) the values come in.

![Plugins](img/plugins-en.png)

**What a plugin prints:** lines `Name: value unit` - e.g. `Backup age: 26 h`, `Open tickets: 12`, `Free space: 1.5 GB` (point or comma) - or lines in the check format as for the own checks (`0 Backup count=12 text`, status 0 to 3). Other lines are passed over. On the device page the values are under *Own checks*; as sensor *Value …* each gets an alarm limit of its own (e.g. "greater or equal 30 h"), lines in the check format alarm as usual as *Own check …*.

**Only exactly this file runs.** In its answer to every report, WhatsOnMyNet tells the host script which plugins this machine may run - with version and fingerprint (SHA-256) of the file. The answer comes over the connection the script trusts (pinned certificate). The script runs a plugin only when the file is exactly that one:

- a **changed** file does not run ("changed" - download the file again),
- an **old version** does not run ("outdated" - replace the file after saving a new version),
- a plugin **for other machines** or one **switched off** does not run ("not for here"),
- a file without the header of WhatsOnMyNet does not run ("no plugin").
- if the file of an earlier version is still in the folder after a plugin was renamed, the current one counts; the old one is shown as "old file" and can be deleted.

A new version comes only when the file changes (code, name, system). Who gets the plugin, the description, how often it runs or the time limit can change without handing it out again.

**How often it runs:** by default with every report (every 5 minutes). For slow queries (backup catalogues, licence servers, big folders) choose less often under **Runs** - every 10 minutes up to once a day. In between the machine keeps reporting the last result (the device page says "runs every 60 min - last run 12 min ago"), so sensors and history have no gaps. The kept result is only for exactly this file; a changed file does not run at all, as always.

**A run stays short:** all plugins of one run together have at most 3 minutes. Whatever would come after that runs next time ("postponed") - the report itself still goes out on time. On Linux a new run does not start while the previous one is still working (on Windows the scheduled task does that anyway). Deleted or switched off, it runs nowhere at once - also where the file still is.

**Overview:** the list shows per plugin on how many of the machines it is meant for it runs ("runs on 3 of 4"); in the plugin, *Where it does not run yet* names the machines without it, with an old version, a changed file or a host script too old. On the device page, *Plugins* lists all plugins for this machine with their state and what to do.

**Security:** plugins run with the rights of the host script (Windows: SYSTEM). So the same rules as for the own checks apply on top: only administrators or root may change folder and file, no link; a time limit per plugin (5 to 120 seconds), at most 50. Only administrators may add, change and download plugins; every change and every download is in the audit log. The host script still loads nothing by itself - you bring the file. Plugins need the host script from version 0.56.0 (Windows and Linux) - roll it out once again; an older one shows "script too old" on the device page. From 0.56.0 the Linux script reports its version too (first line and report), and the device page marks an older one as *outdated*.

## Prometheus and Grafana

If you already run Prometheus and Grafana, you can bring the state of all monitors and sensors there: *Settings → Prometheus & Grafana*.

1. **Create key.** It is shown only once; only its fingerprint is stored. Without a key `/metrics` does not exist at all. A key may only read the values, nothing else.
2. Take over the shown **prometheus.yml**, download the **certificate of the server** and give it as `ca_file` - so the certificate check stays on (no `insecure_skip_verify`).
3. In Grafana under *Dashboards → New → Import* upload the **Grafana dashboard** and choose the Prometheus data source: monitors down, availability, response times, sensor values, certificates.

| Value | Meaning |
|---|---|
| `womn_monitor_up` | 1 fine, 0 down (paused and new ones are left out) |
| `womn_monitor_state` | state as a label: up, down, pending, paused |
| `womn_monitor_down_seconds` | seconds since the outage began |
| `womn_monitor_response_seconds` | response time (web, port, ping, databases …) |
| `womn_sensor_value` | value of a sensor, with unit and limit as labels |
| `womn_cert_expiry_timestamp_seconds` | certificate expiry; days: `(womn_cert_expiry_timestamp_seconds - time()) / 86400` |
| `womn_devices`, `womn_events_stored`, `womn_info` | devices, stored messages, version and role |

Every value carries `id`, `name`, `type`, `target` and - where there is one - `device`. With failover Prometheus can ask both; `womn_info` tells which one is master.

## Reports

![Report](img/report-en.png)

Under *Reports* reports go out by e-mail at set times - e.g. the toner levels to the office every Monday at 8:00.

- Content: printers, NAS, switches, network drives; can be limited to locations; optionally only devices that need action.
- **Devices**: all devices of the chosen content - or only chosen ones, e.g. a report of its own for the printer in the front office.
- Printers show the **pages printed** (in total and in the report period, e.g. "in the last 7 days") and - if the printer reports it - how many pages the toner still lasts.
- The mail is **neutral**: no link, no program name - only your sender name, subject (`{week}`, `{date}`), introduction, the devices and your closing.
- "Preview", "Test to me" and "Send now" right in the list; the switch in the *Active* column turns a report on or off without opening it.

## Users and rights

- **Roles**: *Administrator* (everything), *Editor* (scan, adopt, maintain, monitors), *Read only*. Editors only scan private networks (10.x, 172.16-31.x, 192.168.x, 100.64-127.x) and the subnets of the locations; public addresses only administrators. Monitor targets of non-admins: never the WhatsOnMyNet host itself (127.x, ::1) or 169.254.x; otherwise anything, internet addresses too - limited to locations, private addresses only in the subnets of the own locations. SNMP monitors (they send the stored SNMP access data) only to private networks and location subnets. Device addresses entered by non-admins follow the SNMP rule (printers, switches and NAS are asked with the stored access data). Host names in such monitors are resolved and checked again on every check; if a name later points at a forbidden address (DNS rebinding), the monitor reports "target address not allowed".
- **Locations**: editors and viewers can be limited to locations - they then only see and change devices, scans and monitors of these.
- **Active Directory**: sign-in with the Windows account, see the next section.
- **Two-factor sign-in** (*My account*): scan the QR code with an authenticator app, confirm a code together with the current password (other sign-ins of the account are signed out), keep the recovery codes. It can be made mandatory for administrators under *Settings → Users* (section *Sign-in*).

## Sign-in with Active Directory

Staff sign in with their Windows account. AD groups decide which role they get. Local accounts keep working; for the same name the local account wins, so the local admin stays the emergency access.

### Step 1: prepare AD (once)

1. Create a **service account**, e.g. `svc-womn`. It needs no special rights, a normal domain account with a password is enough.
2. Create up to three **groups**, e.g. `WOMN-Admins`, `WOMN-Editors` and `WOMN-Read`, and put the staff into them. Groups in groups count.

### Step 2: enter it in WhatsOnMyNet

1. *Settings → Active Directory*.
2. **Server**: name of the domain controller as it is in the certificate, e.g. `dc01.company.local`. Encryption **LDAPS** (port 636) or **StartTLS** (port 389). Without encryption it does not work.
3. **Certificate**: leave trust on *Fetched certificate* and click **Fetch certificate from DC**. Compare the fingerprint with the certificate on the DC (`certlm.msc` → *Personal* → open the certificate → *Details* → *Thumbprint*) and confirm. If the root CA is missing, WhatsOnMyNet gets it itself (via the AIA address in the certificate or, after confirming, from AD).
4. **Directory**: leave the base DN empty, the test finds it. Enter the service account, e.g. `svc-womn@company.local`, and its password.
5. **Groups**: simply enter the group names, e.g. `WOMN-Admins`. Members of several groups get the highest role; members of none cannot sign in.
6. **Test connection**, best with your own user name. Every step gets ✓ or ✗ with the reason: connection, service account, base DN, groups, user, role and, if you like, the password.
7. When everything is ✓: tick *Allow sign-in through Active Directory* and **Save**.

### If something does not work

- **"The certificate of the DC is not trusted"**: *Fetch certificate from DC* and confirm.
- **"The name in the certificate does not fit"**: enter the name from the certificate as domain controller (fetching shows it). Only if you reach the DC by its IP address: switch *Check the server name in the certificate* off.
- **"Service account: sign-in refused"**: name or password of the service account wrong, or the account is locked.
- **"Group not found"**: check the spelling of the group in AD.
- **"No role"**: the user is in none of the groups entered.

## Scan agent for branch offices

For a branch office a second container runs there as scan agent. Under *Settings → Scan agents* add an agent for the location; put the `.env` shown next to `docker-compose.agent.yml` from the release and start `docker compose -f docker-compose.agent.yml up -d`. The agent opens no port, fetches jobs over HTTPS and reports only addresses of its location.

**SNMP access data of the agent:** when adding or editing, choose what the agent gets for SNMP queries: *None (only "public")* – a new agent starts so –, *Its own* (communities and SNMPv3 users for its location only, stored encrypted and given only to it) or *All of this server*. Agents from versions before 0.57 are on *All of this server* so their scans go on; the list marks them. Better switch to *Its own*: otherwise whoever gets to the branch office machine has the SNMP access of every location.

## Failover: master and standby

![Failover: standby](img/failover-en.png)

A second WhatsOnMyNet (another machine, best on another host or in another room) stands by and takes over when the first one fails.

**Setting up (once):**

1. On the first server (**master**): *Settings → Failover → Make this the master*. A **pairing code** appears (`WOMN1-…`). It is shown only now and gives full access - treat it like a password.
2. On the second server (freshly installed or existing): *Settings → Failover → This server as standby*. Enter the address of the master (e.g. `10.0.10.5` or `womn1.firma.local:8743`) and the code, if you like the time until it takes over (10 minutes by default, 3 to 240) - **Pair**.

When pairing, the standby takes **all data of the master** (devices, monitors, users, channels, settings) and its key (`data/secret.key`) too, so it can read stored passwords. Its previous key is kept as `secret.key.before-standby`. If `WOMN_SECRET` is set on the standby, it must have the same value as on the master. Both servers need the same version.

**In operation:**

- The **master** works as always and does not have to do anything.
- The **standby** asks the master every minute and takes its data every 5 minutes. It checks nothing, scans nothing and sends no alarms. A note shows at the top; nothing can be changed there (please on the master).
- **The standby knows everything the master knows** - the receiving settings too (syslog, TCP, TLS, traps, which event ids are taken, saved searches, event rules) and the **messages of the devices**: it takes new messages every minute - gently, at most 8 seconds of work per minute; from pairing on the older ones too, which takes a while with a large stock (the page shows how much is still to come). When a receiving setting changes on the master, the standby opens or closes its ports right away, not only after a restart. So when it becomes master, receiving goes on just the same. If devices send their messages to both (recommended, else what only goes to the master is missing during a takeover), each message is still there only once. The ports (`WOMN_SYSLOG_PORT` etc.) are in the `docker-compose.yml` of each system - set them on the standby the same as on the master.
- The connection uses HTTPS; the standby checks the fingerprint of the master's certificate from the code. If the key of the certificate stays the same on renewal (always with the self-signed one), nothing needs to be done. A new certificate with a new key is prepared on the master first; the standby learns the key with its next question and takes it over at the switch. If it was switched without preparing: create a new code on the master and pair again.

**Nothing can be changed on the standby** - neither channels, e-mail addresses and webhooks nor settings, users, monitors or devices, also not while it monitors in place of the master: its data come from the master and would be overwritten at the next copy. The pages only show. Allowed are only the controls under *Failover* (unpair, make master, waiting time), light/dark and language of one's own account and the **own HTTPS certificate** under *Settings → HTTPS*: every server has one for its own name, kept in its data folder and never taken over from the master. The pairing stays - the standby checks the key of the master, not the other way round.

**When the master fails:** if it does not answer for longer than the set time, the **standby takes over**. It then checks and alarms itself and reports to all default channels: "Failover: the master … has not answered for 10 min - this server (standby) has taken over monitoring." For longer maintenance on the master, raise the time on the standby beforehand.

**Machine scripts and scan agents during an outage:** the master names the address and key of the standby in every answer to them; they keep both (Windows: `womn-host-servers.txt` next to the script, Linux: `servers` in the cache folder, scan agent: in its state file). When they cannot reach the master, they send to the standby - it takes their reports as soon as it has taken over (before, it answers "not in charge" and the master is tried further). Whoever is in charge names itself first in its answer; when the master is back, the standby sends them back. The address at which the scripts reach the standby is shown on the master under *Failover*: it is the `WOMN_BASE_URL` of the standby or - without it - the address from which it asks the master, with its HTTPS port. If it is wrong (e.g. behind NAT), set `WOMN_BASE_URL` on the standby. This applies from script version 0.64 (machine scripts get it by self-update; create Hyper-V/libvirt scripts once more). Syslog messages and SNMP traps are sent by the devices themselves only to the address entered there.

**No false alarms after a start or a takeover:** the silence of machine scripts (15 minutes) and Hyper-V/libvirt scripts (30 minutes) counts at the earliest from the moment this server began to monitor - so a master that was off for a while, or a standby that has just taken over, does not report every machine as "no report" at once.

**When the master comes back:** as soon as it answers, the standby is quiet again ("… is back"). Before that **it hands the master what it measured meanwhile**: the checks, the hourly values (uptime, response times, sensor values) and the alarms. So the master's history has no gap, and you see there on which day what happened. Then the standby takes the master's data as usual. **Settings never go back** - only measurements and alarms; settings only ever go from master to standby. If the master checked a monitor itself meanwhile (it was not away at all, only the standby was cut off), it keeps its own values for it; the same when it changed or deleted a monitor meanwhile. Each part is taken only once, even if the connection breaks in between. The standby lists under *Takeovers* what was handed back, the master under *Handed back by the standby*. Takeovers from older versions hand back their alarms after the update too (the measurements had been replaced by the master's data back then). The **messages of the devices** (syslog, traps) that reached the standby meanwhile go to the master too - twins not.

**Both always on the same version:** update master and standby alike - only then does the standby work the same way when it has to take over, and only with the same database version can it take the data of the master. The standby keeps an eye on it: if the two run different versions for half an hour (updating one after the other is no problem), it sends a reminder to the default channels - e.g. "the master … runs version 0.39.0, this server (standby) 0.38.0. Please update this standby to 0.39.0." If it stays like that, it comes again every 7 days; if the standby cannot take the data any more because of the database version, at once and then daily, as an urgent message. When both are the same again, it says so once. Under *Failover* the difference shows on both sides, on the standby in the bar at the top too.

**When the master does not come back:** on the standby, **Make this the master**. It is then the master for good and shows a new pairing code. Machine scripts and scan agents send to it from then on - they do not have to be rolled out again. If the old master comes up again after all, it learns this on its first contact and stops alarming. Best pair it there as standby of the new master.

**Ending:** *End pairing* on either side. On the master: the standby does not take over any more and stays quiet until decided there. On the standby: it works alone afterwards (if the master still runs, alarms arrive twice). A new pairing code on the master also lets the current standby go.

## Backup and updates

- Once a day WhatsOnMyNet backs up the database compressed to `data/backups/` (`whatsonmynet-….sqlite.gz`, the first time one hour after the start); additionally before every database update. By default the 10 newest are kept (backups made with *Back up now* count too), and likewise the 10 newest of the copies before updates and before a restore each. Set the number under *Settings → Backup → Retention* (1 - 90); saving deletes the ones over it at once, the oldest first. Older uncompressed backups are compressed once.
- *Settings → Backup*: download a backup, back up now, delete single backups (bin in the list, with a question first), restore a backup - `.sqlite` or `.sqlite.gz` (the current state is backed up first, then the program restarts). Keys (agents, machine scripts, Hyper-V/KVM, /metrics), the secret links of status pages, passwords, two-factor sign-in, the roles and location limits of users and the location and SNMP choice of agents stay as they are today (a user demoted since does not get the old rights back; someone limited only to locations the backup does not have is deactivated); keys deleted since do not come back, accounts deleted since only deactivated. To open one by hand: `gunzip -k whatsonmynet-….sqlite.gz`.
- **Keep `data/secret.key` (or `WOMN_SECRET`) as well** - without it stored passwords in a backup are unreadable, and the backup cannot be restored into a new installation. It is not part of the backups: back up the whole folder `data` too (e.g. with the backup of the server) or keep the key separately once, e.g. in a password manager.
- Updates: in Dockhand/Watchtower or `docker compose pull && docker compose up -d`. Once a month a security update with new packages is released.

**What's new?** A click on the version number at the bottom left of the menu shows *About WhatsOnMyNet*: the changes of the latest versions, the link to the source code, the website and a coffee link. The coffee link is also right at the bottom of the menu. This works for every user, not only for administrators.

**Is there a new version?** If your container is not updated by itself, look under *Settings → About → Updates*: **Check for updates now** asks GitHub for the number of the newest version. If there is a newer one, you see what it brings, a link to all news and the command to update (`docker compose pull && docker compose up -d`, in the folder with the `docker-compose.yml`). Data and settings stay.

![Check for updates](img/update-en.png)

- WhatsOnMyNet does **not** ask by itself - only with the button or with *Check once a day*. Then a new version is shown at the bottom left of the menu ("0.52.0 is out", for administrators only); a click leads to the details.
- *Report a new version* sends a message once per version to the chosen channels (none chosen: the default channels).
- Only `api.github.com` (port 443) is asked, and nothing is sent along - no id, no statistics. Nothing is installed by itself.
- If checking does not work, the page says why (no internet, a proxy breaks up TLS …); the version found last stays shown. The monthly security updates (`…-s1`) do not count as a new version - Dockhand, Watchtower or the same command fetch them.
- On a standby of the failover you see what the master found; only the active server checks. Master and standby should always run the same version.
- A changed version whose `WOMN_SOURCE_URL` names no GitHub page as its source code does not check for updates.

## Encryption: what is stored how

For everyone who wants to know exactly.

| What | Method |
|---|---|
| Access data for other systems (SMTP, AD service account, SNMP communities and SNMPv3 passwords, Proxmox, controllers, cloud, databases, network drives, FRITZ!Box users, notification channels) | **AES-256-GCM**, with a random 96-bit initial value (IV) of its own per value. GCM notices every change: a manipulated value can no longer be decrypted. |
| Secret of the two-factor sign-in | AES-256-GCM too |
| Passwords of local users | not encrypted but hashed: **scrypt** (N = 16384, r = 8, p = 1, 128-bit random salt per password, 512-bit result). They cannot be calculated back. |
| Passwords of Active Directory users | are not stored |
| Sessions, recovery codes and the keys of machine scripts, scan agents, Hyper-V/KVM and the API | long random values, stored only as SHA-256 hash |
| Connections (HTTPS of the interface, syslog over TLS, SMTP, LDAP over TLS) | at least **TLS 1.2** |

**The key:** 256 bits, created at random on the first start, in `data/secret.key` (readable for the service only). Alternatively `WOMN_SECRET` as an environment variable: the key is derived from it with SHA-256 - use a long random value for it, e.g. from `openssl rand -base64 32`, not a password you made up.

**What this protects - and what not:** whoever gets only the database or a backup from `data/backups/` cannot read the access data; the key is left out of the backups on purpose. Whoever can copy the whole folder `data` or is root on the server can decrypt them - this holds for every service that starts without a password being typed. Not encrypted are the inventory, the measured values, the messages and the secret links of the status pages; the private key of the HTTPS certificate lies as a file in the folder `data/tls` too. To protect these as well, encrypt the disk of the server (e.g. LUKS) and the server backup.

## Privacy and approval

WhatsOnMyNet also keeps data that belongs to persons. In a company, authority or association this needs an entry in the record of processing activities (Art. 30 GDPR). The sheet for it is ready under *Settings → Privacy* (administrators only): the program fills in periods, recipients and protective measures from your settings, you add the rest and print it. **This is no legal advice.** The notes refer to the GDPR and Germany.

**What is kept and how long:**

| Data | Period |
|---|---|
| Accounts in WhatsOnMyNet: user name, name, email, role, last sign-in | until the account is deleted; sessions (with IP address) 7 days at most |
| Log of changes and of sign-ins through Active Directory | not deleted automatically |
| Devices: name, IP and MAC address, location, person responsible, history | until the device is deleted; devices only seen in a scan 365 days |
| Messages of the devices and Windows events, depending on the message with account names | adjustable, by default 30 days and 2 GB at most |
| Values of the monitoring | single checks 7 days, hourly values and outages 400 days |
| Program log | 30 days |
| Daily backups (without the messages) | adjustable, by default the newest 10 |

**Involve before use:** the management (written approval), the data protection officer and, if there is one, the works council. In Germany it has a say as soon as technology can monitor behaviour or performance (section 87(1) no. 6 BetrVG), even if nobody intends to. The employees have to know what is kept (Art. 13 GDPR).

**Keep less:** of the Windows logons the failed ones (4625) are usually enough. Successful ones (4624) show who worked when. Selection and period are under *Messages → Receiving settings*. Print the sheet again afterwards.

## Troubleshooting

- **Interface not reachable**: open the host firewall for the HTTPS port. With host networking Docker/Dockhand shows no port mapping - that is correct.
- **No printer/switch data**: switch on SNMP at the device, check the community under *Settings → Scan*, "Query now" on the device page.
- **Locked out**: `docker compose exec whatsonmynet womn-admin reset <user>` sets a new password, makes the account administrator again and switches two-factor sign-in off. `womn-admin create <user>` adds a new administrator.
- **Network drive reports "protocol not supported"**: the device only speaks the old SMB1 - it is not used for security reasons. Switch on SMB2/3 at the device (Synology: *File Services → SMB → Advanced*).
- **Diagnostic package**: *Settings → Diagnostics* makes a ZIP with the log (kept for 30 days), warnings and errors, monitors and sensors with their checks, devices with the values their sensors see, hypervisors, cloud, Veeam and Microsoft 365, the messages of the devices (receivers, space, NXLog formats, event rules with what they sent), scans, settings and the changes since the oldest version in the period - for the last 1 to 30 days or since the last update. The package is built in small steps, the server keeps answering meanwhile; it takes as long however many messages are stored (figures from the hourly counts, formats and sources from the newest 50,000 messages). Anonymised by default: names and addresses become placeholders (GERAET-001, 10.99.0.7 …) that stay the same in every package and can be looked up there. Passwords, keys and communities are never included; nothing is sent anywhere.
- **Machine script cannot be set up again ("access denied" on `C:\ProgramData\WhatsOnMyNet\womn-host.ps1`)**: setups before version 0.33.2 took all rights from the old copy when set up again. A script from 0.33.2 on repairs this itself. If it still fails, run `icacls C:\ProgramData\WhatsOnMyNet\* /reset` once as SYSTEM or administrator and distribute the script again.
- **Log**: *Settings → Log* shows who changed what; technical messages are in the container log.
