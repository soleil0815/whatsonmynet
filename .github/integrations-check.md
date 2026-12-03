# Integrations check – last result

Written by the monthly interface check (see `.github/integrations.md`). Each run updates the date, the versions seen,
the open points and the suggestions. The next run looks at what appeared since this date and re-rates every open point.

**Last check: 2026-12-03** (first full check of all systems)

## Versions seen

| Area | System | Version / API seen | Source | Affects WhatsOnMyNet |
|---|---|---|---|---|
| Hypervisors | Proxmox VE | 9.3 (2026-11-25): cluster CA renews itself, `pvecm ca rotate`, API token policy (new tokens only), `Pool.Audit` for a single pool, additive fields (`uid`, cluster id) | https://pve.proxmox.com/wiki/Roadmap | no code change; manual: fetch a pinned CA again after renewal/rotation |
| Hypervisors | Proxmox Backup Server | 4.2 (2026-04-29); 3.4 security support ended 2026-08 | https://pbs.proxmox.com/wiki/Roadmap | no |
| Hypervisors | VMware vSphere / VCF | 9.1.1 (2026-09-03); no deprecation of SOAP/vim25 found | https://blogs.vmware.com/cloud-foundation/2026/09/03/announcing-general-availability-of-vmware-cloud-foundation-9-1-1/ | no |
| Hypervisors | XCP-ng / Xen Orchestra | XCP-ng 8.3 LTS (support until 2028-11-30), 8.2 EOL 2025-09-16; XO 6.8 (2026-08-31) | https://docs.xcp-ng.org/releases | no |
| Hypervisors | Nutanix Prism | v4 API GA since PC 2024.3 / AOS 7.0; legacy APIs (v1/v2/v3) deprecated after end of 2026, not removed on that date | https://next.nutanix.com/ahv-virtualization-27/will-nutanix-discard-api-v1-v2-v3-44064 | **open** (see below) |
| Hypervisors | oVirt / OLVM | oVirt 4.5.7 (2025-12-17); OLVM 4.5 on OL8 fixes only until 2027-03 | https://endoflife.date/ovirt | no |
| Hypervisors | Hyper-V | Windows Server 2025; Windows Server 2028 in preview (WMIC/VBScript removed, PowerShell 5.1 deprecated) | https://learn.microsoft.com/windows-server/get-started/removed-deprecated-features-windows-server | open (PowerShell 5.1, long term) |
| Hypervisors | libvirt | 12.10.0 (2026-12-01) | https://libvirt.org/news.html | no |
| Storage | TrueNAS | 25.10.8 stable; 27 (renamed from 26) RC.1 2026-10-06, release early 2026-12: REST removed, `auth.login_ex` + `API_KEY_PLAIN` stays | https://www.truenas.com/docs/scale/27/gettingstarted/deprecations/ | no (already JSON-RPC over WebSocket) |
| Storage | Ceph | Tentacle 20.2.4 / Squid 19.2.6 (2026-08-19); dashboard API v1.0 unchanged | https://ceph.io/en/news/blog/2026/v20-2-4-v19-2-6-combo-released/ | no |
| Backup | Veeam B&R | 13.2.0.193 (2026-12-01); REST 1.3-rev0…rev3 current, 1.1-rev0 (used) deprecated, still answered | https://helpcenter.veeam.com/references/vbr/13/rest/1.3-rev3/tag/SectionOverview, https://www.veeam.com/kb4738 | **open** (see below) |
| Cloud | AWS | EC2 2016-11-15, RDS 2014-10-31, ELBv2 2015-12-01, CloudWatch 2010-08-01 (Query protocol still supported), STS regional, Cost Explorer JSON 1.1 | https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch-protocols-faq.html | no |
| Cloud | Azure | Alerts Management 2023-07-12-preview (now used, fallback 2019-05-05-preview); SQL 2021-11-01 current (only 2014-04-01 retires 2027-06-30); Cost Management 2023-03-01 still fine (docs show 2026-06-01); mandatory MFA does not cover service principals | https://learn.microsoft.com/en-us/rest/api/monitor/alertsmanagement/alerts/get-all, https://learn.microsoft.com/rest/api/sql/retirement, https://learn.microsoft.com/entra/identity/authentication/concept-mandatory-multifactor-authentication | **changed in this PR** (Alerts Management) |
| Cloud | Google Cloud | Compute v1, Cloud SQL Admin v1, Monitoring v3 metrics GA; new organizations (since 2024-05-03) block service-account key creation by default | https://docs.cloud.google.com/resource-manager/docs/manage-baseline-constraints | no code change (setup note, see suggestions of the manual) |
| Cloud | Microsoft 365 Graph | v1.0 healthOverviews / issues / subscribedSkus unchanged (subscribedSkus least privilege LicenseAssignment.Read.All; Organization.Read.All is still needed for /organization) | https://learn.microsoft.com/graph/api/subscribedsku-list | no |
| Cloud | GitHub REST (update check) | 2026-03-10 has breaking changes; 2022-11-28 supported at least until 2028-03 | https://github.blog/changelog/2026-03-10-rest-api-version-2026-03-10-is-now-available/ | **changed in this PR** (version header named) |
| Devices | UniFi Network | 10.6 (2026-08-25); official Network API extended; internal API (used) not announced to go | https://blog.ui.com/article/introducing-unifi-network-10-6 | open (watch) |
| Devices | TP-Link Omada | Software Controller 6.3.0.111 (2026-10); 6.4 drops devices on legacy firmware | https://community.tp-link.com/en/business/kb/detail/412932 | no |
| Devices | MikroTik RouterOS | 7.22.2 stable (2026-04-23), 7.21.4 long-term; REST unchanged for the paths used | https://upgrade.mikrotik.com/routeros/7.21/CHANGELOG | no |
| Devices | Redfish (DMTF) | 2025.4; Thermal/Power deprecated in favour of the subsystems, not removed | https://redfish.dmtf.org/schemas/v1/Thermal.json | — |
| Devices | HPE iLO 7 | 1.25.00; 1.18.01 removed PowerSupplies from Power (now only PowerSubsystem) | https://servermanagementportal.ext.hpe.com/docs/redfishservices/ilos/ilo7/ilo7_changelog | **changed in this PR** |
| Devices | Dell iDRAC10 | 1.30.65.51 (deprecated-features page not readable) | https://www.dell.com/support/manuals/ (iDRAC10 1.30 user guide) | covered by the per-part fallback |
| Devices | Synology DSM | 7.3 (2025-10-08); no SNMP/MIB change | https://www.synology.com/en-global/company/news/article/dsm73 | no |
| Devices | QNAP QTS | 6.1.0 public beta (2026-11-20); no SNMP change in notes | https://www.qnap.com/en-us/release-notes/qts/ | no (watch old NAS-MIB) |
| Devices | net-snmp (npm) | 3.29.3 | https://www.npmjs.com/package/net-snmp | no |
| Messages | NXLog Agent | 6.17 (2026-12-02); field names unchanged; default `raw_event` key-value without `Exec` | https://docs.nxlog.com/agent/current/release-notes.html, https://docs.nxlog.com/agent/current/im/msvistalog.html | manual note added |
| Messages | NXLog Community Edition | 3.2 latest, "no official support" | https://docs.nxlog.com/userguide/deploy/life-cycle.html | no |
| Messages | Defender / AppLocker / App Control | 1116/1117/5001, 8004/8007 unchanged; App Control block event 3077 (CodeIntegrity/Operational) | https://learn.microsoft.com/en-us/defender-endpoint/troubleshoot-microsoft-defender-antivirus, https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/operations/event-id-explanations | **preset added in this PR** (3077) |
| Messages | NTLM auditing | KB5064479: new channel Microsoft-Windows-NTLM/Operational (4020-4023, 4030-4033); 4776 unchanged | https://support.microsoft.com/help/5064479 | no |
| Messages | OpenSSH | 10.6p2 (2026-11-05); "Failed password"/"Invalid user" unchanged; log tag `sshd-session` matched by source `sshd` | https://www.openssh.org/releasenotes.html | no |
| Messages | rsyslog | 8.2610.0 stable; 8.2612.0 planned 2026-12 | https://www.rsyslog.com/category/announcement/ | no |
| Computers | Windows | WMIC removed (24H2/25H2 2026-08 preview update); PowerShell 2.0 removed (2025); Windows PowerShell 5.1 deprecated (2026-11-17, KB5137172), PowerShell 7 in the box from the next release (end of 2027), 26H2 last with 5.1 on by default | https://support.microsoft.com/kb/5067470, https://support.microsoft.com/help/5065506, https://www.windowscentral.com/microsoft/windows-11/the-next-version-of-windows-will-be-the-first-to-ship-with-powershell-7-microsoft-confirms-powershell-5-1-is-now-deprecated | open (PowerShell 5.1, long term); WMIC/PS 2.0 not used |
| Computers | Linux | Debian 13, Ubuntu 26.04 LTS (apt 3.1, rust-coreutils), RHEL 10; dnf5 `updateinfo` = alias of `advisory` | https://documentation.ubuntu.com/release-notes/26.04/summary-for-lts-users/, https://dnf5.readthedocs.io/en/latest/commands/advisory.8.html | open (dnf5 count, unconfirmed) |
| Computers | smartmontools / OpenZFS | smartmontools 7.5; OpenZFS 2.4.x - no JSON / `zpool status` wording change found | https://github.com/openzfs/zfs/releases | no |
| Computers | Checkmk local checks | Werk #18107 (2.4.0p5): several spaces allowed, bad lines become an error service | https://werks.checkmk.com/werk/18107 | no |
| Checks | Docker Engine | 29.10 (API 1.57); minimum API back at 1.40 since 29.3; WhatsOnMyNet sends unversioned paths | https://docs.docker.com/engine/release-notes/29/ | no |
| Notifications | Microsoft Teams | Workflow addresses on `*.logic.azure.com` stopped 2025-11-30 (MC1168342); new ones on `*.environment.api.powerplatform.com` | https://patchmypc.com/kb/microsoft-breaking-change-to-teams-power-automate-webhooks/, https://learn.microsoft.com/en-us/answers/questions/5616429/power-automate-http-triggers-url-domain-change | **changed in this PR** |
| Notifications | Telegram / Slack / Matrix / Pushbullet / CallMeBot | Bot API 10.5; Slack incoming webhooks unchanged; Matrix v3 `/send` unchanged (matrix.org on MAS); Pushbullet 500 pushes/month free; CallMeBot new bot number | https://core.telegram.org/bots/api-changelog, https://docs.slack.dev/changelog/tags/deprecation, https://matrix.org/blog/2025/04/morg-now-running-mas/, https://www.callmebot.com/mov/ | no |
| Sign-in | AD / LDAP | Server 2025 DCs require LDAP signing by default (SASL without TLS only); WhatsOnMyNet uses simple bind over LDAPS/StartTLS | https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing | no |
| Export | Prometheus / Grafana | Prometheus 3.x accepts `text/plain; version=0.0.4`; Grafana schema v2 current, classic JSON (schemaVersion 39) still imports | https://prometheus.io/docs/prometheus/3.0/migration, https://grafana.com/docs/grafana/latest/observability-as-code/schema-v2/ | no |
| Runtime | Node.js | 24 Maintenance LTS (EOL 2028-04-30), 22 EOL 2027-04-30, 26 LTS since 2026-10-28; from 27 one release a year | https://github.com/nodejs/release#release-schedule | open (engines, 2027-04) |
| Runtime | Base image | node:24-alpine → Alpine 3.24 (supported until 2028-06-01); Alpine 3.21 EOL 2026-11-01 | https://alpinelinux.org/releases/ | no (digest pinned, Dependabot) |
| Runtime | Libraries | express 5, better-sqlite3 13, net-snmp 3, pg 8, ldapts 9, nodemailer 10, mysql2 3: no breaking major, no end of life | npm registry | no |
| Runtime | GitHub Actions | Node 20 removed from runners 2026-09-23; ubuntu-22.04 images end 2027-04-17 (not used) | https://github.blog/changelog/2026-09-24-node-20-is-no-longer-available-in-github-actions/ | no |

## Open points

| Point | Since | Due / watch | Source | What to do |
|---|---|---|---|---|
| Veeam REST 1.1-rev0 deprecated in VBR 13 - **done (next release)**: 1.3-rev0 first, 1.1-rev0 only for VBR 12 | 2026-12-03 | when VBR 12 is out of support: drop the fallback | https://helpcenter.veeam.com/references/vbr/13/rest/1.3-rev3/tag/SectionOverview | move to 1.3-rev x with fallback to 1.1-rev0; first read the 1.3 changelog (breaking changes under Jobs and Repositories) and build fake answers of both |
| Nutanix legacy APIs (Prism Element v2.0, used) deprecated after end of 2026 | 2026-12-03 | 2027-01 (unsupported, not removed) | https://next.nutanix.com/ahv-virtualization-27/will-nutanix-discard-api-v1-v2-v3-44064 (KB-18027) | larger change: read clusters, VMs and storage through v4 (clustermgmt / vmm), keep v2.0 as fallback - needs a decision |
| Windows PowerShell 5.1 deprecated | 2026-11-17 | next Windows release (end of 2027) ships PowerShell 7 and makes 5.1 optional (on by default for new installs); removal later, no date | https://www.windowscentral.com/microsoft/windows-11/the-next-version-of-windows-will-be-the-first-to-ship-with-powershell-7-microsoft-confirms-powershell-5-1-is-now-deprecated | before 2027-10: test `womn-host.ps1`, `womn-hyperv.ps1` and setup under `pwsh` 7 as SYSTEM task; choose `powershell.exe` or `pwsh.exe` in the task |
| dnf5 (Fedora 41+): `updateinfo list --security \| wc -l` may count a table header | 2026-12-03 | unconfirmed - RHEL 10 family still on dnf 4 | https://dnf5.readthedocs.io/en/latest/commands/advisory.8.html | confirm on a Fedora system's real output, then count only advisory lines (with a test of both outputs) |
| UniFi / Omada internal APIs (user + password) | 2026-12-03 | no end announced | https://help.ui.com/hc/en-us/articles/30076656117655 | watch; official API with API key (UniFi) / OpenAPI (Omada) as a later option |
| Node.js `engines: >=22` | 2026-12-03 | Node 22 EOL 2027-04-30 | https://github.com/nodejs/release#release-schedule | raise to `>=24` in 2027-04 |

## Suggestions made (do not repeat unless something new)

| Date | Suggestion | Benefit | Effort | Source |
|---|---|---|---|---|
| (earlier) | SNMPv3 traps; Wazuh forwarding of chosen messages; software inventory from the machine scripts | see `.github/integrations.md` section 9 | – | – |
| 2026-12-03 | **built (next release)** - OPNsense/pfSense API: gateways/WAN state, VPN tunnels (IPsec, WireGuard, OpenVPN), pending firmware updates | the firewall and VPN are the single point of failure of a small office; today only recognised by its web interface | medium | https://docs.opnsense.org/development/api.html |
| 2026-12-03 | **built (next release)** - DICOM C-ECHO check for PACS, X-ray and ultrasound devices | medical practices: shows the imaging device accepts associations, not only an open port | small–medium | https://dicom.nema.org/medical/dicom/current/output/chtml/part04/sect_A.3.html |
| 2026-12-03 | **built (next release)** - SIP OPTIONS check for phone systems, trunks and IP phones (3CX, Asterisk, Fritz!Box) | phones are critical in practices and offices; port 5060 open says little | small | https://www.rfc-editor.org/rfc/rfc3261#section-11 |
