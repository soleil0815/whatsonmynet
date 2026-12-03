# Integrations – what WhatsOnMyNet depends on

The list the monthly interface check works from (scheduled task "WhatsOnMyNet: Schnittstellen der Hersteller prüfen",
or run by hand). Every system WhatsOnMyNet reads, every format it understands and every platform it runs on – with the
code that depends on it and where its changes are announced.

**Keep it current:** a pull request that adds or changes an integration also adds or changes its row here. The result
of each check (date, versions seen, open points) goes to `.github/integrations-check.md`.

What to look for each month: new major/API versions, endpoints or fields deprecated or removed (with dates), new
sign-in rules (tokens, scopes, TLS, signing), changed defaults, new device generations or OS releases that answer
differently – and whether the code below is affected. Old and new versions must keep working side by side.

## 1. Hypervisors and backup

| System | Code | What is used | Watch |
|---|---|---|---|
| Proxmox VE | `src/proxmox.js`, `src/pools.js` | `/api2/json`: cluster/resources, cluster/status, cluster/ceph/status, nodes/*/disks/zfs (+ /{pool}), nodes/*/tasks (pending updates read from the log of the `aptupdate` task), nodes/*/certificates/info, access/permissions; token `PVEAPIToken`; role PVEAuditor; pinned certificate (from 9.3 the cluster CA renews itself, `pvecm ca rotate`) | pve.proxmox.com roadmap and release notes, API viewer |
| Proxmox Backup Server | `src/proxmox.js` | status/datastore-usage, admin/datastore/*/groups, tasks; token `PBSAPIToken`; role Audit | pbs roadmap |
| VMware vCenter/ESXi | `src/virt.js` | SOAP vSphere Web Services API: `POST /sdk`, `SOAPAction: urn:vim25/6.7`, SessionManager.Login, RetrievePropertiesEx | Broadcom release notes, vSphere Web Services SDK (vim25 compatibility) |
| XCP-ng / XenServer, Nutanix Prism, oVirt/OLVM | `src/virt.js` | XO/XAPI (`/jsonrpc`, session.login_with_password, *.get_all_records), Prism Element `/api/nutanix/v2.0` (hosts, vms, storage_containers; Basic auth), oVirt REST `/ovirt-engine/api` `Version: 4` | vendor API docs, end-of-life notices; Nutanix legacy APIs (v1/v2/v3) deprecated after end of 2026 (KB-18027) - v4 is the way forward |
| Hyper-V | `src/hostscripts/womn-hyperv.ps1` | Get-VM, Cluster Shared Volumes | Windows Server release notes |
| KVM/libvirt | `src/hostscripts/womn-libvirt.sh` | `virsh -r` | libvirt news |
| TrueNAS (SCALE/CE 25.04+) | `src/truenas.js`, `src/lib/wsrpc.js` | JSON-RPC 2.0 over WebSocket `/api/current`: auth.login_ex (`API_KEY_PLAIN`), system.info, pool.query, alert.list, replication.query; user with role Read-Only Administrator | TrueNAS API docs (api.truenas.com): method/field changes per version; REST v2.0 removed in 27 (formerly announced as 26); auth.login/auth.login_with_api_key deprecated in 27 - auth.login_ex stays |
| Ceph (own cluster) | `src/ceph.js` | Dashboard REST `Accept: application/vnd.ceph.api.v1.0+json`: POST /api/auth, GET /api/health/minimal, POST /api/auth/logout; dashboard role read-only | Ceph release notes (dashboard API versions, health/minimal fields) |
| Veeam Backup & Replication | `src/veeam.js` | REST `x-api-version: 1.3-rev0` (VBR 13), falling back to `1.1-rev0` (VBR 12) when the server answers "Unsupported RESTAPI version"; the revision that worked is asked first, the newest again once a day; `/api/oauth2/token`, `/api/v1/jobs/states`, `/api/v1/backup…`, `/api/v1/server…`; role Veeam Backup Viewer | Veeam REST API reference: supported revisions per VBR version - VBR 13 lists 1.1-rev0 as deprecated (1.3-rev0…rev3 current; no removal date yet) |

## 2. Cloud and SaaS (`src/cloud.js`)

| System | What is used | Watch |
|---|---|---|
| AWS | SigV4 (own code), STS GetCallerIdentity, EC2 `Version=2016-11-15` DescribeInstances/DescribeInstanceStatus, RDS DescribeDBInstances, ELBv2 DescribeTargetGroups/DescribeTargetHealth, CloudWatch DescribeAlarms/GetMetricData, Cost Explorer GetCostAndUsage | AWS what's new, SDK changelogs, IAM action renames, regional endpoint changes |
| Azure | ARM `api-version=` 2022-12-01 (subscription), 2022-10-01 (Resource Health), 2024-07-01 (Compute), 2021-11-01 (SQL), flexibleServers, 2023-07-12-preview with fallback to 2019-05-05-preview (Alerts Management), 2023-10-01 (Metrics), 2022-12-01 (PostgreSQL flexible), 2023-12-30 (MySQL flexible), 2023-03-01 (Cost Management); OAuth client credentials | Azure REST API reference: deprecated api-versions (preview versions especially), Entra ID sign-in changes |
| Google Cloud | service account JWT → `oauth2.googleapis.com`, Compute v1 aggregated instances, Cloud SQL Admin v1, Monitoring v3 timeSeries (`compute…/cpu/utilization`, `cloudsql…/cpu|disk/utilization`) | Google Cloud release notes, metric deprecations |
| Microsoft 365 | Graph v1.0: `/admin/serviceAnnouncement/healthOverviews`, `/issues`, `/subscribedSkus`; permissions ServiceHealth.Read.All, Organization.Read.All | Graph changelog, permission changes |
| GitHub (update check, `src/updatecheck.js`) | REST `GET /repos/{owner}/{repo}/releases/latest`, `X-GitHub-Api-Version: 2022-11-28` (fields tag_name, published_at, body) | GitHub changelog: REST API versions (2026-03-10 has breaking changes; 2022-11-28 supported at least until March 2028) |

## 3. Devices and hardware

| System | Code | Watch |
|---|---|---|
| Network controllers: UniFi Network (internal API with user and password: `/api/auth/login` or `/api/login`, `/proxy/network/api/s/{site}/stat/device` and `stat/health`, cookie + X-CSRF-Token - not the official API with API key), TP-Link Omada (internal Web API v2: `/api/info`, `/{omadacId}/api/v2/login`, sites, devices; Csrf-Token - not the OpenAPI), MikroTik RouterOS REST (Basic auth; /system/resource, routerboard, identity, interface, wifi and wireless registration-table) | `src/netctl.js` | vendor release notes, API key / auth changes; restrictions of the internal APIs (MFA/SSO accounts); Omada 6.4 drops legacy-firmware devices |
| Firewalls: OPNsense REST API (Basic auth with API key and secret; GET `/api/routes/gateway/status`, `/api/core/firmware/status` - GET only, a POST would start a check -, `/api/ipsec/sessions/searchPhase1`, `/api/wireguard/service/show`, `/api/openvpn/service/searchSessions`; privileges are per page, none is read-only), pfSense REST API package pfSense-pkg-RESTAPI v2 by pfrest (Basic auth, privileges per endpoint and method; `/api/v2/system/version`, `/api/v2/status/gateways`, `ipsec/sas`, `wireguard/peers` - carries the preshared key, dropped -, `openvpn/servers`, `openvpn/clients`) | `src/firewall.js` | OPNsense release notes (API and ACL changes, snake_case/camelCase routes), supported pfSense versions of the package, its v2 → v3 plans; Netgate's own API, should there be one |
| Redfish: iDRAC, iLO, XClarity, Supermicro, iRMC | `src/redfish.js` | DMTF schema (Thermal → ThermalSubsystem, Power → PowerSubsystem, Sensors, EnvironmentMetrics) - read per part with fallback (HPE iLO 7 1.18.01 removed PowerSupplies from Power), vendor firmware notes (iDRAC10, XCC3) |
| SNMP: Printer-MIB, Host-Resources, IF-MIB (64-bit counters, port load), Bridge/Q-Bridge, LLDP, UPS-MIB/APC, Synology/QNAP MIBs | `src/scan/*`, `src/snmpdevices.js`, `src/printers.js` | changed OIDs in new firmware of common devices |
| SNMP traps (v1/v2c, informs), known trap OIDs | `src/events.js` (`KNOWN_TRAPS`) | net-snmp changes; SNMPv3 traps (not yet supported) |

## 4. Messages: syslog, Windows events, event rules

| What | Code | Watch |
|---|---|---|
| Syslog RFC 3164/5424 over UDP, TCP (RFC 6587, both framings), TLS (RFC 5425) | `src/events.js` | senders that frame differently |
| NXLog (Community and Enterprise Agent): default line format `date host LEVEL id text`, readable `[id] [log] text` via `to_syslog_bsd()`, JSON via `to_json()`; field names EventID, SourceName, Channel, Hostname, Severity, EventType, AccountName/Domain, TargetUserName | `src/events.js` (`windowsFields`, `NX_LINE`), manual "Windows-Ereignisse" | NXLog release notes: changed default output, renamed fields; NXLog Agent 6 sends key-value `raw_event` without the `Exec` lines of the manual |
| Code page: UTF-8 mixed with Windows-1252 | `src/events.js` (`decodeText`) | – |
| rsyslog, Synology Log Center (sending), switches/firewalls (remote syslog) | manual | default formats in new releases |
| Windows event ids in ready-made rules: Defender 1116/1117/5001, SRP 865-868, AppLocker 8004/8007, App Control for Business 3077 (CodeIntegrity), 4740, 4728/4732/4756, 4720, 1102, System 104, 7045, 4698, 4625, PowerShell 4104/4100 (warnings) | `public/js/views/eventrules.js` (`RULE_PRESETS`) | Microsoft docs: ids moved, renamed sources, new Defender/AppLocker/App Control events |
| Default noise list of Windows event ids not taken on new installations (`WIN_NOISE`) | `src/settings.js` | Microsoft docs: ids reused by other sources (like 8004 for AppLocker), ids that became important |
| Labels in the text of Windows sign-in events 4625/4740/4771/4776 (German and English: Kontoname/Account Name, Anmeldetyp/Logon Type, Unterstatus/Sub Status, Quellnetzwerkadresse/Source Network Address …) and their status/Kerberos codes | `src/lib/winlogon.js` | renamed labels in new Windows releases, new status codes |
| Text of common device messages used by presets (sshd "Failed password/Invalid user", "Port N … down/up", UPS "on battery") | `RULE_PRESETS` | OpenSSH log wording changes |

## 5. Computers (scripts without an agent)

| What | Code | Watch |
|---|---|---|
| Windows script (Windows PowerShell 5.1): CIM/WMI classes, WMI classes MSFT_NetAdapter and MSFT_NetFirewallProfile (root/StandardCimv2), MSFT_PhysicalDisk + MSFT_StorageReliabilityCounter, MSFT_StoragePool with associated MSFT_VirtualDisk/MSFT_PhysicalDisk (Storage Spaces) (root/Microsoft/Windows/Storage), MSFT_MpComputerStatus (root/Microsoft/Windows/Defender) - deliberately not the modules (each run would log ~70 events 4104) -, Microsoft.Update.Session, Get-WinEvent, certificate store, schtasks; own checks (Checkmk local check format, ACL check) | `src/hostscripts/womn-host.ps1`, `setup.ps1.part` | Windows deprecated/removed features (WMIC, VBScript, PowerShell 2.0), new Windows / Server releases, TLS defaults |
| Linux script (POSIX sh): lsblk, `smartctl -j`, `zpool list -Hp` / `zpool status -p` (text read in `src/pools.js`), /proc/mdstat, journalctl, apt/dnf, /sys/class/hwmon and thermal, NUT/apcupsd, ufw/firewalld, reboot-required; own checks | `src/hostscripts/womn-host.sh` | smartmontools JSON changes, OpenZFS `zpool status` wording, distribution releases (Debian, Ubuntu LTS, RHEL family) |
| Checkmk local check format | `src/hostfacts.js` (`cleanChecks`) | Checkmk docs (format extensions) |

## 6. Checks and services (`src/monitor/*`)

Docker Engine API (min/max version, socket proxy), MySQL/MariaDB, PostgreSQL, Redis/Valkey, SMB (smbclient), mail
(SMTP/IMAP/POP3 with STARTTLS/TLS), DNS, LDAP/AD, NTP, Microsoft SQL Server (TDS prelogin), SIP OPTIONS (RFC 3261, UDP/TCP/TLS),
DICOM C-ECHO (PS3.7/PS3.8, Verification SOP class, implicit VR little endian) – `src/monitor/protocols.js`,
`services.js`, `docker.js`, `smb.js`. Watch: protocol/TLS defaults (e.g. TLS 1.0/1.1 removal), Docker API version window,
phone systems that stop answering OPTIONS without an account, DICOM devices that require TLS (not checked yet).

## 7. Notifications, sign-in, export

| What | Code | Watch |
|---|---|---|
| Telegram Bot API, Microsoft Teams (Workflows webhooks – the old Office 365 connectors are switched off; workflow addresses on `*.logic.azure.com` stopped on 2025-11-30 (MC1168342) and are refused, new ones are on `*.environment.api.powerplatform.com`), Slack, Discord, Google Chat, Mattermost, Rocket.Chat, Matrix, Signal, WhatsApp (CallMeBot), ntfy, Gotify, Pushover, Pushbullet, Home Assistant, Apprise, webhooks, SMTP | `src/monitor/notify.js`, `providers.js` | provider API/webhook changes and retirements |
| Active Directory / LDAP (LDAP signing, channel binding, LDAPS) | `src/auth/directory.js` | Microsoft AD hardening timelines |
| Prometheus text format, Grafana dashboard JSON | `src/metrics.js` | Prometheus exposition format (OpenMetrics), Grafana dashboard schema changes |

## 8. Runtime and platform

Node.js LTS plan (Dockerfile, `engines`), Express, better-sqlite3, net-snmp, ldapts, nodemailer, mysql2, pg (only breaking
changes and end of life – normal updates come from Dependabot and the patch-day security update), Docker base image
(node:alpine), browsers for the interface (no build step: modern JavaScript only).

## 9. New things worth connecting

Each month also look out for systems or features that many small and mid-sized networks use and that WhatsOnMyNet does
not read yet – report them as suggestions only (with why and how much work), never build them unasked. Ideas noted so
far: SNMPv3 traps, Wazuh forwarding of chosen messages, software inventory from the machine scripts.
