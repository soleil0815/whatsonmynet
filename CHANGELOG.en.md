# Changelog

What changed in WhatsOnMyNet - the same texts the program shows under *About WhatsOnMyNet* (click on the version number at the bottom left). Deutsch: [CHANGELOG.md](CHANGELOG.md)

<!-- generated from public/js/changelog.js by tools/changelog.mjs - do not edit here -->

## Next version (not released yet)

- Event rules: the rule "FRITZ!Box: refused sign-in" reported Windows events that name no source and contain the word "logon". Rules that ask for a source or a log but no event id no longer match such messages
- Websites: the rule "many refused requests" now only notifies when one address asks for the same page again and again, that is, someone is trying passwords. Scanners that ask for many different addresses once each no longer set it off. Existing rules are changed over if their expression is unchanged
- Websites: new ready-made rule "secret file handed out" - notifies when a .env or a .git folder was really given out. The manual shows how the proxy turns such requests away from the start
- Event rules: "collected" now also holds for rules that notify only from several matches. "Looking for holes" is newly preset to one notification a day

## 0.74.0 - 2027-01-01

- Event rules: the list shows for every rule from how many matches it notifies - as it is set at the moment. So the names of the ready-made rules no longer carry numbers; existing rules with an unchanged name are renamed, also in the subject of their notifications
- Event rules: ready-made rules are sorted by system, in the choice and in the list - Windows, Linux and NAS, websites and reverse proxy, FRITZ!Box, switches and UPS

## 0.73.0 - 2026-12-31

- FRITZ!Box with a user: port forwards from the internet are shown on the device, and a new or changed one is reported - also one a device opened by itself. Those that exist count as known at the first reading. The FRITZ!Box does not list permissions for IPv6 only
- FRITZ!Box with a user: WhatsOnMyNet warns when the web interface of the box can be reached from the internet, and takes its event log into the messages, e.g. refused sign-ins
- Devices: SNMP access and FRITZ!Box user are now together under "Edit", in the section Access data
- OPNsense (from 26.1 on) and pfSense: port forwards with interface, target and source, new and changed ones are reported. The user needs one more privilege for this, it is in the guide of the connection
- Messages: ready-made rules for websites behind a reverse proxy (Nginx Proxy Manager, nginx, Traefik, Caddy, Apache, HAProxy) - many sign-in attempts (Nextcloud, WordPress, Vaultwarden, Proxmox and others), many refused requests, looking for holes such as .env or wp-login.php, many server errors. For this, rules can count per key, e.g. per address of the visitor. How to set it up is in the manual
- Messages: ready-made rule for failed sign-ins at a NAS (Synology, QNAP, TrueNAS, Unraid, openmediavault), counted per address
- Event rules: ready-made rules can no longer be deleted by accident in the list, and one click puts the original conditions back

## 0.72.0 - 2026-12-31

- Notifications: new channel "Synology Chat" - alarms on your own Synology and through the Chat app on the phone, without a chat service of others. Pasting the webhook address is enough; a self-signed certificate or one of your own CA is remembered when saving

## 0.71.0 - 2026-12-31

- Messages: a warning when a computer runs but sends no messages any more - because NXLog has crashed or someone switched logging off. Only senders that normally send regularly are watched; several come in one notification. Can be switched off under Messages → Receiving settings and per sender

## 0.70.0 - 2026-12-26

- FRITZ!Box, list of devices signed in: repeaters and other devices with several MAC addresses are now recognised in the inventory. The second address is shown on the device under "Further MAC addresses". When only the IP address is the same, it says so as a hint

## 0.69.0 - 2026-12-26

- FRITZ!Box with a user of its own (optional): on the device page, under Internet line, you enter a user of the FRITZ!Box. Then the noise margin and attenuation of the DSL line, FRITZ!OS updates and the list of devices signed in come along, linked to the inventory. Devices without a host name get the one from the FRITZ!Box. Read-only, the password is stored encrypted, the connection is encrypted and bound to this box

## 0.68.0 - 2026-12-26

- FRITZ!Box: the internet line can be watched on the device page. Every minute WhatsOnMyNet reads over UPnP whether the connection is up and since when, the speed of the line, the traffic and the public IP address - without a password and read-only. Sensors for "Internet connection" and "download speed" are created right away, more (upload, load, public IP stays the same) as you need them
- Manual: the section "Privacy and approval" is shorter and shows in a table which data is kept and how long

## 0.67.0 - 2026-12-23

- SNMP access of its own for a single device: in the inventory under More → SNMP access you enter a community or an SNMPv3 user that applies to this device only - for networks where every device has its own access data. With a test before saving, stored encrypted; without an entry the accesses of Settings → Scan apply as before
- New under Settings → Privacy: a sheet ready for the record of processing activities (GDPR). WhatsOnMyNet fills in the data kept, periods, recipients and protective measures from its settings, you add the rest and print it, with lines for the signatures. The manual says who to involve before use (no legal advice)
- Manual: recommendations for making SNMP safe with little effort - e.g. allowing only the addresses of WhatsOnMyNet (master and standby). New section on encryption: which data is stored with which method
- Maintenance: newest packages of the base image (Alpine) - every version now builds on the newest base image of its Node line, as the security updates do

## 0.66.1 - 2026-12-17

- Maintenance: libraries updated, among them helmet 9 (sets the security headers of the interface - they stay the same)

## 0.66.0 - 2026-12-15

- Windows events a computer sends once more (NXLog after a crash or the computer being switched off) are recognised: they show under Messages marked "sent again" with their own time and start no rule and no monitor any more. So far failed logons days old looked new and could set off a rule such as "10 in 10 minutes"
- Failed logons: account names with spaces (e.g. a full name typed at the sign-in screen) are shown whole, not only the first word; the sub status of the German Windows ("Unterstatus::") is read - instead of "logon failed" it says "wrong password" or "unknown user" again

## 0.65.0 - 2026-12-13

- Messages in large amounts (load test with 3.6, 20 and 50 million messages): the search index is now split into parts, one per day. Old messages no longer take their words out of the index one by one, their part goes as a whole once its messages are gone. So far the index then had to merge what was left and held up the server meanwhile: with 20 million for up to 3.5 seconds, now at most 0.15. The index from before the update stays as the first part until its messages are gone - nothing is built again
- The list of hits and the figures at the top of the messages page are worked out in a background thread too - with 20 million, a common search word held up the server for almost half a second so far. A new search ends the timeline of the old one still being counted
- Cleaning up old messages: copying into the database file (checkpoint) is done by a thread of its own, space and empty counts are given back in small pieces. A cleanup step held up the server for up to 3.7 seconds with 20 million so far, now up to 0.22 (50 million: 0.48 instead of 4.5)
- Manual and README: system requirements (processor, RAM, space) per amount of stored messages, with measurements
- Diagnostic package: parts of the search index and whether the threads for search and checkpoints are running

## 0.64.2 - 2026-12-13

- Messages: searching for a common word or event id (e.g. netlogon, 4624) held up the whole server until the timeline above the list was counted - with many messages several seconds in which no page answered ("The server does not answer"). The timeline is now counted in a background thread of its own; the server stays responsive, the list appears at once, the timeline follows

## 0.64.1 - 2026-12-10

- Security updates without waiting: when the daily scan finds a serious vulnerability with a fix in the published image, the security update now appears the same day - not only on patch day
- The security update on patch day did not get through since 0.64.0: two tests failed on the released code (a Linux test searched for real package updates on the build machine and took too long). Fixed - from this version on the security updates run again

## 0.64.0 - 2026-12-08

- Failover: machine scripts, Hyper-V/libvirt scripts and scan agents now know the standby too (the master tells them its address and key). When the master cannot be reached, they send to the standby as soon as it has taken over - so far it reported every machine as "no report" after 15 minutes. When the standby is made master, nothing has to be rolled out again. On the master, Settings → Failover shows the address at which they reach the standby
- After a start or a takeover, the silence of machine scripts and Hyper-V/libvirt scripts counts only from then on - so far a server that had been off for a while reported every machine as "no report" at once

## 0.63.0 - 2026-12-08

- Change the HTTPS certificate without rolling out scripts again: if the new certificate has another key, it is prepared first. WhatsOnMyNet tells the new key in advance to everything that trusts the current one - machine scripts, Hyper-V/libvirt scripts, scan agents and the standby. Settings → HTTPS shows who knows it already; then you switch with a click. So far they stopped sending after a change without any hint
- New machine scripts always trust the key of the certificate, also of an uploaded one - on Linux no own certificate authority has to be installed any more. With an uploaded certificate, Windows scripts also trust what Windows trusts, as before (e.g. the company CA by group policy). Older scripts get this with their self-update
- Scan agents and Hyper-V scripts go on working when the self-signed certificate is renewed with the same key (e.g. after a new IP address of the server) - so far they stopped. Hyper-V scripts: applies to newly created ones
- When the certificate is changed, a self-signed one is now kept too (*.bak in the tls folder), not only an uploaded one

## 0.62.3 - 2026-12-07

- Failover: the standby's own HTTPS certificate can now be set there (Settings → HTTPS) - so far the page was locked. Every server needs one for its own name; it is never taken over from the master, the pairing stays

## 0.62.2 - 2026-12-05

- Security: a "Phone system (SIP)" check over UDP to a broadcast address or an unreachable network ended the whole program (and again after each restart) - now it is simply down, with the reason
- Security: the MariaDB/MySQL database check now also checks the name in the certificate (with the certificate check switched on) before it signs in - so far a valid certificate for another name was enough
- Security: restoring a backup no longer brings back renewed keys of Hyper-V/KVM hosts, renewed links of status pages or the former location of a scan agent (if its location of today is not in the backup, it stays switched off)
- Accounts: an administrator changes the password and two-factor sign-in of the own account only under "My account" (with the password), like everybody else - no longer through the user list
- A crash exactly while the certificate was written could leave an empty key file after which HTTPS no longer worked - such leftovers are no longer taken
- Merging devices no longer deletes a check of another device that happens to check the same address, and takes the connections (hypervisor, firewall …) of the merged entry along
- A device deleted by mistake can be adopted again from the last scan right away; a deleted server no longer shows its hardware on a new device
- Port load: after a single failed poll a NAS port showed twice its load once (false alarm "load ≥ 80 %") - now there is no value that one time
- Usability: accounts limited to locations are no longer offered the location "None" for a device and get a clear hint on the scan page when their locations have no subnets yet; new accounts no longer see the "what has moved" guide; singular ("1 monitor down"), texts and translations improved

## 0.62.1 - 2026-12-03

- Log: removing old messages is written to the log at most once an hour, with the number since the last line - so far every 10 minutes, and while the space went back to the disk even every second. A large cleanup (shorter keeping, smaller limit) is still written at once

## 0.62.0 - 2026-12-03

- New check "Phone system (SIP)": asks the phone system, trunk or phone with SIP OPTIONS over UDP, TCP or TLS - without signing in, nothing rings. Shows that the SIP service really answers, not only that port 5060 is open; over UDP lost requests are repeated, with TLS the certificate is watched too
- New check "Imaging (DICOM)": association and C-ECHO ("DICOM ping") to PACS, X-ray and ultrasound devices, with the AE title of the device and an own AE title. If the device refuses, the message says why (e.g. own AE title not known there); no images or patient data are asked for
- New: connect OPNsense and pfSense firewalls (Add → Network and firewall). Read with GET only: internet lines with state, latency and loss, VPN tunnels (IPsec, WireGuard, OpenVPN) and, on OPNsense, pending firmware updates - each as a sensor with alarm. pfSense needs the package pfSense-pkg-RESTAPI v2; pre-shared keys are never read or stored
- Inventory: the tile "Network controllers" is now called "Network and firewall"
- Veeam Backup & Replication 13: WhatsOnMyNet now asks the REST API in its current revision 1.3 (the 1.1 used so far is deprecated in Veeam 13); Veeam 12 is still read in revision 1.1 - WhatsOnMyNet notices this by itself and tries the new revision once a day after an update of Veeam. The page of the Veeam server shows the revision and, with Veeam 13, whether Windows or Linux

## 0.61.1 - 2026-12-03

- Server hardware: HPE iLO 7 (firmware 1.18 and later) shows power supplies, fans and consumption again - iLO 7 lists the power supplies only under "PowerSubsystem", and WhatsOnMyNet read there only when the older part "Power" was missing altogether. Now each value falls back to the newer part, also the output of a power supply and the consumption of the whole server. Older firmware is read as before
- Microsoft Teams: Microsoft switched off workflow addresses on logic.azure.com on 30 Nov 2025. Such an address is refused when setting up, with a clear hint, and when sending through an existing channel with an old address fails, the message says what to do (copy the new address of the workflow, it contains powerplatform.com)
- New ready-made event rule: App Control for Business (the successor of AppLocker) blocked a program (3077, CodeIntegrity)
- Azure: fired alerts of Azure Monitor are read with the newer interface; where it is not there yet, with the one used before

## 0.61.0 - 2026-11-30

- New: button "Add" at the top of the menu - it asks "What would you like to add?" and offers everything on one card: scan the network, device by hand, check, value, the four kinds of connections, let computers report and receive events. Each choice opens the right dialog in its place; only what one's own account may do is offered
- Inventory: large tiles at the top for devices, virtualisation and backup, network controllers, server hardware and cloud and services - each with its number and, in red, how many of them have problems (like the filters "With problems" and "Problems" of the lists). One click shows its list
- Short guide: after the update WhatsOnMyNet shows once, in four steps, where things are after the rebuild (Next, Back, Skip). Whoever has seen or skipped it does not get it again; under Help it can be shown again

## 0.60.1 - 2026-11-29

- Monitoring: the list fits the window again - long names and addresses wrap, in narrower windows the bar of the latest checks shows only the newest, below that the column "Certificate" steps back. Before, the right side was cut off behind a scroll bar
- Monitoring: whoever had chosen "By group" keeps that view after the update to 0.60 too; without a choice of one's own the list starts by group as soon as there are groups, otherwise by device

## 0.60.0 - 2026-11-29

- Tidied up: everything now starts from the device. The menu has 8 entries instead of 13, because what belongs together is together. No data is lost - devices, monitors, sensors and connections stay as they are; only their place has changed
- New page "Monitoring": monitors and sensors in one list, by device - what is down comes first. The filters "Reachability" and "Values" show the one or the other ("Values" is the former page "Sensors"). What belongs to no device (a website outside) is under "Without device"; "By state" and "By group" are still there
- Inventory → Connections: Virtualization, Network controllers, Server hardware and Cloud are now one list in the inventory. Each connection belongs to the device it reads - on the update WhatsOnMyNet matches it by its address (the management chip to the server by MAC or serial number). If none fits, it stays in the list without a device; "Assign device" chooses it by hand. Cloud accounts and Microsoft 365 are services without a device
- Device page: new tab "Connections" with the hypervisor (nodes, VMs, storage), the management chip or the controller of the device, and "Connect" right on the device. The tab "Monitoring" now also shows the values that come through the connection (CPU and storage of a Proxmox node). An access point or switch shows "Managed by …" with its controller
- Old addresses and bookmarks (/monitoring/sensors, /virtualization, /controllers, /hardware, /cloud) lead to the new place by themselves; the search (Ctrl K) takes a connection to the page of its device. The manual explains the new layout in the chapter "How WhatsOnMyNet is laid out"

## 0.59.5 - 2026-11-28

- Windows events: the "account" field is now also filled with Fluent Bit and with NXLog in the readable form of the manual – for failed sign-ins, lockouts and changes to accounts (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) with the account concerned, from the text of the message. Before, it was only there when the agent sent the account as a field of its own (NXLog with JSON). Applies to new messages

## 0.59.4 - 2026-11-28

- Diagnostic package: error messages keep the names of the program parts ("at EventEmitter.emit …") – anonymising turned them into placeholders (HOST-028), the error could not be followed that way. Computer names are still replaced
- Failover: when the standby breaks off taking the data (say, because it is restarting for an update), the log shows a note instead of an error with a stack trace – it simply takes them on its next round
- Log in the diagnostic package: the first line of a start ("WhatsOnMyNet … starting") is listed with the new version, no longer with the one before

## 0.59.3 - 2026-11-28

- Diagnostic package held the server up: with millions of messages it took minutes in one go, the interface said "server not reachable" (reproduced with 3.9 million messages: 532 s). Now in small steps, the server keeps answering, and equally quick however many messages are stored (measured: 4.7 s, longest pause 0.4 s – also with 6.4 million). Anonymising is 50 times faster with the same result; message figures come from the hourly counts, formats and sources from the newest 50,000 (marked "sample" in the package)
- Cleanup of the messages (every 10 minutes when the file is full) in small pieces with breaks – before up to 17 s standstill with a large file, now at most about 0.25 s. Free space goes back to the disk in pieces; one line in the log per cleanup instead of one per piece
- Search index of the messages merges its parts in small steps of its own instead of in the middle of writing (with millions of messages over 1 s standstill)
- "What takes the space?" (noise) and the message figures: quick also right after an update, when millions of messages are not counted yet (measured with 4 million not counted: 0.2 s instead of 5.8 s). The list with a filter no new message matches searches in sections and offers "Load older" instead of reading the whole file in one go

## 0.59.2 - 2026-11-27

- First click after an update or restart as quick as any other: a few seconds after the start WhatsOnMyNet reads ahead in the background what overview, monitoring, sensors, inventory and messages need first – only reading and in small steps, without holding the server up (measured: first monitor list 217 → 66 ms, overview 157 → 46 ms, messages 134 → 10 ms; more on slow disks)

## 0.59.1 - 2026-11-27

- Faster with many devices: overview, device page, monitoring and sensors no longer read all machine reports whole on every visit (measured with 1,500 devices, 1,000 machines, 400 monitors: overview 320 → 46 ms, device page 460 → 19 ms, sensors 370 → 16 ms, monitor list 380 → 60 ms). What the pages need of them is kept in a small table of its own
- No more pauses in the background: polling the virtualisation, the daily cleanup of old checks and building the search index for messages no longer hold the server up noticeably (before up to a second in which no page answered)
- Monitoring page: drawing the check bars held the browser up for up to two seconds on every refresh with many monitors – now a tenth of that

## 0.59.0 - 2026-11-27

- Machine scripts update themselves (on by default, can be switched off under Settings → Machine scripts): when there is a new version, every Windows and Linux machine fetches it with its next report – from the same address, with its own key and the same certificate check, only over HTTPS and with a matching fingerprint (SHA-256). Needed once: roll out scripts from before 0.59 one last time. The overview reports machines with an older script, the settings list them with the reason. Hyper-V and KVM scripts do not update themselves
- One script per operating system: "Monitor with script" on the device page offers the shared script – the same file for all machines. A script of its own for a single device is only the exception now (e.g. a notebook at changing docking stations); existing ones keep working
- Hardware swapped: when a machine reports with new hardware under its old name, "Unknown machines" offers a button that assigns it to the device – MAC address and serial number are replaced by the reported ones (the old ones stay in the history). There is nothing to do on the machine

## 0.58.0 - 2026-11-27

- Watch network ports – switched on per device, off by default: NAS, router and firewall by SNMP (IF-MIB, any vendor), machines via the machine script (script version 0.58 on, roll it out once more). New sensors for all ports, switches too: speed dropped (e.g. 100 instead of 1000 Mbit/s) and new errors since the last query

## 0.57.2 - 2026-11-25

- Backup: the texts now say what happens – a backup is made every 24 hours (the first an hour after the start), not "every night"; backups made with "Back up now" count towards the number kept
- Multiple selection in inventory and monitoring: once something is ticked, a click in a row ticks it instead of opening the device or monitor – opening is then by the name. The cell around the box ticks too, and the selection stays when you open one and go back

## 0.57.1 - 2026-11-25

- Monitoring by group: group rows are lightly tinted and have a bar on the left (red when something is down); their monitors stand clearly indented below

## 0.57.0 - 2026-11-24

- Scan agents: per agent you choose which SNMP access data it gets – none (only "public"), its own for its location only (stored encrypted) or all of this server. New agents start with none; existing ones keep all for now and are marked in the list – best switch them to their own
- Monitors of non-administrators: host names are resolved and checked again on every check, and the check contacts exactly the checked address – if a name later points at the WhatsOnMyNet host or another network (DNS rebinding), the monitor reports "target address not allowed". The web address of a device follows this rule too, and monitors made automatically never go to the WhatsOnMyNet host itself
- Restoring a backup: the roles and location limits of users and the SNMP choice of agents stay as they are today too – a user demoted since does not get the old rights back
- Event rules: regular expressions run in a thread of their own with a fixed time limit – even an expression that runs away despite all checks can no longer stop the server; the rule is switched off and shows why

## 0.56.2 - 2026-11-24

- Code audit – security: users limited to locations no longer see or change anything of other locations through scan matching, monitors, maintenance windows, the overview or search; monitors and device addresses of non-administrators never point at the WhatsOnMyNet host itself or 169.254.x, for users limited to locations private addresses only in their own subnets; SNMP monitors and device addresses of non-administrators only to private networks and location subnets, because the stored SNMP access data go there
- Code audit – sign-in: turning on two-factor asks for the password and signs out other sessions; "administrators need two-factor" also applies to failover; after a password change on the master the session ends on the standby too; a restore does not bring back revoked agent, host or /metrics keys, old passwords or deleted users
- Code audit – host script with a shared key: reports only land on a device whose MAC they name and never change serial number, model or MAC (a laptop at a docking station needs a script of its own)
- Code audit – log messages: event rules with "from" match addresses exactly (10.0.0.1 no longer matches 10.0.0.10), also the address reported through a relay, and ranges like 10.0.0.0/24; dangerous regular expressions are refused when saved; monitors on messages ignore upper/lower case also for umlauts; TLS syslog can no longer be blocked by open connections; IPv6 in WOMN_BIND works for UDP too; time-range search on the standby finds all messages
- Code audit – data: deleted monitors leave status pages (before, a new monitor could take their place on the public page) and the page can be saved again; host names typed by hand stay on devices created with the form earlier and on merged devices; "Watch new devices" adds only one sensor per ZFS pool; renamed plugins no longer count as outdated; the diagnostic package also hides tokens in addresses
- Code audit – HTTPS: an uploaded certificate is never replaced without a backup (also when its key is missing or an upload was interrupted); HSTS only for names the certificate contains
- Code audit – interface: the overview no longer counts monitors not checked yet as "OK", confirmation before deleting saved searches and unknown machines, manual links from the search lead to the right section, dialogs and the certificate page fit on phones

## 0.56.1 - 2026-11-23

- English interface: the example values under Settings → Active Directory (groups, test account), in troubleshooting and for plugins are now English too

## 0.56.0 - 2026-11-22

- Plugins for the host script: under Settings → Plugins you write small scripts of your own (PowerShell or sh) – for all machines, for tags, locations or single devices –, download them and put them into the plugins folder. Lines like "Backup age: 26 h" become values with an alarm limit of their own. A machine runs exactly the approved file only (version and fingerprint come over the secured connection): changed, outdated or foreign plugins do not run. List and device page show where a plugin runs, is missing or outdated. Roll out the host script once again for this (Windows 0.56.0)
- Host script 0.56.0 (Windows and Linux) – roll it out once: plugins can run less often (every 10 minutes up to once a day, the last result stays in between), all plugins of one run together have at most 3 minutes, on Linux no second run starts while the previous one works, and the Linux script now reports its version too – the device page marks an older one as "outdated"
- SNMP: when a device lacks a table (e.g. a NAS without Synology or QNAP values), the query ends at once – before, WhatsOnMyNet waited for the time limit and asked some devices the same thing again and again

## 0.55.0 - 2026-11-22

- SNMPv3: under Settings → Scan you can store up to five SNMPv3 users – with authentication (SHA, MD5) and encryption (AES, DES), passwords encrypted and never in the browser. WhatsOnMyNet tries the communities first, then the users, and remembers per device what works. Applies to scan, printers, switches, NAS, UPS, routers and SNMP sensors; "Test access" shows which access a device answers to

## 0.54.0 - 2026-11-21

- Search everything: Ctrl K (⌘K), "/" or "Search …" at the top of the menu finds devices (also by IP, MAC or serial number), monitors and sensors with their state, locations, hypervisors, users, the pages, the sections of the settings and chapters of the manual from every page – everybody only what they may see
- First steps: on a new installation the overview shows administrators a list – add a location, scan, adopt devices, set up a channel, add the first monitor, two-factor sign-in. WhatsOnMyNet ticks off what is done; then the list goes away
- Small things in the interface: maintenance windows and status pages have their own title, "More" menus show an arrow, tabs wrap on phones instead of being cut off, chapters of the manual are highlighted briefly when opened

## 0.53.1 - 2026-11-21

- Virtualization, server hardware, network controllers and cloud: connection errors are now shown in German in the German interface (they used to be English)

## 0.53.0 - 2026-11-21

- Virtualization and script together: if a Proxmox node, a VM or a container runs the script, the virtualization page shows right there what needs a look – pending updates, restart needed, failed services, full drives, disks and storage pools. "Everything from the script" unfolds the whole system view, VMs with the script lead to the inventory with a click, and the overview shows the most important things with names (also in the "Problems" filter)

## 0.52.0 - 2026-11-20

- Check for updates: under Settings → About, "Check for updates now" shows whether there is a newer version – with what it brings and the command to update. Once a day if you like, then with a hint at the bottom left of the menu and a message to a channel. Off until you switch it on; only GitHub is asked for the version number, nothing is sent along, and nothing is installed by itself

## 0.51.0 - 2026-11-19

- Maintenance windows visible: a monitor in a maintenance window shows "Maintenance until tomorrow 10:00 · Backup night", the device page a note at the top, the inventory the same instead of "Monitor down" or "missing". Such devices do not count as a problem nor as missing on the overview; there they are listed quietly under Monitoring. Under Maintenance windows the one running now is marked

## 0.50.1 - 2026-11-18

- Failover: catching up the messages on the standby loaded the CPU heavily (each message was checked for twins on its own). Now the check runs once per time slice - about five times faster in a network with many messages per second - and catching up takes at most 8 seconds per minute. A large stock takes a bit longer then; the page shows how much is still to come

## 0.50.0 - 2026-11-18

- Failover: the standby now knows everything the master knows - it takes the messages of the devices (syslog, traps, Windows events) every minute too, twins (devices send to both) are there only once. When a receiving setting changes on the master (syslog on/off, event ids), the standby follows at once instead of after a restart. Messages that reached only the standby during a takeover go to the master afterwards

## 0.49.0 - 2026-11-18

- Failover: when the master comes back, the standby hands it what it measured meanwhile - checks, hourly values (uptime, response times, sensor values) and alarms. So the master's history has no gap. Settings still only go from master to standby. If the master checked a monitor itself (only the standby was cut off), it keeps its own values. Alarms of earlier takeovers go back after the update too
- Settings: every section starts with a short note in plain words on what it is for, with a link to the manual

## 0.48.0 - 2026-11-18

- Searching messages: below the search field there are examples to click. "Event 1002" (also "ID 1002", "id:1002") finds only this Windows event instead of nothing. When a search for an event id finds nothing, it says why: not kept, came last on … (with "Show the whole time range") or never came in

## 0.47.0 - 2026-11-18

- Monitoring by group as in Uptime Kuma: every group is a row of its own with state, one bar for all members (red where one was down), uptime and "2 of 6 down", the members indented below it. A group monitor is that row itself instead of one more entry. As soon as there is a group of its own the list opens by group - the choice above the list stays

## 0.46.0 - 2026-11-18

- Status pages without login (as in Uptime Kuma): Monitoring → Status pages. You choose groups and monitors and under which name they appear; the page shows state, the last 90 days and the uptime, plus a notice if you like - never addresses or error texts. Access by a secret link or an address of its own, if wanted only from certain networks. Without a status page nothing can be seen without login

## 0.45.1 - 2026-11-18

- Printers: toner without a level ("available") no longer looks full - a striped bar in its colour on the device page, a pale one in the report. When the printer itself reports "low" or "empty" (e.g. Lexmark for cyan and magenta), it says so there with "please order", a notice is sent and a sensor goes off
- Printer report: fuser, transfer unit and drum in blue as on the device page instead of grey, which looked empty

## 0.45.0 - 2026-11-18

- Groups for monitors and sensors (as in Uptime Kuma): a group of its own in the form or for several at once, else the location of the device. New view "By group" with a summary per group; groups with something down come first and stay open
- Group alarm: new monitor kind "Group" – down when one member is down, or only when all are; with channels, escalation and maintenance windows of its own. So a group sends one alarm instead of one per monitor
- Maintenance windows: the monitors of a group can be chosen together with one tick
- Machine script removed: when the script of a machine has not reported for a day, the machine is no longer offered for new sensors. Its page asks whether it was removed - with "Create script again" and "Remove script data"; afterwards it offers "Monitor by script" again. Existing sensors stay and then report "script data removed" until you delete them. Deleting the script of a single machine under Settings drops its last report right away

## 0.44.0 - 2026-11-17

- By sender: every sender shows how it sends - UDP, TCP, TLS or trap; "also UDP" when it still sent over UDP today. The quick filter "Still over UDP" shows the devices that could go over to TCP (nothing is lost there in a flood). Existing senders get the mark with their next message

## 0.43.1 - 2026-11-17

- What takes the space?: events left out already are no longer at the top but folded at the end - with the day their older messages are gone. At the top it says how much of the amount a day is only such leftovers; the list shows the 30 biggest one can still act on instead
- What takes the space?: the button "Do not keep" was cut off at the right in a narrower window - the window is wider, the columns fit
- Load test: shows only its table, without log lines in between

## 0.43.0 - 2026-11-17

- Messages for large networks: new messages are written in batches - many times faster (on a small server with an SSD more than 10,000 a second). The flood protection now takes 100 instead of 20 a second per sender and 3,000 instead of 300 in all (changeable with WOMN_MESSAGES_PER_SECOND); over TCP and TLS nothing is lost any more - the sender waits a moment instead of messages being dropped. Dropped ones (UDP) are shown at the top of the page
- By sender: a page at a time (100, then "Show 100 more"), with quick filters and their numbers - errors, warnings, silent for 24 hours, with a filter of its own -, device type from the inventory and order (newest message, most messages, name)
- What takes the space?: "from … computers" is counted exactly, with thousands too (before: estimated from the newest 500 messages); below the 15 biggest senders stands what all others take together, and with devices in the inventory the split by device type
- Load test: docker compose exec whatsonmynet womn-admin loadtest measures on your own hardware how many messages a second the server takes and says what that means in computers and space (a test file of its own, removed afterwards)

## 0.42.1 - 2026-11-17

- Manual: a complete NXLog configuration as example that sends source and log along (so leaving out like 1@Ntfs applies); Fluent Bit as a second free agent with a ready configuration, checked on a real Windows Server; notes on Winlogbeat and Windows Event Forwarding
- Messages: Windows events from Fluent Bit (JSON) are recognised with their severity - the level as a number and "audit failure" from the keywords
- Windows scripts: the download window names the registry entry for software distribution and inventory (HKLM\SOFTWARE\WhatsOnMyNet, value HostScript or HyperVScript, current version); the manual shows it as a table with a query and a detection rule for Intune/SCCM
- Windows events from NXLog (readable form): sources longer than 48 characters (e.g. Microsoft-Windows-TerminalServices-LocalSessionManager) and sources with a space and a process id (Microsoft-Windows-Windows Defender[3120]) were not recognised - id, source and log were missing, and the list of ids never taken did not apply. Fixed

## 0.42.0 - 2026-11-17

- Windows script: when WhatsOnMyNet refused a report (e.g. key no longer valid) or could not be reached, the script wrote a warning 4100 to the PowerShell log on every run - fixed. The answer is now in womn-host-send.json next to the script, the scheduled task ends with result 2. Tested on real Windows (Server 2022 and 2025). The same goes for the Hyper-V script
- Windows scripts with a version number: in the first line, in the registry under HKLM\SOFTWARE\WhatsOnMyNet (HostScript or HyperVScript) to filter on in software distribution, and in the report - the device page marks machines with an older script as "outdated". The number only changes when the script changes. For this, roll out the script once more
- Storage pools: ZFS and Ceph from Proxmox (state, failed disks/OSDs, usage, last scrub), ZFS and software RAID (mdadm) in the Linux script, Storage Spaces in the Windows script - with sensors for state, usage, days since the scrub and failed members
- New: TrueNAS (25.04 or newer, WebSocket API, API key of a user with "Read-Only Administrator") - pools, alerts of TrueNAS, replications; and Ceph without Proxmox through the Ceph dashboard (user with role "read-only")
- Diagnostic package: storage pools, TrueNAS alerts and replications, and the version of the Windows script per machine (anonymised)
- Scanning only on request: on a new installation the nightly scan is off - WhatsOnMyNet scans nothing on its own. The page "Scan network" says so and offers administrators "Switch the nightly scan on"; switching it on or off is logged. Existing installations keep their setting
- Messages: leaving out per source - "1@Ntfs" no longer takes 1 of NTFS, but still 1 of Sysmon. "What takes the space?" shows a number of several sources in rows of their own, "Do not keep" takes the source along
- Copy for AI: events already left out are not asked again; the source is given per event, and the AI names numbers for one source as ID@source

## 0.41.0 - 2026-11-17

- Messages: the timeline without a search term, the overview "By sender" and the space page are there at once with millions of messages too - they read counts per minute and hour instead of every message (with 2 million messages about 10 milliseconds instead of 1 to 2 seconds). The figures stay exact. After the update an existing messages file is counted in the background
- Messages: "What takes the space?" shows which Windows events and senders send the most messages - with share, amount a day, estimated space, an example and hints (a rule needs it, usually important, usual noise). Admins leave an event out with one click; not one a rule needs. "Copy for AI" turns it into a question for an AI chat, with placeholders instead of names, addresses and accounts
- Messages: old messages go in pieces instead of all at once - a big day to remove no longer holds up the receiving

## 0.40.0 - 2026-11-17

- Messages: saved searches - under "Saved" keep search term, severity, kind and time range under a name and set them again with one click, for yourself or visible to everyone
- Windows script on Windows Server: it asked the Security Center, which only client Windows have (with another virus protection the Defender part is missing too) - the caught error still landed in the PowerShell log as warning 4100 "Invalid namespace" on every run. Now the script looks first whether the part is there. The automatic test now runs on Windows Server 2022 and 2025 and checks missing parts too

## 0.39.0 - 2026-11-16

- Messages: the search takes several terms - all must be there, in any order and any field: "PC-0001 4104 svc-pocketknife" finds the events 4104 of PC-0001 with svc-pocketknife in the text. "In quotes" is a fixed sequence of words, a minus leaves out ("4625 -svc-backup"). Before, several words counted as one sequence
- Windows script: on its first run (and until the first search for Windows updates) it wrote a warning 4100 to the PowerShell log, because it tried to read a status file not there yet - fixed. The script is now tested automatically on a real Windows with every change: set up by hand once, then run as scheduled task under SYSTEM, with script block logging on - any warning or error in the PowerShell log fails the test
- Failover: if master and standby run different versions for half an hour, the standby sends a reminder to the default channels - saying which server to bring to which version (again every 7 days while it stays so). If the standby cannot take the data any more because of the database version, the message comes at once, urgent and daily. When both are the same again, it says so once. The difference also shows under Settings → Failover, on the standby in the bar at the top too
- Messages: fast search in many gigabytes too - a search index finds whole words and beginnings of words ("m.muster", "link down", "print" for printer), upper/lower case and umlauts alike, over 30 or 90 days in a fraction of a second. Parts in the middle of a word (e.g. "006A" of 0xC000006A) on request: "Search parts of words too". After the update the index for the stored messages is built once in the background (about half a minute per million), you can search all the time
- About space: the search index takes about a quarter of the messages file. When the file is at its limit, the oldest messages go correspondingly earlier - to keep as many days, set a third more space under Receiving settings. The table in the manual now reckons with 2 KB per message

## 0.38.0 - 2026-11-16

- Messages: time range and timeline as in Splunk or Wazuh - last 15 minutes to 30 days or a custom range; above the list a timeline counts the hits per step of time (errors, warnings, the rest). Search for an event, then click a bar or drag across several: list and timeline narrow to it, "Back" goes one step back. A click on the time of a message shows what else came in the 5 minutes before and after

## 0.37.0 - 2026-11-16

- Backup: the number of backups kept is now set where the backups are - under Settings → Backup → Retention (default 10). It applies to the copies before an update and before a restore as well; saving deletes the ones over it at once. Single backups can be deleted in the list (with a question first)
- Settings tidied: "two-factor sign-in mandatory for administrators" is now with the users (section Sign-in), General keeps the name of the installation
- Manual and README: how much space do the messages need? - formula, values per sender and typical setups with recommended settings

## 0.36.0 - 2026-11-16

- Failed logons (4625): the ready-made rule counts without the computer's own service logons and without "no logon server reachable" (laptop starting before its VPN) - neither is an attack. A rule made that way gets the exceptions with the update, one changed by hand stays
- Windows sign-in events (4625, 4740, 4771, 4776): notifications and the message list show a summary instead of the cut start of the text - account, logon type, reason and origin
- Message texts are kept up to 4000 instead of 1000 characters, so long Windows events are complete; the list shows them shortened with "whole text". The NXLog example in the manual sends each message in one piece

## 0.35.0 - 2026-11-16

- Event rules and reports: a switch in the list shows at a glance whether a rule or report is active and turns it on or off with one click - without opening it

## 0.34.0 - 2026-11-16

- Event rules: new ready-made rules - new scheduled task (4698), user account created (4720), Defender real-time protection turned off (5001), PowerShell: suspicious script (4104, warnings only) and error of a command (4100); "log cleared" now also covers the system log (104). The manual says which auditing Windows needs for them

## 0.33.5 - 2026-11-16

- Windows script of the machines: no more "System error" (event 4100, warning) on every run - the cause was "Select-Object -First" (first network address, Defender status, the first 10 events): Windows PowerShell stops the query before it that way and logs it as system error. The first entries are now taken by index, the values stay the same. Takes effect after New script and distributing it again

## 0.33.4 - 2026-11-16

- Windows and Hyper-V script: no progress bar when reporting to WhatsOnMyNet (under the scheduled task there is no window for it)

## 0.33.3 - 2026-11-16

- Windows and Hyper-V script: Windows logged every run as a "suspicious" script block (event 4104, warning) - because of the built-in C# code for the pinned certificate and "-ExecutionPolicy Bypass". The certificate is now checked by PowerShell itself (just as strict: exactly this key or this certificate), the scheduled task runs under RemoteSigned. Takes effect after New script and distributing it again

## 0.33.2 - 2026-11-15

- Windows scripts of the machines: setting up again took all rights from the existing copy in C:\ProgramData\WhatsOnMyNet - afterwards not even SYSTEM could get at it ("access denied"). The rights are now set on the folder only, existing files inherit them again (also ones damaged that way), and nobody but SYSTEM and administrators has access to the folder

## 0.33.1 - 2026-11-15

- Windows scripts of the machines: setting up again (new script, update) failed with "access denied" when the old copy was read-only - for example because the setup file came from a package folder or a share. Now the read-only flag is cleared, a running report ended and it is tried several times; the new copy is never left read-only

## 0.33.0 - 2026-11-15

- Windows script of the machines: reads network cards, disks, Defender and firewall straight from WMI instead of through the PowerShell modules - with script block logging on, a run no longer leaves some 70 "suspicious" events 4104 but only a few "verbose" ones. Same values; takes effect after New script under Settings → Machine scripts and running or distributing it again

## 0.32.0 - 2026-11-15

- Database backups are kept compressed on the server (.sqlite.gz, mostly a fraction of the size); default now 10 instead of 7 (who had 7 set now has 10). Existing backups are compressed once, copies before updates and before a restore no longer pile up (the 10 newest each). Restoring takes .sqlite and .sqlite.gz
- Windows events: new installations do not take the usual noise at all (logons/logoffs, process start, object access, firewall connections, service state 7036, DCOM 10016, WMI 5858 …); existing ones keep their list and can add to it under Receiving settings with "Add the usual noise". Failed logons, account lockouts and the ready-made rules are not touched

## 0.31.0 - 2026-11-15

- Look: the default is "like the system" again - light or dark as the computer or phone is set; accounts on "light" were switched over, an own choice stays possible under My account

## 0.30.0 - 2026-11-15

- Event console: rules count ("from 5 matches in 10 minutes", per sender if wanted), check regular expressions (checked for dangerous shapes and speed before saving, a rule too slow while running switches itself off) and keep open events: the first match notifies, further ones only count up; acknowledge, close by the counter-message (e.g. "Port 7 link up" only closes port 7), by hand or after a time; view Messages → Open. New ready-made rules: SSH and Windows failed logons, switch port down, UPS on battery
- Messages: what is kept - for all from a severity on (Receiving settings) and per sender its own filter (everything, warning and worse, error and worse … or muted); muted senders stay in the list with the number of dropped messages
- Filter Windows events by id (Receiving settings): only take some ids and/or never some (e.g. 8004 group policy, 4624/4634 logon and logoff); rules for ids not taken are refused, the rule list warns
- Umlauts: UTF-8 and the Windows code page mixed in one line are both read right ("NT-AUTORITÄT … für" instead of "… fÃ¼r")

## 0.29.0 - 2026-11-15

- Messages by sender: one row per computer or device with the last message and the messages, warnings and errors of the last 24 hours; a click shows only its messages, "All messages" everything as before. On the device page: More → Messages of the device
- Umlauts in Windows messages (NXLog in the code page of Windows) are read right: "NT-AUTORITÄT" instead of "NT-AUTORIT�T"
- Diagnostic package: new file meldungen.json - syslog and trap receivers (ports, errors, connections), space of the messages file, messages in the period by kind, severity and NXLog format, event rules with matches, waiting and failed attempts; senders anonymised, words of the rules only counted
- Messages: count and space are right as soon as new messages come (showed the old figures for up to a minute, after switching on "0 stored" next to the list)

## 0.28.0 - 2026-11-15

- Messages in a file of their own (data/events.sqlite): the database and its daily backups stay small; existing messages move once with the update. The limit is now space instead of 200 000 pieces: 30 days in at most 2 GB, with a short disk at least 10 % stay free. The page shows the space used, messages a day, how many days the space lasts - and who sends the most when it does not

## 0.27.0 - 2026-11-15

- NAS (found in the first real diagnostic package): when a busy NAS answered only halfway, disks, volumes and storage pools counted as "not found" for one poll - at night that gave dozens of false alarms and all-clears. Now WhatsOnMyNet reads the tables one after the other, recognises incomplete answers and keeps missing entries for up to two polls
- Sensors with a limit only give the all-clear with a margin (2 °C or 2 percentage points) - a sensor swinging around its limit no longer alarms every 5 minutes
- Proxmox: a value missing for once now says "no value at the moment (not delivered by the host)" instead of "the account probably lacks read rights" - that only when rights are really missing
- Diagnostic package: the SMTP user name becomes a placeholder too
- Every monitor and sensor shows "How it is checked": what exactly is asked, where the values come from and how old they are, when it alarms (with the margin for the all-clear) and the last answer word for word
- Proxmox VE and Backup Server: failed tasks show the error lines from the task log and a plain name instead of "aptupdate" or "verificationjob". Upkeep tasks are yellow instead of red
- Package lists: when only a third-party repository fails (e.g. Webmin), that is a note, not an error - it alarms only when an official Proxmox or Debian repository fails
- New: cloud - AWS, Microsoft Azure and Google Cloud through an account that may only read: VMs with the checks of the provider (status checks, Resource Health) and scheduled maintenance, databases (RDS, Azure SQL/PostgreSQL/MySQL, Cloud SQL), load balancers, the alarms of the provider and, if wanted, the costs of the month - with sensors. Missing rights are named exactly
- New: messages of the devices - WhatsOnMyNet receives SNMP traps (v1, v2c) and syslog, matches them to the device and shows them under Monitoring → Messages. "Watch" turns a message into a monitor that alarms at once when it comes again. Off until switched on; ports 1162 and 1514 (redirect from 162/514 in the manual)
- New kinds of checks: mail servers (SMTP, IMAP, POP3 - STARTTLS/TLS and certificate expiry, without signing in), DNS resolution at a given server with an expected answer, LDAP/Active Directory (rootDSE, "domain controller not synchronized"), time servers (NTP: synchronized, offset) and Microsoft SQL Server (version, named instances too)
- Syslog also over TCP (RFC 6587, port 1514) and encrypted over TLS (RFC 5425, port 6514, with the certificate of this server) - messages are not lost and cannot be read on the way; lines without a syslog header too, like NXLog in its default format; switch on under Monitoring → Messages → Receiving settings
- New: event rules - chosen messages go by mail, webhook or to the ticket system, apart from the monitors and never to the default recipients; ready-made rules for Windows (virus found, software restriction, AppLocker, locked account, security group, cleared log, new service), one by one with a limit per hour or collected, test with the messages of the last 7 days; nothing is lost when a recipient cannot be reached
- Windows events through NXLog: event id, log, source and account are recognised and shown below the message - whether NXLog sends its default format, readable with [id] [log] or JSON; the search finds an event id
- Syslog over TCP/TLS: a single message that is too long is skipped instead of ending the connection
- New: Prometheus and Grafana - /metrics with the state of all monitors and sensors (only with a key, read only), the certificate to download for ca_file and a ready-made Grafana dashboard (Settings → Prometheus & Grafana)
- New: own checks - scripts in the checks folder of Windows and Linux machines print lines in the Checkmk format (OK/warning/critical/unknown), the machine script sends them along; sensor "Own check …". Only files nobody else can change are started, each for at most 30 seconds. Roll out the machine script again for this
- New: Veeam Backup & Replication (12 or newer) - jobs with last result, last and next run, repositories with space; sensors for errors and warnings, jobs that have not run for too long and full repositories. Account with the role "Veeam Backup Viewer"
- New: Microsoft 365 - service health, open incidents, subscriptions and free licences through Microsoft Graph (read permissions only); alarm when a service is degraded or a subscription runs out
- Switches: load of every port (in/out in Mbit/s and percent) from the byte counters, with the sensor "Load port …" (alarm from 80 %) - no value rather than a wrong one after a restart of the switch
- German messages: percent values now with a decimal comma (85,5 % instead of 85.5 %)

## 0.26.0 - 2026-11-15

- Failover: nothing can be changed on the standby any more - no channels, e-mail, webhooks, settings, users, hypervisors or reports, also not while it monitors in place of the master. The pages only show and say why. Still possible: the failover controls (unpair, make master, waiting time) and light/dark and language of one's own account

## 0.25.0 - 2026-11-14

- Notifications: display name (sender) per channel - shown above every message so one sees where it comes from; for e-mail as the sender name and in the subject, for ntfy, Gotify, Pushover & co. as the title, for Discord and Mattermost as the bot name, in the webhook as "sender"
- Outages in the history chart: reasons without a colon lost their first letter ("onnection refused") - now the reason is shown in full
- Manual, help and project page: all pictures in the new, light look

## 0.24.0 - 2026-11-14

- New look: calmer and lighter in the style of a Mac app - system font (San Francisco on a Mac, Inter elsewhere), soft surfaces, rounded buttons, tabs as segments, a translucent sidebar; the sign-in page with the radar on deep blue
- Light is the default now. Everyone switches to dark or "like the system" under My account → Appearance; accounts still on the old default "like the system" are light now

## 0.23.0 - 2026-11-14

- Tip "Monitor with script" now also for Linux machines and hypervisors such as Proxmox (so far mainly Windows), and under Virtualisation for Proxmox nodes without the script - in friendly words: additional information about the system. It disappears by itself once the device delivers values (script or iDRAC/iLO) and can be hidden per device with "Do not show again"
- Script dialogs and tip: link "What does the script bring?" straight to the matching section of the help; help and manual explain in more detail what the script is good for (especially on mini PCs without server hardware)

## 0.22.0 - 2026-11-14

- Tick several sensors or monitors and delete them: nothing happened after confirming - now they are deleted. The same for restoring an uploaded backup
- New NAS: sensors only on the data volumes (/volume1 …), not on the system partition (/, /opt) or internal folders such as /volume1/@docker
- UPS: runtime left under an hour in minutes ("lasts 25 min" instead of "lasts 0 h")
- Diagnostic package (Settings → Diagnostics): a ZIP for troubleshooting with log, warnings and errors, monitors, sensors, devices with their values, hypervisors, scans and settings - for 1 to 30 days or since the last update. Anonymised by default with placeholders that stay the same in every package and can be looked up; never with passwords or keys, nothing is sent anywhere. For it the program keeps its log for 30 days
- Help, manual and project description: allowing ping in a Proxmox LXC (set ping_group_range inside the LXC, step by step); the notice of the scan points there
- Nothing twice: a monitor or sensor for something watched already is refused (with the name of the existing one) - host name and IP of the same device count as the same target, several services of one server stay possible. Duplicates from before are merged once after the update (the running one stays)
- Scan: a device found that is probably in the inventory already (same host name, e.g. a second network card, or same IP with another MAC) is listed with a tip and skipped when adopting - "Assign to this device" or "Add as new device anyway"
- Inventory: devices that are probably in it twice are shown at the top and can be merged (monitors, sensors, history and values go along)
- Windows and Linux machines without script: tip on the device page "Monitor with script" (CPU, RAM, drives, services, updates); also after adopting from the scan

## 0.21.0 - 2026-11-14

- Watched right away: adopted or newly added devices get a monitor at once (web interface, else ping) and, as soon as they deliver values, a few important sensors - toner for printers, volumes, RAID and temperature for a NAS, CPU, RAM, system drive, temperature and services for machines with the script, nodes, storage and backups for hypervisors. Can be switched off under Settings → Notifications
- New pictures in the project description and the manual: chart with outages, sensor with limit, sensors, failover; "At a glance" overview
- Changelog also as a file in the project (CHANGELOG.md, English CHANGELOG.en.md) and as the text of every release on GitHub - the same texts as here

## 0.20.0 - 2026-11-14

- Failover (Settings → Failover): a second WhatsOnMyNet as standby. Pair it with address and code of the master; the standby takes a sign of life every minute and the data every 5 minutes, does not alarm itself and only shows. When the master does not answer for longer than set (10 minutes by default), the standby monitors and alarms; when the master is back, it hands back and takes its data. "Make this the master" for when the old one does not come back

## 0.19.0 - 2026-11-14

- Chart of a monitor or sensor: outages with a red background with start, end and length, listed below with their reason; summary (how often, how long); crosshair with time and value when pointing; for sensors the alarm limit as a line; time axis with hours and days, readable on a phone too
- Coffee button under "About WhatsOnMyNet" like the official Buy Me a Coffee button (yellow, cup logo, "Buy me a coffee"); the logo also small in the menu - all shipped with the program, nothing is loaded from the internet

## 0.18.0 - 2026-11-14

- Monitoring: tick several monitors or sensors (also "all shown") and edit them together - check interval, failed checks, time limit, repeat, escalation and channels, for sensors also condition and limit; only filled-in fields change. Pause, resume and delete work for all of them at once as well

## 0.17.0 - 2026-11-14

- Add sensor: values another sensor already watches are not offered again (also not through the hypervisor when the Linux script delivers the same value)
- Dialogs: Enter saves, errors are shown at the field concerned; settings on phones as a selection list
- Host name: typed by hand it stays - the scan only fills it while it is empty or came from the scan (also for names typed by hand before the update)
- Monitors with a stored password are paused when their device gets a new IP and show "device has a new IP - please enter the password again"; with a new password they continue at the new address. The notification channels of the monitor are told; when the device returns to the old address, it runs again by itself
- Adopt and ignore only from the newest scan of a subnet (older scans stay readable, "stop ignoring" still works); "maintenance" is shown from the start of the window
- Scan: only administrators may scan public networks; the deep check first asks port 4742 for unknown devices and checks card terminals gently only
- Security: CSV export also neutralises formulas after a comma; the backup for download is stored in the data folder, readable for WhatsOnMyNet only
- Code audit - security: HSTS never with an uploaded certificate that is self-signed; an uploaded certificate is no longer replaced by a generated one (not even with missing metadata or a renewal at the same time); additional protective browser headers
- Code audit - security: AD can no longer demote the last administrator; after a restore everyone signs in again; the list of ignored devices shows location-restricted accounts only their locations
- Code audit - stability: a Proxmox token with invalid characters can no longer stop the server (refused when saving); a broken timestamp in the Linux script no longer discards the whole report
- Code audit - inventory: a host script with the shared key never lands on a device with another MAC; monitors of all kinds follow the device to a new IP (also when changed by hand; with a stored password they stay at the old address); no duplicate devices without MAC when adopting; adopting from an older scan no longer shows the device online by mistake; web link no longer garbled on IP change; renaming only changes the device name at the start of monitor names; type change clears old SNMP messages; Redfish no longer turns a hypervisor into a server
- Code audit - scan: HPE devices (iLO, Aruba) are no longer taken for printers, Samsung/LG TVs and Dahua/Uniview cameras recognised; cancel acts at once; overlapping subnets are scanned once; the night scan also catches up after midnight; agent scans are cleaned up
- Code audit - alarms: an outage lasting beyond a maintenance window is not reported twice, and the all-clear states the full duration
- Usability: no duplicates when clicking save several times; error messages visible in dialogs; phone view without sideways scrolling; viewers and editors get fitting hints; port names without English terms in German; language switch on the sign-in/setup page keeps the input; better keyboard and screen reader support (skip link, menu, labels)

## 0.16.0 - 2026-11-13

- Edit sensor: choosing another value gives the sensor its name (e.g. "pve2: Temperature: NVMe nvme0 Sensor 2") - unless the name is changed in the dialog itself
- Once with the update: all sensors are named after their value, so old names like "Temperatur pve2" are right again after the value was changed

## 0.15.0 - 2026-11-13

- One dialog for all sensors: whether from the device in the inventory or from the host under Virtualization - a Proxmox node shows the same list with the values of Proxmox and those of the Linux script (every temperature, disks, services). Values both deliver (CPU, RAM, highest temperature) only once. Under Virtualization grouped by node. Existing sensors can be switched to any value of the list when editing

## 0.14.1 - 2026-11-13

- Add sensor: every temperature, disk and certificate is listed by name (e.g. "Temperature: NVMe nvme0 Sensor 2") instead of "Temperature" many times; with many values grouped by area
- Coffee button under "About WhatsOnMyNet" in yellow so it stands out

## 0.14.0 - 2026-11-13

- Alarms say what is going on: for measured values "limit exceeded - 83.9 °C (≥ 80)" and "back in the normal range", for states "fault"/"fine again", without values "no current values" - "down" only for web page, port and ping
- Sensors have their own menu entry under Monitoring (monitors - sensors - maintenance windows)
- Maintenance windows: choice by monitors and sensors, grouped per device or hypervisor, with search and "whole device"; on the page of each monitor/sensor "times without alarm" with "time window without alarm" for just this one

## 0.13.0 - 2026-11-13

- Proxmox VE cluster: entering one node is enough - WhatsOnMyNet gets the addresses and certificates of the other nodes from the cluster itself. If the entered node does not answer, the next one is asked (with the same token, certificate checked); the virtualisation page shows which node was read through

## 0.12.0 - 2026-11-13

- Sensor "Temperature" right at the Proxmox node (Virtualization → Add sensor): the highest temperature of the node with alarm, limit from the chip

## 0.11.0 - 2026-11-13

- Temperatures of Linux machines and Proxmox nodes: the Linux script reads CPU, NVMe, chipset and mainboard (like "sensors", without lm-sensors and without root) - with sensors "Temperature" and "the highest", warning limit from the chip itself. The virtualisation page shows the temperature at the node. Create the Linux script once more

## 0.10.2 - 2026-11-13

- Menu fits low windows too: it scrolls and moves closer together when there is little height - account, sign-out, version and coffee link always reachable
- Code audit - security: AD sign-in counts failed attempts per account (also for attempts at the same time and other spellings), no longer tells whether an AD password is right, and signed-in AD users are checked again every 15 minutes (disabled in AD → signed out, other group → new role)
- Code audit - security: a stored password (database, network drive, Proxmox token) only goes to the address it was entered for; a pinned company CA checks the server name again; database monitors can check the server certificate
- Code audit - security: location limits stay when a location is deleted; scan agents only change devices of their location; the shared machine key reaches no device with a key of its own; the Windows script protects its folder before copying
- Code audit - stability: a malicious device can no longer hold scan, monitoring and notifications or end the server (deadlines for the whole request, size limits, no crash from broken NetBIOS packets)
- Code audit - alarms: maintenance on the switch holds back the alarms behind it, certificate warnings come after a maintenance, all clear to the escalation also after a maintenance, no alarms of paused monitors, deleted channels leave all monitors, setting the clock back does not stop the checks
- Code audit - data: a restore checks the backup completely first (schema update tried, an administrator present) and keeps the latest changes in the copy before; two NAS volumes of the same size, serial numbers written differently and long Linux drive names are recognised correctly
- Self-signed certificate: the key stays when it is renewed - machine scripts go on reporting. Create Windows scripts once more (they now check the key instead of the certificate)
- Manual: tables are shown as tables; notes on KVM rights, Windows Update, scan agent with a company CA

## 0.10.1 - 2026-11-13

- Virtualisation, network controllers, server hardware: the compact view from two hosts on
- Coffee link visible at the bottom of the menu

## 0.10.0 - 2026-11-13

- Machine scripts report hardware (model, serial number, BIOS, CPU, memory, network cards), disks with health, updates and restart, virus protection, firewall, critical events and certificates - create and roll out the script once more
- Server hardware through iDRAC, iLO, XClarity, Supermicro (Redfish): fans, power supplies, temperatures, RAID and drives, overall and power state, with sensors
- Virtualisation clear also with many hosts: the situation in numbers, one line per host, problems first, search down to the VM
- About WhatsOnMyNet: reachable for everyone by the version number at the bottom left, with "What's new", source code, website and coffee link
- Proxmox Backup Server: port 8007 and token ID @pbs filled in correctly when adding

## 0.9.0 - 2026-11-13

- History over months: 30 days, 90 days and a year, with the range from lowest to highest value and an availability strip
- UPS values: Synology, UPS network cards (UPS-MIB, APC), Linux (NUT, apcupsd) and Windows (USB) - mains or battery, charge, runtime, load
- Escalation: when an outage is not solved after a set time, a message also goes to further channels

## 0.8.0 - 2026-11-13

- Dependencies: when a switch fails, one message instead of an alarm flood - everything behind it is a follow-up outage
- "Machine by script" right under "Monitor" and "Add monitor"
- Scan: ignored devices can be brought back

## 0.7.0 - 2026-11-13

- Monitor Windows and Linux machines by script, without agent - with uninstall script
- Device data stays current, an exchanged device at the same address is recognised
- Network controllers: UniFi, Omada and MikroTik; better recognition while scanning

## 0.6.0 - 2026-11-13

- An appearance of its own
- Monitoring: measured values right in the list
- 15 more notification services with instructions
- Virtualisation: VMware, XCP-ng, Hyper-V, Nutanix, oVirt and KVM next to Proxmox
- Renaming a device renames its monitors; serial number, model and firmware by SNMP into the device

## 0.5.0 - 2026-11-13

- A clearer interface
- Active Directory: fetch the certificate from the DC, test step by step
- Proxmox: guided setup; reports for single devices

## 0.4.0 - 2026-11-13

- Sensors on device values, Proxmox VE and Backup Server, network drives (SMB)
- Planned reports by e-mail, backup and restore in the browser
- Two-factor sign-in; manual as PDF and help in the app

## 0.3.0 - 2026-11-12

- Nightly light scan with notice of new devices, printers, switches and NAS by SNMP
- Monitor Docker containers and databases, network map
- Sign-in with Active Directory, rights per location, scan agent for branch offices

## 0.2.0 - 2026-11-12

- Monitoring: checks, alarms by e-mail, Telegram and webhook, certificates, maintenance windows
- Inventory: suggestions while typing and bulk edit

## 0.1.0 - 2026-11-12

- The first version: network scan, device recognition and inventory
