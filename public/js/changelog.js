// What changed, per version, in plain words for the users of the program (not for developers).
// The newest version first. Entries of 'next' belong to the version being built: in a released image they are shown
// under its version number (see whatsNew in views/about.js). At the next release they get their number here.
export const CHANGELOG = [
  { version: 'next', de: [
    'Ereignisregeln: Die Regel „FRITZ!Box: abgelehnte Anmeldung“ meldete Windows-Ereignisse, in denen die Quelle fehlt und das Wort „Logon“ steht. Regeln, die eine Quelle oder ein Protokoll, aber keine Ereignisnummer verlangen, treffen solche Meldungen nicht mehr',
    'Webseiten: Die Regel „viele abgelehnte Zugriffe“ meldet nur noch, wenn eine Adresse immer wieder dieselbe Seite aufruft, also jemand Passwörter probiert. Scanner, die viele verschiedene Adressen je einmal abfragen, lösen sie nicht mehr aus. Vorhandene Regeln werden umgestellt, wenn ihr Ausdruck unverändert ist',
    'Webseiten: neue fertige Regel „geheime Datei ausgeliefert“ - meldet, wenn eine .env oder ein .git-Ordner wirklich herausgegeben wurde. Im Handbuch steht, wie der Proxy solche Aufrufe von vornherein abweist',
    'Ereignisregeln: „Gesammelt“ gilt jetzt auch für Regeln, die erst ab mehreren Treffern melden. „Suche nach Lücken“ ist neu auf eine Nachricht am Tag voreingestellt',
  ], en: [
    'Event rules: the rule "FRITZ!Box: refused sign-in" reported Windows events that name no source and contain the word "logon". Rules that ask for a source or a log but no event id no longer match such messages',
    'Websites: the rule "many refused requests" now only notifies when one address asks for the same page again and again, that is, someone is trying passwords. Scanners that ask for many different addresses once each no longer set it off. Existing rules are changed over if their expression is unchanged',
    'Websites: new ready-made rule "secret file handed out" - notifies when a .env or a .git folder was really given out. The manual shows how the proxy turns such requests away from the start',
    'Event rules: "collected" now also holds for rules that notify only from several matches. "Looking for holes" is newly preset to one notification a day',
  ] },
  { version: '0.74.0', date: '2027-01-01', de: [
    'Ereignisregeln: Die Liste zeigt bei jeder Regel, ab wie vielen Treffern sie meldet - so, wie es gerade eingestellt ist. Die Zahlen stehen deshalb nicht mehr im Namen der fertigen Regeln; vorhandene Regeln mit unverändertem Namen werden umbenannt, auch im Betreff ihrer Nachrichten',
    'Ereignisregeln: Fertige Regeln sind nach System geordnet, in der Auswahl und in der Liste - Windows, Linux und NAS, Webseiten und Reverse Proxy, FRITZ!Box, Switches und USV',
  ], en: [
    'Event rules: the list shows for every rule from how many matches it notifies - as it is set at the moment. So the names of the ready-made rules no longer carry numbers; existing rules with an unchanged name are renamed, also in the subject of their notifications',
    'Event rules: ready-made rules are sorted by system, in the choice and in the list - Windows, Linux and NAS, websites and reverse proxy, FRITZ!Box, switches and UPS',
  ] },
  { version: '0.73.0', date: '2026-12-31', de: [
    'FRITZ!Box mit Benutzer: Portfreigaben aus dem Internet stehen am Gerät, und eine neue oder geänderte wird gemeldet - auch eine, die ein Gerät selbst geöffnet hat. Vorhandene gelten beim ersten Auslesen als bekannt. Reine IPv6-Freigaben nennt die FRITZ!Box dabei nicht',
    'FRITZ!Box mit Benutzer: WhatsOnMyNet warnt, wenn die Oberfläche der Box aus dem Internet erreichbar ist, und übernimmt ihr Ereignisprotokoll in die Meldungen, z. B. abgelehnte Anmeldungen',
    'Geräte: SNMP-Zugang und FRITZ!Box-Benutzer stehen jetzt gemeinsam unter „Bearbeiten“ im Bereich Zugangsdaten',
    'OPNsense (ab 26.1) und pfSense: Portfreigaben mit Schnittstelle, Ziel und Quelle, neue und geänderte werden gemeldet. Dafür braucht der Benutzer ein Recht mehr, es steht in der Anleitung der Verbindung',
    'Meldungen: fertige Regeln für Webseiten hinter einem Reverse Proxy (Nginx Proxy Manager, nginx, Traefik, Caddy, Apache, HAProxy) - viele Anmeldeversuche (Nextcloud, WordPress, Vaultwarden, Proxmox und andere), viele abgelehnte Zugriffe, Suche nach Lücken wie .env oder wp-login.php, viele Serverfehler. Regeln können dafür je Schlüssel zählen, z. B. je Besucheradresse. Einrichtung im Handbuch',
    'Meldungen: fertige Regel für fehlgeschlagene Anmeldungen am NAS (Synology, QNAP, TrueNAS, Unraid, openmediavault), gezählt je Adresse',
    'Ereignisregeln: Fertige Regeln lassen sich in der Liste nicht mehr versehentlich löschen und mit einem Klick auf die ursprünglichen Bedingungen zurücksetzen',
  ], en: [
    'FRITZ!Box with a user: port forwards from the internet are shown on the device, and a new or changed one is reported - also one a device opened by itself. Those that exist count as known at the first reading. The FRITZ!Box does not list permissions for IPv6 only',
    'FRITZ!Box with a user: WhatsOnMyNet warns when the web interface of the box can be reached from the internet, and takes its event log into the messages, e.g. refused sign-ins',
    'Devices: SNMP access and FRITZ!Box user are now together under "Edit", in the section Access data',
    'OPNsense (from 26.1 on) and pfSense: port forwards with interface, target and source, new and changed ones are reported. The user needs one more privilege for this, it is in the guide of the connection',
    'Messages: ready-made rules for websites behind a reverse proxy (Nginx Proxy Manager, nginx, Traefik, Caddy, Apache, HAProxy) - many sign-in attempts (Nextcloud, WordPress, Vaultwarden, Proxmox and others), many refused requests, looking for holes such as .env or wp-login.php, many server errors. For this, rules can count per key, e.g. per address of the visitor. How to set it up is in the manual',
    'Messages: ready-made rule for failed sign-ins at a NAS (Synology, QNAP, TrueNAS, Unraid, openmediavault), counted per address',
    'Event rules: ready-made rules can no longer be deleted by accident in the list, and one click puts the original conditions back',
  ] },
  { version: '0.72.0', date: '2026-12-31', de: [
    'Benachrichtigungen: neuer Kanal „Synology Chat“ - Alarme auf der eigenen Synology und per Chat-App auf dem Handy, ohne fremden Chat-Dienst. Webhook-Adresse einfügen genügt; ein selbst ausgestelltes Zertifikat oder eins der eigenen CA wird beim Speichern gemerkt',
  ], en: [
    'Notifications: new channel "Synology Chat" - alarms on your own Synology and through the Chat app on the phone, without a chat service of others. Pasting the webhook address is enough; a self-signed certificate or one of your own CA is remembered when saving',
  ] },
  { version: '0.71.0', date: '2026-12-31', de: [
    'Meldungen: Warnung, wenn ein Rechner läuft, aber keine Meldungen mehr schickt - etwa weil NXLog abgestürzt ist oder jemand die Protokollierung ausgeschaltet hat. Beachtet werden nur Absender, die sonst regelmäßig melden; mehrere kommen in einer Nachricht. Abschaltbar unter Meldungen → Empfang einstellen und je Absender',
  ], en: [
    'Messages: a warning when a computer runs but sends no messages any more - because NXLog has crashed or someone switched logging off. Only senders that normally send regularly are watched; several come in one notification. Can be switched off under Messages → Receiving settings and per sender',
  ] },
  { version: '0.70.0', date: '2026-12-26', de: [
    'FRITZ!Box, Liste der angemeldeten Geräte: Repeater und andere Geräte mit mehreren MAC-Adressen werden jetzt im Inventar erkannt. Die zweite Adresse steht am Gerät unter „Weitere MAC-Adressen“. Stimmt nur die IP-Adresse überein, steht das als Hinweis dabei',
  ], en: [
    'FRITZ!Box, list of devices signed in: repeaters and other devices with several MAC addresses are now recognised in the inventory. The second address is shown on the device under "Further MAC addresses". When only the IP address is the same, it says so as a hint',
  ] },
  { version: '0.69.0', date: '2026-12-26', de: [
    'FRITZ!Box mit eigenem Benutzer (freiwillig): Auf der Geräteseite hinterlegst du unter Internetleitung einen Benutzer der FRITZ!Box. Dann kommen Störabstand und Dämpfung der DSL-Leitung, FRITZ!OS-Updates und die Liste der angemeldeten Geräte dazu, mit Verweis ins Inventar. Geräte ohne Hostnamen bekommen den aus der FRITZ!Box. Nur lesend, das Kennwort liegt verschlüsselt, die Verbindung ist verschlüsselt und an diese Box gebunden',
  ], en: [
    'FRITZ!Box with a user of its own (optional): on the device page, under Internet line, you enter a user of the FRITZ!Box. Then the noise margin and attenuation of the DSL line, FRITZ!OS updates and the list of devices signed in come along, linked to the inventory. Devices without a host name get the one from the FRITZ!Box. Read-only, the password is stored encrypted, the connection is encrypted and bound to this box',
  ] },
  { version: '0.68.0', date: '2026-12-26', de: [
    'FRITZ!Box: Auf der Geräteseite lässt sich die Internetleitung überwachen. WhatsOnMyNet liest jede Minute über UPnP, ob die Verbindung steht und seit wann, das Tempo der Leitung, den Verkehr und die öffentliche IP-Adresse - ohne Passwort und nur lesend. Sensoren für „Internetverbindung“ und „Tempo Download“ entstehen gleich mit, weitere (Upload, Auslastung, öffentliche IP bleibt gleich) legst du nach Bedarf an',
    'Handbuch: Der Abschnitt „Datenschutz und Freigabe“ ist kürzer und zeigt in einer Tabelle, welche Daten gespeichert werden und wie lange',
  ], en: [
    'FRITZ!Box: the internet line can be watched on the device page. Every minute WhatsOnMyNet reads over UPnP whether the connection is up and since when, the speed of the line, the traffic and the public IP address - without a password and read-only. Sensors for "Internet connection" and "download speed" are created right away, more (upload, load, public IP stays the same) as you need them',
    'Manual: the section "Privacy and approval" is shorter and shows in a table which data is kept and how long',
  ] },
  { version: '0.67.0', date: '2026-12-23', de: [
    'Eigener SNMP-Zugang für ein einzelnes Gerät: Im Inventar unter Mehr → SNMP-Zugang trägst du eine Community oder einen SNMPv3-Benutzer ein, die nur für dieses Gerät gelten - für Netze, in denen jedes Gerät eigene Zugangsdaten hat. Mit Test vor dem Speichern, verschlüsselt gespeichert; ohne Eintrag gelten wie bisher die Zugänge aus Einstellungen → Scan',
    'Neu unter Einstellungen → Datenschutz: ein fertiges Blatt für das Verzeichnis von Verarbeitungstätigkeiten (DSGVO). Gespeicherte Daten, Fristen, Empfänger und Schutzmaßnahmen trägt WhatsOnMyNet aus den Einstellungen selbst ein, den Rest ergänzt du und druckst es aus, mit Zeilen für die Unterschriften. Im Handbuch steht dazu, wer vor dem Einsatz zu beteiligen ist (keine Rechtsberatung)',
    'Handbuch: Empfehlungen, wie SNMP mit wenig Aufwand sicher wird - etwa nur die Adressen von WhatsOnMyNet zulassen (Master und Standby). Neuer Abschnitt Verschlüsselung: welche Daten mit welchem Verfahren gespeichert werden',
    'Wartung: neueste Pakete des Basis-Images (Alpine) - jede Version baut jetzt auf dem neuesten Basis-Image ihrer Node-Linie, wie die Sicherheitsupdates',
  ], en: [
    'SNMP access of its own for a single device: in the inventory under More → SNMP access you enter a community or an SNMPv3 user that applies to this device only - for networks where every device has its own access data. With a test before saving, stored encrypted; without an entry the accesses of Settings → Scan apply as before',
    'New under Settings → Privacy: a sheet ready for the record of processing activities (GDPR). WhatsOnMyNet fills in the data kept, periods, recipients and protective measures from its settings, you add the rest and print it, with lines for the signatures. The manual says who to involve before use (no legal advice)',
    'Manual: recommendations for making SNMP safe with little effort - e.g. allowing only the addresses of WhatsOnMyNet (master and standby). New section on encryption: which data is stored with which method',
    'Maintenance: newest packages of the base image (Alpine) - every version now builds on the newest base image of its Node line, as the security updates do',
  ] },
  { version: '0.66.1', date: '2026-12-17', de: [
    'Wartung: Bibliotheken aktualisiert, darunter helmet 9 (setzt die Sicherheits-Header der Oberfläche - sie bleiben gleich)',
  ], en: [
    'Maintenance: libraries updated, among them helmet 9 (sets the security headers of the interface - they stay the same)',
  ] },
  { version: '0.66.0', date: '2026-12-15', de: [
    'Windows-Ereignisse, die ein Rechner noch einmal schickt (NXLog nach einem Absturz oder Ausschalten des Rechners), werden erkannt: Sie stehen unter Meldungen mit dem Hinweis „nachgeschickt“ und ihrer eigenen Zeit und lösen keine Regel und keine Überwachung mehr aus. Bisher sahen tagealte Fehlanmeldungen wie neue aus und konnten eine Regel wie „10 in 10 Minuten“ auslösen',
    'Anmeldefehler: Kontonamen mit Leerzeichen (etwa ein am Anmeldebildschirm eingetippter voller Name) werden ganz gezeigt, nicht nur das erste Wort; der Unterstatus aus dem deutschen Windows („Unterstatus::“) wird gelesen - statt „Anmeldung fehlgeschlagen“ steht wieder „falsches Kennwort“ oder „Benutzer unbekannt“ da',
  ], en: [
    'Windows events a computer sends once more (NXLog after a crash or the computer being switched off) are recognised: they show under Messages marked "sent again" with their own time and start no rule and no monitor any more. So far failed logons days old looked new and could set off a rule such as "10 in 10 minutes"',
    'Failed logons: account names with spaces (e.g. a full name typed at the sign-in screen) are shown whole, not only the first word; the sub status of the German Windows ("Unterstatus::") is read - instead of "logon failed" it says "wrong password" or "unknown user" again',
  ] },
  { version: '0.65.0', date: '2026-12-13', de: [
    'Meldungen bei großen Mengen (Lasttest mit 3,6, 20 und 50 Millionen Meldungen): Der Suchindex ist jetzt in Teile geteilt, einen je Tag. Alte Meldungen nehmen ihre Wörter nicht mehr einzeln aus dem Index, ihr Teil verschwindet als Ganzes, sobald seine Meldungen weg sind. Bisher musste der Index danach seine Reste zusammenführen und hielt den Server dabei an: bei 20 Millionen bis zu 3,5 Sekunden, jetzt höchstens 0,15. Der Index von vor dem Update bleibt der erste Teil, bis seine Meldungen weg sind - nichts wird neu aufgebaut',
    'Auch die Liste der Treffer und die Zahlen im Kopf der Meldungsseite werden in einem Hintergrund-Thread ermittelt - bei 20 Millionen hielt ein häufiges Suchwort den Server bisher fast eine halbe Sekunde an. Eine neue Suche bricht die noch laufende Zeitleiste der alten ab',
    'Aufräumen alter Meldungen: Das Übertragen in die Datenbankdatei (Checkpoint) übernimmt ein eigener Thread, Platz und leere Zählungen werden in kleinen Stücken freigegeben. Ein Aufräumschritt hielt den Server bei 20 Millionen bisher bis zu 3,7 Sekunden an, jetzt bis zu 0,22 (50 Millionen: 0,48 statt 4,5)',
    'Handbuch und README: Systemanforderungen (Prozessor, RAM, Platz) je Menge gespeicherter Meldungen, mit Messwerten',
    'Diagnosepaket: Teile des Suchindex und ob die Threads für Suche und Checkpoints laufen',
  ], en: [
    'Messages in large amounts (load test with 3.6, 20 and 50 million messages): the search index is now split into parts, one per day. Old messages no longer take their words out of the index one by one, their part goes as a whole once its messages are gone. So far the index then had to merge what was left and held up the server meanwhile: with 20 million for up to 3.5 seconds, now at most 0.15. The index from before the update stays as the first part until its messages are gone - nothing is built again',
    'The list of hits and the figures at the top of the messages page are worked out in a background thread too - with 20 million, a common search word held up the server for almost half a second so far. A new search ends the timeline of the old one still being counted',
    'Cleaning up old messages: copying into the database file (checkpoint) is done by a thread of its own, space and empty counts are given back in small pieces. A cleanup step held up the server for up to 3.7 seconds with 20 million so far, now up to 0.22 (50 million: 0.48 instead of 4.5)',
    'Manual and README: system requirements (processor, RAM, space) per amount of stored messages, with measurements',
    'Diagnostic package: parts of the search index and whether the threads for search and checkpoints are running',
  ] },
  { version: '0.64.2', date: '2026-12-13', de: [
    'Meldungen: Die Suche nach einem häufigen Wort oder einer häufigen Ereignis-ID (z. B. netlogon, 4624) hielt den ganzen Server an, bis die Zeitleiste über der Liste gezählt war - bei vielen Meldungen mehrere Sekunden, in denen keine Seite antwortete („Der Server antwortet nicht“). Die Zeitleiste wird jetzt in einem eigenen Hintergrund-Thread gezählt; der Server bleibt ansprechbar, die Liste erscheint sofort, die Zeitleiste folgt',
  ], en: [
    'Messages: searching for a common word or event id (e.g. netlogon, 4624) held up the whole server until the timeline above the list was counted - with many messages several seconds in which no page answered ("The server does not answer"). The timeline is now counted in a background thread of its own; the server stays responsive, the list appears at once, the timeline follows',
  ] },
  { version: '0.64.1', date: '2026-12-10', de: [
    'Sicherheitsupdates ohne Wartezeit: Findet der tägliche Scan im veröffentlichten Image eine schwere Lücke, für die es eine Korrektur gibt, erscheint das Sicherheitsupdate jetzt am selben Tag - nicht erst am Patchday',
    'Das Sicherheitsupdate am Patchday lief seit 0.64.0 nicht durch: Zwei Tests scheiterten am veröffentlichten Stand (ein Linux-Test suchte auf dem Build-Rechner echte Paket-Updates und brauchte zu lange). Behoben - ab dieser Version laufen die Sicherheitsupdates wieder',
  ], en: [
    'Security updates without waiting: when the daily scan finds a serious vulnerability with a fix in the published image, the security update now appears the same day - not only on patch day',
    'The security update on patch day did not get through since 0.64.0: two tests failed on the released code (a Linux test searched for real package updates on the build machine and took too long). Fixed - from this version on the security updates run again',
  ] },
  { version: '0.64.0', date: '2026-12-08', de: [
    'Ausfallsicherung: Rechner-Skripte, Hyper-V-/libvirt-Skripte und Scan-Agenten kennen jetzt auch den Standby (Adresse und Schlüssel nennt ihnen der Master). Ist der Master nicht erreichbar, senden sie an den Standby, sobald er übernommen hat - bisher meldete er nach 15 Minuten jeden Rechner als „keine Meldung“. Wird der Standby zum Master gemacht, muss nichts neu verteilt werden. Am Master zeigt Einstellungen → Ausfallsicherung, unter welcher Adresse sie den Standby erreichen',
    'Nach dem Start oder einer Übernahme zählt das Schweigen von Rechner-Skripten und Hyper-V-/libvirt-Skripten erst ab dann - bisher meldete ein Server, der länger aus war, sofort alle Rechner als „keine Meldung“',
  ], en: [
    'Failover: machine scripts, Hyper-V/libvirt scripts and scan agents now know the standby too (the master tells them its address and key). When the master cannot be reached, they send to the standby as soon as it has taken over - so far it reported every machine as "no report" after 15 minutes. When the standby is made master, nothing has to be rolled out again. On the master, Settings → Failover shows the address at which they reach the standby',
    'After a start or a takeover, the silence of machine scripts and Hyper-V/libvirt scripts counts only from then on - so far a server that had been off for a while reported every machine as "no report" at once',
  ] },
  { version: '0.63.0', date: '2026-12-08', de: [
    'HTTPS-Zertifikat wechseln, ohne Skripte neu zu verteilen: Hat das neue Zertifikat einen anderen Schlüssel, wird es erst vorbereitet. WhatsOnMyNet teilt den neuen Schlüssel vorab allen mit, die dem jetzigen vertrauen - Rechner-Skripte, Hyper-V-/libvirt-Skripte, Scan-Agenten und dem Standby. Einstellungen → HTTPS zeigt, wer ihn schon kennt; dann wechselst du per Klick. Bisher hörten sie nach einem Wechsel ohne Hinweis auf zu senden',
    'Neue Rechner-Skripte vertrauen immer dem Schlüssel des Zertifikats, auch bei einem hochgeladenen - auf Linux muss keine eigene Zertifizierungsstelle mehr installiert werden. Windows-Skripte vertrauen bei einem hochgeladenen Zertifikat zusätzlich wie bisher allem, was Windows vertraut (z. B. die Firmen-CA per Gruppenrichtlinie). Ältere Skripte bekommen das mit ihrem Selbst-Update',
    'Scan-Agenten und Hyper-V-Skripte arbeiten weiter, wenn sich das selbstsignierte Zertifikat mit demselben Schlüssel erneuert (z. B. nach einer neuen IP-Adresse des Servers) - bisher brachen sie dann ab. Hyper-V-Skripte: gilt für neu erzeugte',
    'Beim Wechsel des Zertifikats wird jetzt auch ein selbstsigniertes aufgehoben (*.bak im Ordner tls), nicht nur ein hochgeladenes',
  ], en: [
    'Change the HTTPS certificate without rolling out scripts again: if the new certificate has another key, it is prepared first. WhatsOnMyNet tells the new key in advance to everything that trusts the current one - machine scripts, Hyper-V/libvirt scripts, scan agents and the standby. Settings → HTTPS shows who knows it already; then you switch with a click. So far they stopped sending after a change without any hint',
    'New machine scripts always trust the key of the certificate, also of an uploaded one - on Linux no own certificate authority has to be installed any more. With an uploaded certificate, Windows scripts also trust what Windows trusts, as before (e.g. the company CA by group policy). Older scripts get this with their self-update',
    'Scan agents and Hyper-V scripts go on working when the self-signed certificate is renewed with the same key (e.g. after a new IP address of the server) - so far they stopped. Hyper-V scripts: applies to newly created ones',
    'When the certificate is changed, a self-signed one is now kept too (*.bak in the tls folder), not only an uploaded one',
  ] },
  { version: '0.62.3', date: '2026-12-07', de: [
    'Ausfallsicherung: Auf dem Standby lässt sich jetzt sein eigenes HTTPS-Zertifikat setzen (Einstellungen → HTTPS) - bisher war die Seite dort gesperrt. Jeder Server braucht eines für seinen eigenen Namen; es wird nie vom Master übernommen, die Kopplung bleibt bestehen',
  ], en: [
    'Failover: the standby\'s own HTTPS certificate can now be set there (Settings → HTTPS) - so far the page was locked. Every server needs one for its own name; it is never taken over from the master, the pairing stays',
  ] },
  { version: '0.62.2', date: '2026-12-05', de: [
    'Sicherheit: Eine Prüfung „Telefonanlage (SIP)“ über UDP an eine Broadcast-Adresse oder ein nicht erreichbares Netz beendete das ganze Programm (und nach jedem Neustart wieder) - jetzt ist sie einfach gestört, mit dem Grund',
    'Sicherheit: Die Datenbank-Prüfung MariaDB/MySQL prüft mit eingeschalteter Zertifikatsprüfung jetzt auch den Namen im Zertifikat, bevor sie sich anmeldet - bisher reichte ein gültiges Zertifikat für einen anderen Namen',
    'Sicherheit: Eine Sicherung einspielen bringt erneuerte Schlüssel von Hyper-V/KVM-Hosts, erneuerte Links von Statusseiten und den früheren Standort eines Scan-Agenten nicht mehr zurück (gibt es seinen heutigen Standort in der Sicherung nicht, bleibt er ausgeschaltet)',
    'Konten: Kennwort und Zwei-Faktor-Anmeldung des eigenen Kontos ändert ein Administrator nur noch unter „Mein Konto“ (mit seinem Kennwort), wie alle anderen auch - nicht mehr über die Benutzerliste',
    'Ein Absturz genau beim Schreiben des Zertifikats konnte eine leere Schlüsseldatei hinterlassen, mit der HTTPS danach nicht mehr ging - solche Reste werden jetzt nicht mehr übernommen',
    'Geräte zusammenführen löscht keine Prüfung eines anderen Geräts mehr, die zufällig dieselbe Adresse prüft, und nimmt die Anbindungen (Hypervisor, Firewall …) des zusammengeführten Eintrags mit',
    'Ein versehentlich gelöschtes Gerät lässt sich aus dem letzten Scan gleich wieder übernehmen; ein gelöschter Server zeigt seine Hardware nicht mehr bei einem neuen Gerät',
    'Port-Auslastung: Nach einer einzelnen ausgefallenen Abfrage zeigte der NAS-Port einmal die doppelte Last (Fehlalarm „Auslastung ≥ 80 %“) - jetzt gibt es dann einmal keinen Wert',
    'Bedienung: Auf Standorte beschränkte Konten bekommen beim Gerät keinen Standort „Keiner“ mehr angeboten und auf der Scan-Seite einen klaren Hinweis, wenn ihre Standorte noch keine Subnetze haben; neue Konten sehen die Einführung „Was ist wo“ nicht mehr; Einzahl („1 Monitor gestört“), Texte und Übersetzungen verbessert',
  ], en: [
    'Security: a "Phone system (SIP)" check over UDP to a broadcast address or an unreachable network ended the whole program (and again after each restart) - now it is simply down, with the reason',
    'Security: the MariaDB/MySQL database check now also checks the name in the certificate (with the certificate check switched on) before it signs in - so far a valid certificate for another name was enough',
    'Security: restoring a backup no longer brings back renewed keys of Hyper-V/KVM hosts, renewed links of status pages or the former location of a scan agent (if its location of today is not in the backup, it stays switched off)',
    'Accounts: an administrator changes the password and two-factor sign-in of the own account only under "My account" (with the password), like everybody else - no longer through the user list',
    'A crash exactly while the certificate was written could leave an empty key file after which HTTPS no longer worked - such leftovers are no longer taken',
    'Merging devices no longer deletes a check of another device that happens to check the same address, and takes the connections (hypervisor, firewall …) of the merged entry along',
    'A device deleted by mistake can be adopted again from the last scan right away; a deleted server no longer shows its hardware on a new device',
    'Port load: after a single failed poll a NAS port showed twice its load once (false alarm "load ≥ 80 %") - now there is no value that one time',
    'Usability: accounts limited to locations are no longer offered the location "None" for a device and get a clear hint on the scan page when their locations have no subnets yet; new accounts no longer see the "what has moved" guide; singular ("1 monitor down"), texts and translations improved',
  ] },
  { version: '0.62.1', date: '2026-12-03', de: [
    'Protokoll: Das Entfernen alter Meldungen steht höchstens einmal pro Stunde im Protokoll, mit der Zahl seit dem letzten Eintrag - bisher alle 10 Minuten, und während der Speicherplatz an die Festplatte zurückging sogar jede Sekunde. Ein großes Aufräumen (kürzere Aufbewahrung, kleinere Grenze) steht weiter sofort drin',
  ], en: [
    'Log: removing old messages is written to the log at most once an hour, with the number since the last line - so far every 10 minutes, and while the space went back to the disk even every second. A large cleanup (shorter keeping, smaller limit) is still written at once',
  ] },
  { version: '0.62.0', date: '2026-12-03', de: [
    'Neue Prüfung „Telefonanlage (SIP)“: fragt Anlage, Trunk oder Telefon mit SIP OPTIONS über UDP, TCP oder TLS - ohne Anmeldung, es klingelt nichts. Zeigt, dass der SIP-Dienst wirklich antwortet, nicht nur dass Port 5060 offen ist; über UDP wird bei Verlust wiederholt, mit TLS auch das Zertifikat überwacht',
    'Neue Prüfung „Bildgebung (DICOM)“: Verbindung und C-ECHO („DICOM-Ping“) zu PACS, Röntgen- und Ultraschallgeräten, mit AE-Titel des Geräts und eigenem AE-Titel. Lehnt das Gerät ab, steht der Grund in der Meldung (z. B. eigener AE-Titel dort unbekannt); es werden keine Bilder oder Patientendaten abgefragt',
    'Neu: Firewalls OPNsense und pfSense anbinden (Hinzufügen → Netzwerk und Firewall). Gelesen wird nur mit GET: Internetleitungen mit Zustand, Latenz und Verlust, VPN-Tunnel (IPsec, WireGuard, OpenVPN) und bei OPNsense anstehende Firmware-Updates - je als Sensor mit Alarm. pfSense braucht das Paket pfSense-pkg-RESTAPI v2; Pre-Shared Keys werden nie gelesen oder gespeichert',
    'Inventar: Die Kachel „Netzwerk-Controller“ heißt jetzt „Netzwerk und Firewall“',
    'Veeam Backup & Replication 13: WhatsOnMyNet fragt die REST-API jetzt in ihrer aktuellen Fassung 1.3 ab (die bisher genutzte 1.1 ist in Veeam 13 abgekündigt); Veeam 12 wird weiter in Fassung 1.1 gelesen - das erkennt WhatsOnMyNet von selbst und versucht nach einem Update von Veeam einmal am Tag die neue Fassung. Die Seite des Veeam-Servers zeigt die Fassung und, bei Veeam 13, ob Windows oder Linux',
  ], en: [
    'New check "Phone system (SIP)": asks the phone system, trunk or phone with SIP OPTIONS over UDP, TCP or TLS - without signing in, nothing rings. Shows that the SIP service really answers, not only that port 5060 is open; over UDP lost requests are repeated, with TLS the certificate is watched too',
    'New check "Imaging (DICOM)": association and C-ECHO ("DICOM ping") to PACS, X-ray and ultrasound devices, with the AE title of the device and an own AE title. If the device refuses, the message says why (e.g. own AE title not known there); no images or patient data are asked for',
    'New: connect OPNsense and pfSense firewalls (Add → Network and firewall). Read with GET only: internet lines with state, latency and loss, VPN tunnels (IPsec, WireGuard, OpenVPN) and, on OPNsense, pending firmware updates - each as a sensor with alarm. pfSense needs the package pfSense-pkg-RESTAPI v2; pre-shared keys are never read or stored',
    'Inventory: the tile "Network controllers" is now called "Network and firewall"',
    'Veeam Backup & Replication 13: WhatsOnMyNet now asks the REST API in its current revision 1.3 (the 1.1 used so far is deprecated in Veeam 13); Veeam 12 is still read in revision 1.1 - WhatsOnMyNet notices this by itself and tries the new revision once a day after an update of Veeam. The page of the Veeam server shows the revision and, with Veeam 13, whether Windows or Linux',
  ] },
  { version: '0.61.1', date: '2026-12-03', de: [
    'Server-Hardware: HPE iLO 7 (ab Firmware 1.18) zeigt wieder Netzteile, Lüfter und Verbrauch - iLO 7 meldet die Netzteile nur noch unter „PowerSubsystem“, WhatsOnMyNet las dort bisher nur, wenn der ältere Teil „Power“ ganz fehlte. Jetzt wird je Angabe auf den neueren Teil zurückgegriffen, auch für die Leistung des Netzteils und den Verbrauch des ganzen Servers. Ältere Firmware wird gelesen wie bisher',
    'Microsoft Teams: Workflow-Adressen auf logic.azure.com hat Microsoft am 30.11.2025 abgeschaltet. Eine solche Adresse wird beim Einrichten mit einem klaren Hinweis abgelehnt, und schlägt das Senden über einen bestehenden Kanal mit alter Adresse fehl, sagt die Meldung, was zu tun ist (neue Adresse des Workflows kopieren, sie enthält powerplatform.com)',
    'Neue fertige Ereignisregel: App Control for Business (Nachfolger von AppLocker) hat ein Programm blockiert (3077, CodeIntegrity)',
    'Azure: Ausgelöste Warnungen von Azure Monitor werden mit der neueren Schnittstelle gelesen; wo sie noch fehlt, mit der bisherigen',
  ], en: [
    'Server hardware: HPE iLO 7 (firmware 1.18 and later) shows power supplies, fans and consumption again - iLO 7 lists the power supplies only under "PowerSubsystem", and WhatsOnMyNet read there only when the older part "Power" was missing altogether. Now each value falls back to the newer part, also the output of a power supply and the consumption of the whole server. Older firmware is read as before',
    'Microsoft Teams: Microsoft switched off workflow addresses on logic.azure.com on 30 Nov 2025. Such an address is refused when setting up, with a clear hint, and when sending through an existing channel with an old address fails, the message says what to do (copy the new address of the workflow, it contains powerplatform.com)',
    'New ready-made event rule: App Control for Business (the successor of AppLocker) blocked a program (3077, CodeIntegrity)',
    'Azure: fired alerts of Azure Monitor are read with the newer interface; where it is not there yet, with the one used before',
  ] },
  { version: '0.61.0', date: '2026-11-30', de: [
    'Neu: Knopf „Hinzufügen“ oben im Menü - er fragt „Was möchtest du hinzufügen?“ und bietet alles auf einer Karte an: Netzwerk scannen, Gerät von Hand, Prüfung, Messwert, die vier Arten von Anbindungen, Rechner melden lassen und Meldungen empfangen. Jede Wahl öffnet den passenden Dialog an seiner Stelle; angeboten wird nur, was das eigene Konto darf',
    'Inventar: oben große Kacheln für Geräte, Virtualisierung und Sicherung, Netzwerk-Controller, Server-Hardware sowie Cloud und Dienste - jede mit ihrer Anzahl und rot, wie viele davon Probleme haben (wie die Filter „Mit Problemen“ und „Probleme“ der Listen). Ein Klick zeigt die Liste dazu',
    'Kurze Einführung: Nach dem Update zeigt WhatsOnMyNet einmal in vier Schritten, wo nach dem Umbau was steht (Weiter, Zurück, Überspringen). Wer sie gesehen oder übersprungen hat, bekommt sie nicht wieder; unter Hilfe lässt sie sich erneut zeigen',
  ], en: [
    'New: button "Add" at the top of the menu - it asks "What would you like to add?" and offers everything on one card: scan the network, device by hand, check, value, the four kinds of connections, let computers report and receive events. Each choice opens the right dialog in its place; only what one\'s own account may do is offered',
    'Inventory: large tiles at the top for devices, virtualisation and backup, network controllers, server hardware and cloud and services - each with its number and, in red, how many of them have problems (like the filters "With problems" and "Problems" of the lists). One click shows its list',
    'Short guide: after the update WhatsOnMyNet shows once, in four steps, where things are after the rebuild (Next, Back, Skip). Whoever has seen or skipped it does not get it again; under Help it can be shown again',
  ] },
  { version: '0.60.1', date: '2026-11-29', de: [
    'Überwachung: Die Liste passt wieder ins Fenster - lange Namen und Adressen brechen um, die Leiste der letzten Prüfungen zeigt in schmaleren Fenstern nur die neuesten, darunter tritt die Spalte „Zertifikat“ zurück. Vorher wurde rechts abgeschnitten und es gab einen Rollbalken',
    'Überwachung: Wer „Nach Gruppe“ gewählt hatte, behält die Ansicht auch nach dem Update auf 0.60; ohne eigene Wahl startet die Liste nach Gruppe, sobald es Gruppen gibt, sonst nach Gerät',
  ], en: [
    'Monitoring: the list fits the window again - long names and addresses wrap, in narrower windows the bar of the latest checks shows only the newest, below that the column "Certificate" steps back. Before, the right side was cut off behind a scroll bar',
    'Monitoring: whoever had chosen "By group" keeps that view after the update to 0.60 too; without a choice of one\'s own the list starts by group as soon as there are groups, otherwise by device',
  ] },
  { version: '0.60.0', date: '2026-11-29', de: [
    'Aufgeräumt: alles geht jetzt vom Gerät aus. Das Menü hat statt 13 nur noch 8 Einträge, weil zusammensteht, was zusammengehört. Keine Daten gehen verloren - Geräte, Monitore, Sensoren und Anbindungen bleiben, wie sie sind; nur ihr Platz hat sich geändert',
    'Neue Seite „Überwachung“: Monitore und Sensoren in einer Liste, nach Gerät - was gestört ist, steht oben. Die Filter „Erreichbarkeit“ und „Messwerte“ zeigen das eine oder das andere („Messwerte“ ist die frühere Seite „Sensoren“). Was zu keinem Gerät gehört (eine Webseite draußen), steht unter „Ohne Gerät“; „Nach Zustand“ und „Nach Gruppe“ gibt es weiter',
    'Inventar → Anbindungen: Virtualisierung, Netzwerk-Controller, Server-Hardware und Cloud sind jetzt eine Liste im Inventar. Jede Anbindung gehört zu dem Gerät, das sie liest - beim Update ordnet WhatsOnMyNet sie über ihre Adresse zu (der Management-Chip dem Server über MAC oder Seriennummer). Passt keins, bleibt sie ohne Gerät in der Liste; „Gerät zuordnen“ wählt es von Hand. Cloud-Konten und Microsoft 365 sind Dienste ohne Gerät',
    'Geräteseite: neuer Reiter „Anbindungen“ mit dem Hypervisor (Knoten, VMs, Speicher), dem Management-Chip oder dem Controller des Geräts, und „Anbinden“ direkt am Gerät. Der Reiter „Überwachung“ zeigt jetzt auch die Werte, die über die Anbindung kommen (CPU und Speicher eines Proxmox-Knotens). Ein Access Point oder Switch zeigt „Verwaltet von …“ mit seinem Controller',
    'Alte Adressen und Lesezeichen (/monitoring/sensors, /virtualization, /controllers, /hardware, /cloud) führen von selbst an die neue Stelle; die Suche (Strg K) führt eine Anbindung zur Seite ihres Geräts. Das Handbuch erklärt den neuen Aufbau im Kapitel „So ist WhatsOnMyNet aufgebaut“',
  ], en: [
    'Tidied up: everything now starts from the device. The menu has 8 entries instead of 13, because what belongs together is together. No data is lost - devices, monitors, sensors and connections stay as they are; only their place has changed',
    'New page "Monitoring": monitors and sensors in one list, by device - what is down comes first. The filters "Reachability" and "Values" show the one or the other ("Values" is the former page "Sensors"). What belongs to no device (a website outside) is under "Without device"; "By state" and "By group" are still there',
    'Inventory → Connections: Virtualization, Network controllers, Server hardware and Cloud are now one list in the inventory. Each connection belongs to the device it reads - on the update WhatsOnMyNet matches it by its address (the management chip to the server by MAC or serial number). If none fits, it stays in the list without a device; "Assign device" chooses it by hand. Cloud accounts and Microsoft 365 are services without a device',
    'Device page: new tab "Connections" with the hypervisor (nodes, VMs, storage), the management chip or the controller of the device, and "Connect" right on the device. The tab "Monitoring" now also shows the values that come through the connection (CPU and storage of a Proxmox node). An access point or switch shows "Managed by …" with its controller',
    'Old addresses and bookmarks (/monitoring/sensors, /virtualization, /controllers, /hardware, /cloud) lead to the new place by themselves; the search (Ctrl K) takes a connection to the page of its device. The manual explains the new layout in the chapter "How WhatsOnMyNet is laid out"',
  ] },
  { version: '0.59.5', date: '2026-11-28', de: [
    'Windows-Ereignisse: Das Feld „Konto“ ist jetzt auch bei Fluent Bit und bei NXLog in der lesbaren Form aus dem Handbuch gefüllt – bei Anmeldefehlern, Kontosperrungen und Änderungen an Konten (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) mit dem betroffenen Konto aus dem Meldungstext. Vorher stand es dort nur, wenn der Agent das Konto als eigenes Feld schickte (NXLog mit JSON). Gilt für neue Meldungen',
  ], en: [
    'Windows events: the "account" field is now also filled with Fluent Bit and with NXLog in the readable form of the manual – for failed sign-ins, lockouts and changes to accounts (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) with the account concerned, from the text of the message. Before, it was only there when the agent sent the account as a field of its own (NXLog with JSON). Applies to new messages',
  ] },
  { version: '0.59.4', date: '2026-11-28', de: [
    'Diagnosepaket: Fehlermeldungen behalten die Namen der Programmteile („at EventEmitter.emit …“) – die Anonymisierung machte sie zu Platzhaltern (HOST-028), der Fehler war so nicht nachzuvollziehen. Rechnernamen werden weiter ersetzt',
    'Ausfallsicherung: Bricht der Standby das Holen der Daten ab (etwa weil er gerade für ein Update neu startet), steht das als Hinweis im Protokoll statt als Fehler mit Stacktrace – er holt sie einfach in der nächsten Runde',
    'Protokoll im Diagnosepaket: Die erste Zeile eines Starts („WhatsOnMyNet … starting“) steht bei der neuen Version, nicht mehr bei der vorigen',
  ], en: [
    'Diagnostic package: error messages keep the names of the program parts ("at EventEmitter.emit …") – anonymising turned them into placeholders (HOST-028), the error could not be followed that way. Computer names are still replaced',
    'Failover: when the standby breaks off taking the data (say, because it is restarting for an update), the log shows a note instead of an error with a stack trace – it simply takes them on its next round',
    'Log in the diagnostic package: the first line of a start ("WhatsOnMyNet … starting") is listed with the new version, no longer with the one before',
  ] },
  { version: '0.59.3', date: '2026-11-28', de: [
    'Diagnosepaket hielt den Server an: Bei Millionen Meldungen brauchte es Minuten am Stück, die Oberfläche meldete „Server nicht erreichbar“ (nachgestellt mit 3,9 Mio. Meldungen: 532 s). Jetzt in kleinen Schritten, der Server antwortet weiter, und gleich schnell egal wie viele Meldungen gespeichert sind (gemessen: 4,7 s, längste Pause 0,4 s – auch mit 6,4 Mio.). Die Anonymisierung ist 50-mal schneller bei gleichem Ergebnis; Zahlen zu Meldungen kommen aus den Stundenzählern, Formate und Quellen aus den neuesten 50 000 (im Paket als „sample“ vermerkt)',
    'Aufräumen der Meldungen (alle 10 Minuten, wenn die Datei voll ist) in kleinen Stücken mit Pausen – vorher bis zu 17 s Stillstand bei einer großen Datei, jetzt höchstens etwa 0,25 s. Freier Platz geht in Stücken an die Platte zurück; im Protokoll eine Zeile je Aufräumen statt einer je Stück',
    'Suchindex der Meldungen fügt seine Teile in kleinen eigenen Schritten zusammen statt mitten im Schreiben (bei Millionen Meldungen bis über 1 s Stillstand)',
    '„Was belegt den Platz?“ (Rauschen) und die Zahlen der Meldungen: schnell auch direkt nach einem Update, wenn noch Millionen Meldungen nicht gezählt sind (gemessen mit 4 Mio. ungezählten: 0,2 s statt 5,8 s). Die Liste mit einem Filter, den keine neue Meldung trifft, sucht in Abschnitten und bietet „Ältere laden“ an, statt die ganze Datei am Stück zu lesen',
  ], en: [
    'Diagnostic package held the server up: with millions of messages it took minutes in one go, the interface said "server not reachable" (reproduced with 3.9 million messages: 532 s). Now in small steps, the server keeps answering, and equally quick however many messages are stored (measured: 4.7 s, longest pause 0.4 s – also with 6.4 million). Anonymising is 50 times faster with the same result; message figures come from the hourly counts, formats and sources from the newest 50,000 (marked "sample" in the package)',
    'Cleanup of the messages (every 10 minutes when the file is full) in small pieces with breaks – before up to 17 s standstill with a large file, now at most about 0.25 s. Free space goes back to the disk in pieces; one line in the log per cleanup instead of one per piece',
    'Search index of the messages merges its parts in small steps of its own instead of in the middle of writing (with millions of messages over 1 s standstill)',
    '"What takes the space?" (noise) and the message figures: quick also right after an update, when millions of messages are not counted yet (measured with 4 million not counted: 0.2 s instead of 5.8 s). The list with a filter no new message matches searches in sections and offers "Load older" instead of reading the whole file in one go',
  ] },
  { version: '0.59.2', date: '2026-11-27', de: [
    'Erster Klick nach einem Update oder Neustart so schnell wie jeder andere: WhatsOnMyNet liest einige Sekunden nach dem Start im Hintergrund vor, was Übersicht, Monitoring, Sensoren, Inventar und Meldungen zuerst brauchen – nur lesend und in kleinen Schritten, ohne den Server aufzuhalten (gemessen: erste Monitor-Liste 217 → 66 ms, Übersicht 157 → 46 ms, Meldungen 134 → 10 ms; auf langsamen Platten mehr)',
  ], en: [
    'First click after an update or restart as quick as any other: a few seconds after the start WhatsOnMyNet reads ahead in the background what overview, monitoring, sensors, inventory and messages need first – only reading and in small steps, without holding the server up (measured: first monitor list 217 → 66 ms, overview 157 → 46 ms, messages 134 → 10 ms; more on slow disks)',
  ] },
  { version: '0.59.1', date: '2026-11-27', de: [
    'Schneller mit vielen Geräten: Übersicht, Geräteseite, Monitoring und Sensoren lesen nicht mehr bei jedem Aufruf alle Rechner-Meldungen ganz (gemessen mit 1 500 Geräten, 1 000 Rechnern, 400 Monitoren: Übersicht 320 → 46 ms, Geräteseite 460 → 19 ms, Sensoren 370 → 16 ms, Monitor-Liste 380 → 60 ms). Was die Seiten davon brauchen, steht in einer kleinen Tabelle für sich',
    'Keine Denkpausen mehr im Hintergrund: Die Abfrage der Virtualisierung, das tägliche Aufräumen alter Prüfungen und der Aufbau des Suchindex für Meldungen halten den Server nicht mehr spürbar an (vorher bis zu einer Sekunde, in der keine Seite antwortete)',
    'Monitoring-Seite: Das Zeichnen der Prüf-Balken hielt den Browser bei vielen Monitoren bei jeder Aktualisierung bis zu zwei Sekunden an – jetzt ein Zehntel davon',
  ], en: [
    'Faster with many devices: overview, device page, monitoring and sensors no longer read all machine reports whole on every visit (measured with 1,500 devices, 1,000 machines, 400 monitors: overview 320 → 46 ms, device page 460 → 19 ms, sensors 370 → 16 ms, monitor list 380 → 60 ms). What the pages need of them is kept in a small table of its own',
    'No more pauses in the background: polling the virtualisation, the daily cleanup of old checks and building the search index for messages no longer hold the server up noticeably (before up to a second in which no page answered)',
    'Monitoring page: drawing the check bars held the browser up for up to two seconds on every refresh with many monitors – now a tenth of that',
  ] },
  { version: '0.59.0', date: '2026-11-27', de: [
    'Rechner-Skripte aktualisieren sich selbst (ab Werk an, abschaltbar unter Einstellungen → Rechner-Skripte): Gibt es eine neue Version, holt jeder Windows- und Linux-Rechner sie mit seiner nächsten Meldung – von derselben Adresse, mit seinem Schlüssel und derselben Zertifikatsprüfung, nur über HTTPS und mit passendem Fingerabdruck (SHA-256). Einmal nötig: Skripte vor 0.59 ein letztes Mal verteilen. Die Übersicht meldet Rechner mit älterem Skript, die Einstellungen listen sie mit dem Grund. Hyper-V- und KVM-Skripte aktualisieren sich nicht selbst',
    'Ein Skript je Betriebssystem: „Per Skript überwachen“ auf der Geräteseite bietet das gemeinsame Skript an – dieselbe Datei für alle Rechner. Ein eigenes Skript für ein einzelnes Gerät gibt es nur noch als Ausnahme (z. B. Notebook an wechselnden Dockingstationen); vorhandene laufen weiter',
    'Hardware getauscht: Meldet sich ein Rechner mit neuer Hardware unter altem Namen, bietet „Unbekannte Rechner“ einen Knopf, der ihn dem Gerät zuordnet – MAC-Adresse und Seriennummer werden durch die gemeldeten ersetzt (die alten stehen im Verlauf). Auf dem Rechner ist nichts zu tun',
  ], en: [
    'Machine scripts update themselves (on by default, can be switched off under Settings → Machine scripts): when there is a new version, every Windows and Linux machine fetches it with its next report – from the same address, with its own key and the same certificate check, only over HTTPS and with a matching fingerprint (SHA-256). Needed once: roll out scripts from before 0.59 one last time. The overview reports machines with an older script, the settings list them with the reason. Hyper-V and KVM scripts do not update themselves',
    'One script per operating system: "Monitor with script" on the device page offers the shared script – the same file for all machines. A script of its own for a single device is only the exception now (e.g. a notebook at changing docking stations); existing ones keep working',
    'Hardware swapped: when a machine reports with new hardware under its old name, "Unknown machines" offers a button that assigns it to the device – MAC address and serial number are replaced by the reported ones (the old ones stay in the history). There is nothing to do on the machine',
  ] },
  { version: '0.58.0', date: '2026-11-27', de: [
    'Netzwerk-Ports überwachen – je Gerät einschaltbar, standardmäßig aus: NAS, Router und Firewall per SNMP (IF-MIB, jeder Hersteller), Rechner über das Rechner-Skript (ab Skript-Version 0.58, einmal neu verteilen). Neue Sensoren für alle Ports, auch an Switches: Geschwindigkeit gesunken (z. B. 100 statt 1000 Mbit/s) und neue Fehler seit der letzten Abfrage',
  ], en: [
    'Watch network ports – switched on per device, off by default: NAS, router and firewall by SNMP (IF-MIB, any vendor), machines via the machine script (script version 0.58 on, roll it out once more). New sensors for all ports, switches too: speed dropped (e.g. 100 instead of 1000 Mbit/s) and new errors since the last query',
  ] },
  { version: '0.57.2', date: '2026-11-25', de: [
    'Sicherung: Die Texte sagen jetzt, was passiert – gesichert wird alle 24 Stunden (das erste Mal eine Stunde nach dem Start), nicht „jede Nacht“; Sicherungen mit „Jetzt sichern“ zählen bei der Aufbewahrung mit',
    'Mehrfachauswahl in Inventar und Monitoring: Ist etwas angekreuzt, wählt ein Klick in die Zeile sie aus, statt das Gerät oder den Monitor zu öffnen – geöffnet wird dann über den Namen. Auch die Zelle um das Kästchen herum wählt aus, und die Auswahl bleibt beim Öffnen und Zurückgehen erhalten',
  ], en: [
    'Backup: the texts now say what happens – a backup is made every 24 hours (the first an hour after the start), not "every night"; backups made with "Back up now" count towards the number kept',
    'Multiple selection in inventory and monitoring: once something is ticked, a click in a row ticks it instead of opening the device or monitor – opening is then by the name. The cell around the box ticks too, and the selection stays when you open one and go back',
  ] },
  { version: '0.57.1', date: '2026-11-25', de: [
    'Monitoring nach Gruppe: Gruppenzeilen sind dezent eingefärbt und haben links einen Balken (rot, wenn etwas gestört ist); ihre Monitore stehen deutlich eingerückt darunter',
  ], en: [
    'Monitoring by group: group rows are lightly tinted and have a bar on the left (red when something is down); their monitors stand clearly indented below',
  ] },
  { version: '0.57.0', date: '2026-11-24', de: [
    'Scan-Agenten: Je Agent wählbar, welche SNMP-Zugangsdaten er bekommt – keine (nur „public“), eigene nur für seinen Standort (verschlüsselt gespeichert) oder alle dieses Servers. Neue Agenten starten ohne; bestehende behalten vorerst alle und sind in der Liste markiert – am besten auf eigene umstellen',
    'Monitore von Nicht-Administratoren: Hostnamen werden bei jeder Prüfung neu aufgelöst und geprüft, und die Prüfung geht genau an die geprüfte Adresse – zeigt ein Name später auf den WhatsOnMyNet-Rechner oder ein fremdes Netz (DNS-Rebinding), meldet der Monitor „Zieladresse nicht erlaubt“. Auch die Web-Adresse eines Geräts folgt dieser Regel, und automatisch angelegte Monitore gehen nie an den WhatsOnMyNet-Rechner selbst',
    'Wiederherstellen einer Sicherung: Auch Rollen und Standort-Beschränkungen der Benutzer und die SNMP-Auswahl der Agenten bleiben auf dem heutigen Stand – ein seither herabgestufter Benutzer bekommt seine alten Rechte nicht zurück',
    'Ereignis-Regeln: Reguläre Ausdrücke laufen in einem eigenen Thread mit festem Zeitlimit – auch ein Ausdruck, der sich trotz aller Prüfungen verrennt, kann den Server nicht mehr anhalten; die Regel wird ausgeschaltet und zeigt den Grund',
  ], en: [
    'Scan agents: per agent you choose which SNMP access data it gets – none (only "public"), its own for its location only (stored encrypted) or all of this server. New agents start with none; existing ones keep all for now and are marked in the list – best switch them to their own',
    'Monitors of non-administrators: host names are resolved and checked again on every check, and the check contacts exactly the checked address – if a name later points at the WhatsOnMyNet host or another network (DNS rebinding), the monitor reports "target address not allowed". The web address of a device follows this rule too, and monitors made automatically never go to the WhatsOnMyNet host itself',
    'Restoring a backup: the roles and location limits of users and the SNMP choice of agents stay as they are today too – a user demoted since does not get the old rights back',
    'Event rules: regular expressions run in a thread of their own with a fixed time limit – even an expression that runs away despite all checks can no longer stop the server; the rule is switched off and shows why',
  ] },
  { version: '0.56.2', date: '2026-11-24', de: [
    'Code-Audit – Sicherheit: Benutzer mit Standort-Einschränkung sehen und ändern über Scan-Zuordnung, Monitore, Wartungsfenster, Übersicht und Suche nichts mehr aus anderen Standorten; Monitore und Geräte-Adressen von Nicht-Administratoren zeigen nie auf den WhatsOnMyNet-Rechner selbst oder 169.254.x, bei Standort-Einschränkung private Adressen nur in den eigenen Subnetzen; SNMP-Monitore und Geräte-Adressen von Nicht-Administratoren nur an private Netze und Standort-Subnetze, denn dorthin gehen die hinterlegten SNMP-Zugänge',
    'Code-Audit – Anmeldung: Zwei-Faktor einschalten fragt nach dem Kennwort und meldet andere Sitzungen ab; „Administratoren brauchen Zwei-Faktor“ gilt auch für die Ausfallsicherung; nach einer Kennwort-Änderung am Master endet die Sitzung auch auf dem Standby; eine Wiederherstellung bringt widerrufene Agent-, Rechner- und /metrics-Schlüssel, alte Kennwörter und gelöschte Benutzer nicht zurück',
    'Code-Audit – Rechner-Skript mit gemeinsamem Schlüssel: Meldungen landen nur noch bei einem Gerät, dessen MAC sie nennen, und ändern nie Seriennummer, Modell oder MAC (ein Notebook an der Dockingstation braucht ein eigenes Skript)',
    'Code-Audit – Meldungen: Ereignis-Regeln mit „Von“ treffen Adressen genau (10.0.0.1 nicht mehr 10.0.0.10), auch die gemeldete Adresse eines Weiterleiters, und Bereiche wie 10.0.0.0/24; gefährliche reguläre Ausdrücke werden beim Speichern abgelehnt; Monitore auf Meldungen erkennen Groß/Klein auch bei Umlauten; TLS-Syslog lässt sich nicht mehr durch offene Verbindungen blockieren; IPv6 in WOMN_BIND funktioniert auch für UDP; Zeitraum-Suche auf dem Standby findet alle Meldungen',
    'Code-Audit – Daten: Gelöschte Monitore verschwinden von Statusseiten (vorher konnte ein neuer Monitor ihren Platz auf der öffentlichen Seite bekommen), die Seite lässt sich wieder speichern; von Hand eingegebene Hostnamen bleiben auch bei früher per Formular angelegten und zusammengeführten Geräten erhalten; „Neue Geräte überwachen“ legt für einen ZFS-Pool nur noch einen Sensor an; umbenannte Plugins gelten nicht mehr als veraltet; das Diagnosepaket blendet auch Tokens in Adressen aus',
    'Code-Audit – HTTPS: Ein hochgeladenes Zertifikat wird nie mehr ohne Sicherung ersetzt (auch wenn der Schlüssel fehlt oder ein Hochladen unterbrochen wurde); HSTS nur für Namen, die das Zertifikat enthält',
    'Code-Audit – Oberfläche: Übersicht zählt noch nicht geprüfte Monitore nicht als „in Ordnung“, Rückfragen vor dem Löschen gespeicherter Suchen und unbekannter Rechner, Handbuch-Links aus der Suche führen zum richtigen Abschnitt, Dialoge und Zertifikatsseite passen aufs Handy',
  ], en: [
    'Code audit – security: users limited to locations no longer see or change anything of other locations through scan matching, monitors, maintenance windows, the overview or search; monitors and device addresses of non-administrators never point at the WhatsOnMyNet host itself or 169.254.x, for users limited to locations private addresses only in their own subnets; SNMP monitors and device addresses of non-administrators only to private networks and location subnets, because the stored SNMP access data go there',
    'Code audit – sign-in: turning on two-factor asks for the password and signs out other sessions; "administrators need two-factor" also applies to failover; after a password change on the master the session ends on the standby too; a restore does not bring back revoked agent, host or /metrics keys, old passwords or deleted users',
    'Code audit – host script with a shared key: reports only land on a device whose MAC they name and never change serial number, model or MAC (a laptop at a docking station needs a script of its own)',
    'Code audit – log messages: event rules with "from" match addresses exactly (10.0.0.1 no longer matches 10.0.0.10), also the address reported through a relay, and ranges like 10.0.0.0/24; dangerous regular expressions are refused when saved; monitors on messages ignore upper/lower case also for umlauts; TLS syslog can no longer be blocked by open connections; IPv6 in WOMN_BIND works for UDP too; time-range search on the standby finds all messages',
    'Code audit – data: deleted monitors leave status pages (before, a new monitor could take their place on the public page) and the page can be saved again; host names typed by hand stay on devices created with the form earlier and on merged devices; "Watch new devices" adds only one sensor per ZFS pool; renamed plugins no longer count as outdated; the diagnostic package also hides tokens in addresses',
    'Code audit – HTTPS: an uploaded certificate is never replaced without a backup (also when its key is missing or an upload was interrupted); HSTS only for names the certificate contains',
    'Code audit – interface: the overview no longer counts monitors not checked yet as "OK", confirmation before deleting saved searches and unknown machines, manual links from the search lead to the right section, dialogs and the certificate page fit on phones',
  ] },
  { version: '0.56.1', date: '2026-11-23', de: [
    'Englische Oberfläche: Die Beispielwerte unter Einstellungen → Active Directory (Gruppen, Testkonto), in der Fehlersuche und bei Plugins sind jetzt auch englisch',
  ], en: [
    'English interface: the example values under Settings → Active Directory (groups, test account), in troubleshooting and for plugins are now English too',
  ] },
  { version: '0.56.0', date: '2026-11-22', de: [
    'Plugins für das Rechner-Skript: Unter Einstellungen → Plugins schreibst du eigene kleine Skripte (PowerShell oder sh) – für alle Rechner, für Schlagwörter, Standorte oder einzelne Geräte –, lädst sie herunter und legst sie in den Plugin-Ordner. Zeilen wie „Backup-Alter: 26 h“ werden Werte mit eigener Alarmgrenze. Ein Rechner führt nur genau die freigegebene Datei aus (Version und Fingerabdruck kommen über die gesicherte Verbindung): veränderte, veraltete oder fremde Plugins laufen nicht. Liste und Geräteseite zeigen, wo ein Plugin läuft, fehlt oder veraltet ist. Dafür das Rechner-Skript einmal neu ausrollen (Windows 0.56.0)',
    'Rechner-Skript 0.56.0 (Windows und Linux) – einmal neu ausrollen: Plugins laufen auf Wunsch seltener (alle 10 Minuten bis einmal am Tag, dazwischen bleibt das letzte Ergebnis), alle Plugins eines Laufs haben zusammen höchstens 3 Minuten, unter Linux startet kein zweiter Lauf, solange der vorige arbeitet, und auch das Linux-Skript meldet jetzt seine Version – die Geräteseite markiert ein älteres als „veraltet“',
    'SNMP: Fehlt einem Gerät eine Tabelle (z. B. ein NAS ohne Synology- oder QNAP-Werte), endet die Abfrage sofort – vorher wartete WhatsOnMyNet bis zum Zeitlimit und fragte manche Geräte dabei immer wieder dasselbe',
  ], en: [
    'Plugins for the host script: under Settings → Plugins you write small scripts of your own (PowerShell or sh) – for all machines, for tags, locations or single devices –, download them and put them into the plugins folder. Lines like "Backup age: 26 h" become values with an alarm limit of their own. A machine runs exactly the approved file only (version and fingerprint come over the secured connection): changed, outdated or foreign plugins do not run. List and device page show where a plugin runs, is missing or outdated. Roll out the host script once again for this (Windows 0.56.0)',
    'Host script 0.56.0 (Windows and Linux) – roll it out once: plugins can run less often (every 10 minutes up to once a day, the last result stays in between), all plugins of one run together have at most 3 minutes, on Linux no second run starts while the previous one works, and the Linux script now reports its version too – the device page marks an older one as "outdated"',
    'SNMP: when a device lacks a table (e.g. a NAS without Synology or QNAP values), the query ends at once – before, WhatsOnMyNet waited for the time limit and asked some devices the same thing again and again',
  ] },
  { version: '0.55.0', date: '2026-11-22', de: [
    'SNMPv3: Unter Einstellungen → Scan lassen sich bis zu fünf SNMPv3-Benutzer hinterlegen – mit Authentifizierung (SHA, MD5) und Verschlüsselung (AES, DES), Passwörter verschlüsselt und nie im Browser. WhatsOnMyNet probiert erst die Communities, dann die Benutzer, und merkt sich je Gerät, was passt. Gilt für Scan, Drucker, Switches, NAS, USV, Router und SNMP-Sensoren; „Zugang testen“ zeigt, welcher Zugang an einem Gerät antwortet',
  ], en: [
    'SNMPv3: under Settings → Scan you can store up to five SNMPv3 users – with authentication (SHA, MD5) and encryption (AES, DES), passwords encrypted and never in the browser. WhatsOnMyNet tries the communities first, then the users, and remembers per device what works. Applies to scan, printers, switches, NAS, UPS, routers and SNMP sensors; "Test access" shows which access a device answers to',
  ] },
  { version: '0.54.0', date: '2026-11-21', de: [
    'Suche über alles: Strg K (⌘K), „/“ oder „Suchen …“ oben im Menü findet von jeder Seite Geräte (auch per IP, MAC oder Seriennummer), Monitore und Sensoren mit Zustand, Standorte, Hypervisoren, Benutzer, die Seiten, die Bereiche der Einstellungen und Kapitel im Handbuch – jeder nur, was er sehen darf',
    'Erste Schritte: Auf einer neuen Installation zeigt die Übersicht Administratoren eine Liste – Standort anlegen, scannen, Geräte übernehmen, Kanal einrichten, ersten Monitor anlegen, Zwei-Faktor-Anmeldung. Was erledigt ist, hakt WhatsOnMyNet selbst ab; danach verschwindet die Liste',
    'Kleinigkeiten an der Oberfläche: Wartungsfenster und Statusseiten tragen ihren eigenen Titel, „Mehr“-Menüs zeigen einen Pfeil, Reiter brechen auf dem Handy um statt abgeschnitten zu werden, Kapitel im Handbuch werden beim Öffnen kurz hervorgehoben',
  ], en: [
    'Search everything: Ctrl K (⌘K), "/" or "Search …" at the top of the menu finds devices (also by IP, MAC or serial number), monitors and sensors with their state, locations, hypervisors, users, the pages, the sections of the settings and chapters of the manual from every page – everybody only what they may see',
    'First steps: on a new installation the overview shows administrators a list – add a location, scan, adopt devices, set up a channel, add the first monitor, two-factor sign-in. WhatsOnMyNet ticks off what is done; then the list goes away',
    'Small things in the interface: maintenance windows and status pages have their own title, "More" menus show an arrow, tabs wrap on phones instead of being cut off, chapters of the manual are highlighted briefly when opened',
  ] },
  { version: '0.53.1', date: '2026-11-21', de: [
    'Virtualisierung, Server-Hardware, Netzwerk-Controller und Cloud: Fehlermeldungen der Verbindungen stehen jetzt auf Deutsch (z. B. „seit über 15 Minuten keine Daten vom Host-Skript - läuft die geplante Aufgabe?“ statt englischem Text)',
  ], en: [
    'Virtualization, server hardware, network controllers and cloud: connection errors are now shown in German in the German interface (they used to be English)',
  ] },
  { version: '0.53.0', date: '2026-11-21', de: [
    'Virtualisierung und Skript zusammen: Läuft auf einem Proxmox-Knoten oder in einer VM bzw. einem Container das Skript, steht unter Virtualisierung gleich dabei, was einen Blick braucht – offene Updates, Neustart nötig, ausgefallene Dienste, volle Laufwerke, Festplatten und Speicherpools. „Alles aus dem Skript“ klappt die ganze Systemansicht auf, VMs mit Skript führen per Klick ins Inventar, und die Übersicht zeigt das Wichtigste mit Namen (auch im Filter „Probleme“)',
  ], en: [
    'Virtualization and script together: if a Proxmox node, a VM or a container runs the script, the virtualization page shows right there what needs a look – pending updates, restart needed, failed services, full drives, disks and storage pools. "Everything from the script" unfolds the whole system view, VMs with the script lead to the inventory with a click, and the overview shows the most important things with names (also in the "Problems" filter)',
  ] },
  { version: '0.52.0', date: '2026-11-20', de: [
    'Nach Updates sehen: Unter Einstellungen → Über zeigt „Jetzt nach Updates sehen“, ob es eine neuere Version gibt – mit dem, was sie bringt, und dem Befehl zum Aktualisieren. Auf Wunsch einmal am Tag, dann mit Hinweis unten links im Menü und einer Nachricht an einen Kanal. Aus, bis du es einschaltest; gefragt wird nur GitHub nach der Versionsnummer, ohne etwas mitzuschicken, und installiert wird nichts von selbst',
  ], en: [
    'Check for updates: under Settings → About, "Check for updates now" shows whether there is a newer version – with what it brings and the command to update. Once a day if you like, then with a hint at the bottom left of the menu and a message to a channel. Off until you switch it on; only GitHub is asked for the version number, nothing is sent along, and nothing is installed by itself',
  ] },
  { version: '0.51.0', date: '2026-11-19', de: [
    'Wartungsfenster sichtbar: Ein Monitor im Wartungsfenster zeigt „Wartung bis morgen 10:00 · Backup-Nacht“, die Geräteseite oben einen Hinweis, das Inventar dasselbe statt „Monitor gestört“ oder „fehlt“. Solche Geräte zählen nicht als Problem und auf der Übersicht nicht als fehlend; dort stehen sie still unter Monitoring. Unter Wartungsfenster ist das gerade laufende markiert',
  ], en: [
    'Maintenance windows visible: a monitor in a maintenance window shows "Maintenance until tomorrow 10:00 · Backup night", the device page a note at the top, the inventory the same instead of "Monitor down" or "missing". Such devices do not count as a problem nor as missing on the overview; there they are listed quietly under Monitoring. Under Maintenance windows the one running now is marked',
  ] },
  { version: '0.50.1', date: '2026-11-18', de: [
    'Ausfallsicherung: Das Nachholen der Meldungen am Standby belastete die CPU stark (jede Meldung wurde einzeln auf Doppelte geprüft). Jetzt geht die Prüfung je Zeitabschnitt in einem Durchgang - in einem Netz mit vielen Meldungen pro Sekunde etwa fünfmal schneller - und das Nachholen nimmt sich höchstens 8 Sekunden pro Minute. Ein großer Bestand braucht so etwas länger, die Seite zeigt, wie viel noch offen ist',
  ], en: [
    'Failover: catching up the messages on the standby loaded the CPU heavily (each message was checked for twins on its own). Now the check runs once per time slice - about five times faster in a network with many messages per second - and catching up takes at most 8 seconds per minute. A large stock takes a bit longer then; the page shows how much is still to come',
  ] },
  { version: '0.50.0', date: '2026-11-18', de: [
    'Ausfallsicherung: Der Standby weiß jetzt alles, was der Master weiß - auch die Meldungen der Geräte (Syslog, Traps, Windows-Ereignisse) holt er jede Minute nach, doppelte (Geräte schicken an beide) stehen nur einmal da. Ändert sich am Master eine Empfangs-Einstellung (Syslog an/aus, Ereignis-IDs), folgt der Standby sofort statt erst nach einem Neustart. Meldungen, die während einer Übernahme nur am Standby ankamen, gehen danach an den Master',
  ], en: [
    'Failover: the standby now knows everything the master knows - it takes the messages of the devices (syslog, traps, Windows events) every minute too, twins (devices send to both) are there only once. When a receiving setting changes on the master (syslog on/off, event ids), the standby follows at once instead of after a restart. Messages that reached only the standby during a takeover go to the master afterwards',
  ] },
  { version: '0.49.0', date: '2026-11-18', de: [
    'Ausfallsicherung: Kommt der Master wieder, gibt ihm der Standby zurück, was er in der Zwischenzeit gemessen hat - Prüfungen, Stundenwerte (Verfügbarkeit, Antwortzeiten, Sensorwerte) und Alarme. Der Verlauf des Masters hat so keine Lücke. Einstellungen gehen weiter nur vom Master zum Standby. Hat der Master einen Monitor selbst geprüft (nur der Standby war abgeschnitten), behält er seine Werte. Alarme früherer Übernahmen gehen nach dem Update ebenfalls zurück',
    'Einstellungen: Jeder Bereich beginnt mit einem kurzen Hinweis in einfachen Worten, wozu er da ist, mit Link ins Handbuch',
  ], en: [
    'Failover: when the master comes back, the standby hands it what it measured meanwhile - checks, hourly values (uptime, response times, sensor values) and alarms. So the master\'s history has no gap. Settings still only go from master to standby. If the master checked a monitor itself (only the standby was cut off), it keeps its own values. Alarms of earlier takeovers go back after the update too',
    'Settings: every section starts with a short note in plain words on what it is for, with a link to the manual',
  ] },
  { version: '0.48.0', date: '2026-11-18', de: [
    'Meldungen suchen: Unter dem Suchfeld stehen Beispiele zum Anklicken. „Ereignis 1002“ (auch „Event 1002“, „ID 1002“, „id:1002“) findet nur dieses Windows-Ereignis statt nichts. Findet die Suche nach einer Ereignis-ID nichts, steht da warum: nicht gespeichert, zuletzt am … (mit „Ganzen Zeitraum zeigen“) oder nie angekommen',
  ], en: [
    'Searching messages: below the search field there are examples to click. "Event 1002" (also "ID 1002", "id:1002") finds only this Windows event instead of nothing. When a search for an event id finds nothing, it says why: not kept, came last on … (with "Show the whole time range") or never came in',
  ] },
  { version: '0.47.0', date: '2026-11-18', de: [
    'Monitoring nach Gruppe wie in Uptime Kuma: Jede Gruppe ist eine eigene Zeile mit Zustand, einem Balken für alle Mitglieder (rot, wo eines gestört war), Verfügbarkeit und „2 von 6 gestört“, die Mitglieder stehen eingerückt darunter. Ein Gruppen-Monitor ist diese Zeile selbst statt eines weiteren Eintrags. Sobald es eine eigene Gruppe gibt, öffnet die Liste nach Gruppe - die Wahl über der Liste bleibt',
  ], en: [
    'Monitoring by group as in Uptime Kuma: every group is a row of its own with state, one bar for all members (red where one was down), uptime and "2 of 6 down", the members indented below it. A group monitor is that row itself instead of one more entry. As soon as there is a group of its own the list opens by group - the choice above the list stays',
  ] },
  { version: '0.46.0', date: '2026-11-18', de: [
    'Statusseiten ohne Anmeldung (wie in Uptime Kuma): Monitoring → Statusseiten. Du wählst Gruppen und Monitore und unter welchem Namen sie erscheinen; die Seite zeigt Zustand, die letzten 90 Tage und die Verfügbarkeit, dazu auf Wunsch einen Hinweis - nie Adressen oder Fehlertexte. Zugang über einen geheimen Link oder eine eigene Adresse, auf Wunsch nur aus bestimmten Netzen. Ohne Statusseite ist ohne Anmeldung nichts zu sehen',
  ], en: [
    'Status pages without login (as in Uptime Kuma): Monitoring → Status pages. You choose groups and monitors and under which name they appear; the page shows state, the last 90 days and the uptime, plus a notice if you like - never addresses or error texts. Access by a secret link or an address of its own, if wanted only from certain networks. Without a status page nothing can be seen without login',
  ] },
  { version: '0.45.1', date: '2026-11-18', de: [
    'Drucker: Toner ohne Füllstand („vorhanden“) sieht nicht mehr voll aus - auf der Geräteseite ein gestreifter Balken in seiner Farbe, im Bericht ein heller. Meldet der Drucker selbst „wenig“ oder „leer“ (z. B. Lexmark bei Cyan und Magenta), steht das dort samt „bitte nachbestellen“, es kommt eine Meldung und ein Sensor schlägt an',
    'Drucker-Bericht: Fixiereinheit, Transfereinheit und Trommel in Blau wie auf der Geräteseite statt in Grau, das wie leer aussah',
  ], en: [
    'Printers: toner without a level ("available") no longer looks full - a striped bar in its colour on the device page, a pale one in the report. When the printer itself reports "low" or "empty" (e.g. Lexmark for cyan and magenta), it says so there with "please order", a notice is sent and a sensor goes off',
    'Printer report: fuser, transfer unit and drum in blue as on the device page instead of grey, which looked empty',
  ] },
  { version: '0.45.0', date: '2026-11-18', de: [
    'Gruppen für Monitore und Sensoren (wie in Uptime Kuma): eigene Gruppe im Formular oder für mehrere auf einmal, sonst gilt der Standort des Geräts. Neue Ansicht „Nach Gruppe“ mit Zusammenfassung je Gruppe; Gruppen mit einer Störung stehen oben und bleiben aufgeklappt',
    'Gruppen-Alarm: neue Monitor-Art „Gruppe“ – gestört, wenn ein Mitglied gestört ist oder erst, wenn alle gestört sind; mit eigenen Kanälen, Eskalation und Wartungsfenstern. So kommt für eine Gruppe ein Alarm statt einer pro Monitor',
    'Wartungsfenster: Monitore einer Gruppe lassen sich mit einem Haken zusammen wählen',
    'Rechner-Skript entfernt: Meldet sich das Skript eines Rechners einen Tag lang nicht, wird der Rechner für neue Sensoren nicht mehr angeboten. Seine Seite fragt, ob es entfernt wurde - mit „Skript neu erzeugen“ und „Skript-Daten entfernen“; danach steht dort wieder „Per Skript überwachen“. Bestehende Sensoren bleiben und melden danach „Skript-Daten entfernt“, bis du sie löschst. Wird das Skript eines einzelnen Rechners unter Einstellungen gelöscht, geht seine letzte Meldung gleich mit',
  ], en: [
    'Groups for monitors and sensors (as in Uptime Kuma): a group of its own in the form or for several at once, else the location of the device. New view "By group" with a summary per group; groups with something down come first and stay open',
    'Group alarm: new monitor kind "Group" – down when one member is down, or only when all are; with channels, escalation and maintenance windows of its own. So a group sends one alarm instead of one per monitor',
    'Maintenance windows: the monitors of a group can be chosen together with one tick',
    'Machine script removed: when the script of a machine has not reported for a day, the machine is no longer offered for new sensors. Its page asks whether it was removed - with "Create script again" and "Remove script data"; afterwards it offers "Monitor by script" again. Existing sensors stay and then report "script data removed" until you delete them. Deleting the script of a single machine under Settings drops its last report right away',
  ] },
  { version: '0.44.0', date: '2026-11-17', de: [
    'Nach Absender: Jeder Absender zeigt, wie er schickt - UDP, TCP, TLS oder Trap; „auch UDP“, wenn er heute noch über UDP geschickt hat. Der Schnellfilter „Noch per UDP“ zeigt die Geräte, die man auf TCP umstellen kann (dort geht bei einer Flut nichts verloren). Bestehende Absender bekommen das Kennzeichen mit ihrer nächsten Meldung',
  ], en: [
    'By sender: every sender shows how it sends - UDP, TCP, TLS or trap; "also UDP" when it still sent over UDP today. The quick filter "Still over UDP" shows the devices that could go over to TCP (nothing is lost there in a flood). Existing senders get the mark with their next message',
  ] },
  { version: '0.43.1', date: '2026-11-17', de: [
    'Was belegt den Platz?: Schon ausgeschlossene Ereignisse stehen nicht mehr oben, sondern zugeklappt am Ende - mit dem Tag, an dem ihre älteren Meldungen weg sind. Oben steht, wie viel der Menge pro Tag nur noch solche Altlast ist; die Liste zeigt dafür die 30 größten, bei denen man noch etwas tun kann',
    'Was belegt den Platz?: Der Knopf „Nicht speichern“ war bei schmalerem Fenster rechts abgeschnitten - das Fenster ist breiter, die Spalten passen',
    'Lasttest: zeigt nur noch seine Tabelle, ohne Protokollzeilen dazwischen',
  ], en: [
    'What takes the space?: events left out already are no longer at the top but folded at the end - with the day their older messages are gone. At the top it says how much of the amount a day is only such leftovers; the list shows the 30 biggest one can still act on instead',
    'What takes the space?: the button "Do not keep" was cut off at the right in a narrower window - the window is wider, the columns fit',
    'Load test: shows only its table, without log lines in between',
  ] },
  { version: '0.43.0', date: '2026-11-17', de: [
    'Meldungen für große Netze: Neue Meldungen werden gesammelt geschrieben - ein Vielfaches schneller (auf einem kleinen Server mit SSD über 10.000 pro Sekunde). Der Schutz vor Flut nimmt jetzt 100 statt 20 pro Sekunde je Absender und 3.000 statt 300 insgesamt (änderbar mit WOMN_MESSAGES_PER_SECOND); über TCP und TLS geht dabei nichts mehr verloren - der Absender wartet kurz, statt dass Meldungen verworfen werden. Verworfene (UDP) stehen oben auf der Seite',
    'Nach Absender: seitenweise (100, dann „Weitere 100 anzeigen“), mit Schnellfiltern samt Anzahl - Fehler, Warnungen, still seit 24 Stunden, mit eigenem Filter -, Gerätetyp aus dem Inventar und Reihenfolge (neueste Meldung, meiste Meldungen, Name)',
    'Was belegt den Platz?: „von … Rechnern“ ist genau gezählt, auch bei Tausenden (vorher aus den neuesten 500 Meldungen geschätzt); unter den 15 größten Absendern steht, was alle übrigen zusammen belegen, und mit Geräten im Inventar die Verteilung nach Gerätetyp',
    'Lasttest: docker compose exec whatsonmynet womn-admin loadtest misst auf der eigenen Hardware, wie viele Meldungen pro Sekunde der Server schafft, und sagt, was das in Rechnern und Platz heißt (eigene Testdatei, wird danach gelöscht)',
  ], en: [
    'Messages for large networks: new messages are written in batches - many times faster (on a small server with an SSD more than 10,000 a second). The flood protection now takes 100 instead of 20 a second per sender and 3,000 instead of 300 in all (changeable with WOMN_MESSAGES_PER_SECOND); over TCP and TLS nothing is lost any more - the sender waits a moment instead of messages being dropped. Dropped ones (UDP) are shown at the top of the page',
    'By sender: a page at a time (100, then "Show 100 more"), with quick filters and their numbers - errors, warnings, silent for 24 hours, with a filter of its own -, device type from the inventory and order (newest message, most messages, name)',
    'What takes the space?: "from … computers" is counted exactly, with thousands too (before: estimated from the newest 500 messages); below the 15 biggest senders stands what all others take together, and with devices in the inventory the split by device type',
    'Load test: docker compose exec whatsonmynet womn-admin loadtest measures on your own hardware how many messages a second the server takes and says what that means in computers and space (a test file of its own, removed afterwards)',
  ] },
  { version: '0.42.1', date: '2026-11-17', de: [
    'Handbuch: vollständige NXLog-Konfiguration als Beispiel, die Quelle und Protokoll mitschickt (damit greifen Ausschlüsse wie 1@Ntfs); Fluent Bit als zweiter kostenloser Agent mit fertiger Konfiguration, geprüft auf echtem Windows Server; Hinweise zu Winlogbeat und zur Windows-Ereignisweiterleitung',
    'Meldungen: Windows-Ereignisse von Fluent Bit (JSON) werden mit Schwere erkannt - die Stufe als Zahl und „Überwachung fehlgeschlagen“ aus den Schlüsselwörtern',
    'Windows-Skripte: Das Fenster zum Herunterladen nennt den Registry-Eintrag für Softwareverteilung und Inventar (HKLM\\SOFTWARE\\WhatsOnMyNet, Wert HostScript bzw. HyperVScript, aktuelle Version); das Handbuch zeigt ihn als Tabelle mit Abfrage und Erkennungsregel für Intune/SCCM',
    'Windows-Ereignisse aus NXLog (lesbare Form): Quellen mit mehr als 48 Zeichen (z. B. Microsoft-Windows-TerminalServices-LocalSessionManager) und Quellen mit Leerzeichen und Prozessnummer (Microsoft-Windows-Windows Defender[3120]) wurden nicht erkannt - Nummer, Quelle und Protokoll fehlten, und die Ausschlussliste griff nicht. Behoben',
  ], en: [
    'Manual: a complete NXLog configuration as example that sends source and log along (so leaving out like 1@Ntfs applies); Fluent Bit as a second free agent with a ready configuration, checked on a real Windows Server; notes on Winlogbeat and Windows Event Forwarding',
    'Messages: Windows events from Fluent Bit (JSON) are recognised with their severity - the level as a number and "audit failure" from the keywords',
    'Windows scripts: the download window names the registry entry for software distribution and inventory (HKLM\\SOFTWARE\\WhatsOnMyNet, value HostScript or HyperVScript, current version); the manual shows it as a table with a query and a detection rule for Intune/SCCM',
    'Windows events from NXLog (readable form): sources longer than 48 characters (e.g. Microsoft-Windows-TerminalServices-LocalSessionManager) and sources with a space and a process id (Microsoft-Windows-Windows Defender[3120]) were not recognised - id, source and log were missing, and the list of ids never taken did not apply. Fixed',
  ] },
  { version: '0.42.0', date: '2026-11-17', de: [
    'Windows-Skript: Weist WhatsOnMyNet einen Bericht ab (z. B. Schlüssel nicht mehr gültig) oder ist nicht erreichbar, schrieb das Skript bei jedem Lauf eine Warnung 4100 ins PowerShell-Protokoll - behoben. Die Antwort steht jetzt in womn-host-send.json neben dem Skript, die geplante Aufgabe endet mit Ergebnis 2. Getestet auf echtem Windows (Server 2022 und 2025). Das gilt auch für das Hyper-V-Skript',
    'Windows-Skripte mit Versionsnummer: in der ersten Zeile, in der Registry unter HKLM\\SOFTWARE\\WhatsOnMyNet (HostScript bzw. HyperVScript) zum Filtern in der Softwareverteilung, und im Bericht - die Geräteseite markiert Rechner mit einem älteren Skript als „veraltet“. Die Nummer ändert sich nur, wenn sich das Skript ändert. Dafür das Skript einmal neu verteilen',
    'Speicherpools: ZFS und Ceph aus Proxmox (Zustand, ausgefallene Platten/OSDs, Belegung, letzter Scrub), ZFS und Software-RAID (mdadm) im Linux-Skript, Storage Spaces im Windows-Skript - mit Sensoren für Zustand, Belegung, Tage seit dem Scrub und ausgefallene Mitglieder',
    'Neu: TrueNAS (ab 25.04, WebSocket-API, API-Schlüssel eines Benutzers mit „Read-Only Administrator“) - Pools, Warnungen von TrueNAS, Replikationen; und Ceph ohne Proxmox über das Ceph-Dashboard (Benutzer mit Rolle „read-only“)',
    'Diagnosepaket: Speicherpools, TrueNAS-Warnungen und Replikationen sowie die Version des Windows-Skripts je Rechner (anonymisiert)',
    'Scan nur auf Wunsch: Bei einer neuen Installation ist der nächtliche Scan aus - WhatsOnMyNet scannt nichts von sich aus. Die Seite „Netzwerk scannen“ sagt das und bietet Administratoren „Nächtlichen Scan einschalten“ an; Ein- und Ausschalten steht im Protokoll. Bestehende Installationen behalten ihre Einstellung',
    'Meldungen: Ausschließen je Quelle - „1@Ntfs“ nimmt die 1 von NTFS nicht mehr an, die 1 von Sysmon schon. „Was belegt den Platz?“ zeigt eine Nummer mehrerer Quellen in eigenen Zeilen, „Nicht speichern“ nimmt die Quelle mit',
    'Für KI kopieren: schon ausgeschlossene Ereignisse werden nicht noch einmal gefragt; die Quelle steht je Ereignis dabei, und die KI nennt Nummern für eine Quelle als ID@Quelle',
  ], en: [
    'Windows script: when WhatsOnMyNet refused a report (e.g. key no longer valid) or could not be reached, the script wrote a warning 4100 to the PowerShell log on every run - fixed. The answer is now in womn-host-send.json next to the script, the scheduled task ends with result 2. Tested on real Windows (Server 2022 and 2025). The same goes for the Hyper-V script',
    'Windows scripts with a version number: in the first line, in the registry under HKLM\\SOFTWARE\\WhatsOnMyNet (HostScript or HyperVScript) to filter on in software distribution, and in the report - the device page marks machines with an older script as "outdated". The number only changes when the script changes. For this, roll out the script once more',
    'Storage pools: ZFS and Ceph from Proxmox (state, failed disks/OSDs, usage, last scrub), ZFS and software RAID (mdadm) in the Linux script, Storage Spaces in the Windows script - with sensors for state, usage, days since the scrub and failed members',
    'New: TrueNAS (25.04 or newer, WebSocket API, API key of a user with "Read-Only Administrator") - pools, alerts of TrueNAS, replications; and Ceph without Proxmox through the Ceph dashboard (user with role "read-only")',
    'Diagnostic package: storage pools, TrueNAS alerts and replications, and the version of the Windows script per machine (anonymised)',
    'Scanning only on request: on a new installation the nightly scan is off - WhatsOnMyNet scans nothing on its own. The page "Scan network" says so and offers administrators "Switch the nightly scan on"; switching it on or off is logged. Existing installations keep their setting',
    'Messages: leaving out per source - "1@Ntfs" no longer takes 1 of NTFS, but still 1 of Sysmon. "What takes the space?" shows a number of several sources in rows of their own, "Do not keep" takes the source along',
    'Copy for AI: events already left out are not asked again; the source is given per event, and the AI names numbers for one source as ID@source',
  ] },
  { version: '0.41.0', date: '2026-11-17', de: [
    'Meldungen: Zeitleiste ohne Suchbegriff, Übersicht „Nach Absender“ und Seite „Platz“ sind auch bei Millionen Meldungen sofort da - sie lesen eine Zählung je Minute und Stunde statt aller Meldungen (bei 2 Millionen Meldungen etwa 10 Millisekunden statt 1 bis 2 Sekunden). Die Zahlen bleiben genau. Nach dem Update wird eine bestehende Meldungsdatei im Hintergrund nachgezählt',
    'Meldungen: „Was belegt den Platz?“ zeigt, welche Windows-Ereignisse und Absender die meisten Meldungen schicken - mit Anteil, Menge pro Tag, geschätztem Platz, Beispiel und Hinweisen (eine Regel braucht es, meist wichtig, übliches Rauschen). Administratoren schließen ein Ereignis mit einem Klick aus; eins, das eine Regel braucht, nicht. „Für KI kopieren“ macht daraus eine Frage an einen KI-Chat, mit Platzhaltern statt Namen, Adressen und Konten',
    'Meldungen: Alte Meldungen gehen in Stücken statt mit einem Mal - ein großer Tag zum Löschen hält den Empfang nicht mehr auf',
  ], en: [
    'Messages: the timeline without a search term, the overview "By sender" and the space page are there at once with millions of messages too - they read counts per minute and hour instead of every message (with 2 million messages about 10 milliseconds instead of 1 to 2 seconds). The figures stay exact. After the update an existing messages file is counted in the background',
    'Messages: "What takes the space?" shows which Windows events and senders send the most messages - with share, amount a day, estimated space, an example and hints (a rule needs it, usually important, usual noise). Admins leave an event out with one click; not one a rule needs. "Copy for AI" turns it into a question for an AI chat, with placeholders instead of names, addresses and accounts',
    'Messages: old messages go in pieces instead of all at once - a big day to remove no longer holds up the receiving',
  ] },
  { version: '0.40.0', date: '2026-11-17', de: [
    'Meldungen: Suchen speichern - unter „Gespeichert“ Suchbegriff, Schwere, Art und Zeitraum unter einem Namen ablegen und mit einem Klick wieder einstellen, für sich oder für alle sichtbar',
    'Windows-Skript auf Windows Server: Es fragte das Sicherheitscenter ab, das es nur auf Client-Windows gibt (bei anderem Virenschutz fehlt auch der Defender-Bereich) - der abgefangene Fehler landete trotzdem bei jedem Lauf als Warnung 4100 „Ungültiger Namespace“ im PowerShell-Protokoll. Jetzt schaut das Skript erst nach, ob es den Bereich gibt. Der automatische Test läuft jetzt auf Windows Server 2022 und 2025 und prüft auch fehlende Bereiche',
  ], en: [
    'Messages: saved searches - under "Saved" keep search term, severity, kind and time range under a name and set them again with one click, for yourself or visible to everyone',
    'Windows script on Windows Server: it asked the Security Center, which only client Windows have (with another virus protection the Defender part is missing too) - the caught error still landed in the PowerShell log as warning 4100 "Invalid namespace" on every run. Now the script looks first whether the part is there. The automatic test now runs on Windows Server 2022 and 2025 and checks missing parts too',
  ] },
  { version: '0.39.0', date: '2026-11-16', de: [
    'Meldungen: Die Suche nimmt mehrere Begriffe - alle müssen vorkommen, egal in welcher Reihenfolge und in welchem Feld: „PC-0001 4104 svc-pocketknife“ findet die Ereignisse 4104 von PC-0001 mit svc-pocketknife im Text. „In Anführungszeichen“ steht eine feste Wortfolge, ein Minus schließt aus („4625 -svc-backup“). Bisher galten mehrere Wörter als eine Wortfolge',
    'Windows-Skript: Beim ersten Lauf (und bis zur ersten Suche nach Windows-Updates) schrieb es eine Warnung 4100 ins PowerShell-Protokoll, weil es eine noch nicht vorhandene Statusdatei lesen wollte - behoben. Das Skript wird jetzt bei jeder Änderung automatisch auf einem echten Windows getestet: einmal von Hand eingerichtet, dann als geplante Aufgabe unter SYSTEM, mit eingeschalteter Skriptblock-Protokollierung - jede Warnung oder jeder Fehler im PowerShell-Protokoll lässt den Test scheitern',
    'Ausfallsicherung: Laufen Master und Standby eine halbe Stunde lang mit unterschiedlichen Versionen, schickt der Standby eine Erinnerung an die Standard-Kanäle - mit dem Hinweis, welches System auf welche Version zu bringen ist (alle 7 Tage wieder, solange es so bleibt). Kann der Standby die Daten wegen der Datenbankversion nicht mehr übernehmen, kommt die Meldung sofort, dringend und täglich. Sind beide wieder gleich, meldet er das einmal. Der Unterschied steht auch unter Einstellungen → Ausfallsicherung, auf dem Standby zusätzlich in der Leiste oben',
    'Meldungen: schnelle Suche auch in vielen Gigabyte - ein Suchindex findet ganze Wörter und Wortanfänge („m.muster“, „link down“, „Druck“ für Druckwarteschlange), Groß-/Kleinschreibung und Umlaute egal, über 30 oder 90 Tage in Sekundenbruchteilen. Teile mitten im Wort (z. B. „006A“ aus 0xC000006A) auf Wunsch: „Auch in Wortteilen suchen“. Nach dem Update wird der Index für die gespeicherten Meldungen einmal im Hintergrund aufgebaut (etwa eine halbe Minute je Million), gesucht werden kann die ganze Zeit',
    'Hinweis zum Platz: Der Suchindex braucht etwa ein Viertel der Meldungsdatei. Ist die Datei an ihrer Grenze, gehen die ältesten Meldungen entsprechend früher - wer gleich viele Tage behalten will, stellt unter Empfang einstellen ein Drittel mehr Platz ein. Die Tabelle im Handbuch rechnet jetzt mit 2 KB je Meldung',
  ], en: [
    'Messages: the search takes several terms - all must be there, in any order and any field: "PC-0001 4104 svc-pocketknife" finds the events 4104 of PC-0001 with svc-pocketknife in the text. "In quotes" is a fixed sequence of words, a minus leaves out ("4625 -svc-backup"). Before, several words counted as one sequence',
    'Windows script: on its first run (and until the first search for Windows updates) it wrote a warning 4100 to the PowerShell log, because it tried to read a status file not there yet - fixed. The script is now tested automatically on a real Windows with every change: set up by hand once, then run as scheduled task under SYSTEM, with script block logging on - any warning or error in the PowerShell log fails the test',
    'Failover: if master and standby run different versions for half an hour, the standby sends a reminder to the default channels - saying which server to bring to which version (again every 7 days while it stays so). If the standby cannot take the data any more because of the database version, the message comes at once, urgent and daily. When both are the same again, it says so once. The difference also shows under Settings → Failover, on the standby in the bar at the top too',
    'Messages: fast search in many gigabytes too - a search index finds whole words and beginnings of words ("m.muster", "link down", "print" for printer), upper/lower case and umlauts alike, over 30 or 90 days in a fraction of a second. Parts in the middle of a word (e.g. "006A" of 0xC000006A) on request: "Search parts of words too". After the update the index for the stored messages is built once in the background (about half a minute per million), you can search all the time',
    'About space: the search index takes about a quarter of the messages file. When the file is at its limit, the oldest messages go correspondingly earlier - to keep as many days, set a third more space under Receiving settings. The table in the manual now reckons with 2 KB per message',
  ] },
  { version: '0.38.0', date: '2026-11-16', de: [
    'Meldungen: Zeitraum und Zeitleiste wie in Splunk oder Wazuh - letzte 15 Minuten bis 30 Tage oder ein eigener Zeitraum; über der Liste zählt eine Zeitleiste die Treffer je Zeitabschnitt (Fehler, Warnungen, Rest). Nach einem Ereignis suchen, dann einen Balken anklicken oder über mehrere ziehen: Liste und Zeitleiste grenzen sich darauf ein, „Zurück“ geht einen Schritt zurück. Ein Klick auf die Uhrzeit einer Meldung zeigt, was in den 5 Minuten davor und danach sonst kam',
  ], en: [
    'Messages: time range and timeline as in Splunk or Wazuh - last 15 minutes to 30 days or a custom range; above the list a timeline counts the hits per step of time (errors, warnings, the rest). Search for an event, then click a bar or drag across several: list and timeline narrow to it, "Back" goes one step back. A click on the time of a message shows what else came in the 5 minutes before and after',
  ] },
  { version: '0.37.0', date: '2026-11-16', de: [
    'Sicherung: Die Anzahl der aufbewahrten Sicherungen stellst du jetzt dort ein, wo die Sicherungen sind - unter Einstellungen → Sicherung → Aufbewahrung (Standard 10). Sie gilt auch für die Kopien vor einem Update und vor einer Wiederherstellung; beim Speichern werden überzählige gleich gelöscht. Einzelne Sicherungen lassen sich in der Liste löschen (mit Rückfrage)',
    'Einstellungen aufgeräumt: „Zwei-Faktor-Anmeldung für Administratoren verpflichtend“ steht jetzt bei den Benutzern (Abschnitt Anmeldung), unter Allgemein bleibt der Name der Installation',
    'Handbuch und README: Wie viel Platz brauchen die Meldungen? - Formel, Werte je Absender und typische Umgebungen mit empfohlenen Einstellungen',
  ], en: [
    'Backup: the number of backups kept is now set where the backups are - under Settings → Backup → Retention (default 10). It applies to the copies before an update and before a restore as well; saving deletes the ones over it at once. Single backups can be deleted in the list (with a question first)',
    'Settings tidied: "two-factor sign-in mandatory for administrators" is now with the users (section Sign-in), General keeps the name of the installation',
    'Manual and README: how much space do the messages need? - formula, values per sender and typical setups with recommended settings',
  ] },
  { version: '0.36.0', date: '2026-11-16', de: [
    'Fehlgeschlagene Anmeldungen (4625): Die fertige Regel zählt ohne die Dienst-Anmeldungen des Rechners selbst und ohne „kein Anmeldeserver erreichbar“ (Laptop beim Hochfahren vor dem VPN) - beides ist kein Angriff. Eine so angelegte Regel bekommt die Ausnahmen beim Update, eine von Hand geänderte bleibt',
    'Windows-Anmeldeereignisse (4625, 4740, 4771, 4776): In Benachrichtigungen und in der Meldungsliste steht statt des abgeschnittenen Textanfangs eine Kurzfassung - Konto, Anmeldeart, Grund und Herkunft',
    'Meldungstexte werden bis 4000 statt 1000 Zeichen gespeichert, damit auch lange Windows-Ereignisse vollständig sind; die Liste zeigt sie gekürzt mit „ganzer Text“. Das NXLog-Beispiel im Handbuch schickt jede Meldung am Stück',
  ], en: [
    'Failed logons (4625): the ready-made rule counts without the computer\'s own service logons and without "no logon server reachable" (laptop starting before its VPN) - neither is an attack. A rule made that way gets the exceptions with the update, one changed by hand stays',
    'Windows sign-in events (4625, 4740, 4771, 4776): notifications and the message list show a summary instead of the cut start of the text - account, logon type, reason and origin',
    'Message texts are kept up to 4000 instead of 1000 characters, so long Windows events are complete; the list shows them shortened with "whole text". The NXLog example in the manual sends each message in one piece',
  ] },
  { version: '0.35.0', date: '2026-11-16', de: [
    'Ereignis-Regeln und Berichte: ein Schalter in der Liste zeigt auf einen Blick, ob eine Regel bzw. ein Bericht aktiv ist, und schaltet sie mit einem Klick ein oder aus - ohne sie zu öffnen',
  ], en: [
    'Event rules and reports: a switch in the list shows at a glance whether a rule or report is active and turns it on or off with one click - without opening it',
  ] },
  { version: '0.34.0', date: '2026-11-16', de: [
    'Ereignis-Regeln: neue fertige Regeln - neue geplante Aufgabe (4698), Benutzerkonto angelegt (4720), Echtzeitschutz von Defender ausgeschaltet (5001), PowerShell: verdächtiges Skript (4104, nur Warnungen) und Fehler eines Befehls (4100); „Protokoll gelöscht“ erkennt jetzt auch das Systemprotokoll (104). Im Handbuch steht, welche Überwachung Windows dafür braucht',
  ], en: [
    'Event rules: new ready-made rules - new scheduled task (4698), user account created (4720), Defender real-time protection turned off (5001), PowerShell: suspicious script (4104, warnings only) and error of a command (4100); "log cleared" now also covers the system log (104). The manual says which auditing Windows needs for them',
  ] },
  { version: '0.33.5', date: '2026-11-16', de: [
    'Windows-Skript der Rechner: kein „Systemfehler“ (Ereignis 4100, Warnung) mehr bei jedem Lauf - die Ursache war „Select-Object -First“ (erste Netzwerkadresse, Defender-Status, die ersten 10 Ereignisse): Windows PowerShell bricht damit die Abfrage davor ab und protokolliert das als Systemfehler. Die ersten Einträge werden jetzt per Index genommen, die Werte bleiben gleich. Wirkt nach Neues Skript und erneutem Verteilen',
  ], en: [
    'Windows script of the machines: no more "System error" (event 4100, warning) on every run - the cause was "Select-Object -First" (first network address, Defender status, the first 10 events): Windows PowerShell stops the query before it that way and logs it as system error. The first entries are now taken by index, the values stay the same. Takes effect after New script and distributing it again',
  ] },
  { version: '0.33.4', date: '2026-11-16', de: [
    'Windows- und Hyper-V-Skript: ohne Fortschrittsanzeige bei der Meldung an WhatsOnMyNet (unter der geplanten Aufgabe gibt es kein Fenster dafür)',
  ], en: [
    'Windows and Hyper-V script: no progress bar when reporting to WhatsOnMyNet (under the scheduled task there is no window for it)',
  ] },
  { version: '0.33.3', date: '2026-11-16', de: [
    'Windows- und Hyper-V-Skript: Windows protokollierte jeden Lauf als „verdächtigen“ Skriptblock (Ereignis 4104, Warnung) - wegen des eingebauten C#-Codes für das angeheftete Zertifikat und „-ExecutionPolicy Bypass“. Das Zertifikat wird jetzt in PowerShell selbst geprüft (gleich streng: genau dieser Schlüssel bzw. dieses Zertifikat), die geplante Aufgabe läuft unter RemoteSigned. Wirkt nach Neues Skript und erneutem Verteilen',
  ], en: [
    'Windows and Hyper-V script: Windows logged every run as a "suspicious" script block (event 4104, warning) - because of the built-in C# code for the pinned certificate and "-ExecutionPolicy Bypass". The certificate is now checked by PowerShell itself (just as strict: exactly this key or this certificate), the scheduled task runs under RemoteSigned. Takes effect after New script and distributing it again',
  ] },
  { version: '0.33.2', date: '2026-11-15', de: [
    'Windows-Skripte der Rechner: Das erneute Einrichten nahm der vorhandenen Kopie unter C:\\ProgramData\\WhatsOnMyNet alle Rechte - danach kam selbst SYSTEM nicht mehr daran („Zugriff verweigert“). Die Rechte werden jetzt nur am Ordner gesetzt, vorhandene Dateien erben sie wieder (auch so beschädigte), und außer SYSTEM und Administratoren hat niemand Zugriff auf den Ordner',
  ], en: [
    'Windows scripts of the machines: setting up again took all rights from the existing copy in C:\\ProgramData\\WhatsOnMyNet - afterwards not even SYSTEM could get at it ("access denied"). The rights are now set on the folder only, existing files inherit them again (also ones damaged that way), and nobody but SYSTEM and administrators has access to the folder',
  ] },
  { version: '0.33.1', date: '2026-11-15', de: [
    'Windows-Skripte der Rechner: Das erneute Einrichten (neues Skript, Update) scheiterte mit „Zugriff verweigert“, wenn die alte Kopie schreibgeschützt war - etwa weil die Einrichtungsdatei aus einem Paketordner oder einer Freigabe kam. Jetzt wird der Schreibschutz aufgehoben, ein laufender Bericht beendet und mehrmals versucht; die neue Kopie bleibt nie schreibgeschützt',
  ], en: [
    'Windows scripts of the machines: setting up again (new script, update) failed with "access denied" when the old copy was read-only - for example because the setup file came from a package folder or a share. Now the read-only flag is cleared, a running report ended and it is tried several times; the new copy is never left read-only',
  ] },
  { version: '0.33.0', date: '2026-11-15', de: [
    'Windows-Skript der Rechner: liest Netzwerkkarten, Festplatten, Defender und Firewall direkt aus WMI statt über die PowerShell-Module - mit eingeschaltetem Skriptblockprotokoll entstehen pro Lauf nicht mehr rund 70 „verdächtige“ Ereignisse 4104, sondern nur wenige „ausführliche“. Gleiche Werte; wirkt nach Neues Skript unter Einstellungen → Rechner-Skripte und erneutem Ausführen bzw. Verteilen',
  ], en: [
    'Windows script of the machines: reads network cards, disks, Defender and firewall straight from WMI instead of through the PowerShell modules - with script block logging on, a run no longer leaves some 70 "suspicious" events 4104 but only a few "verbose" ones. Same values; takes effect after New script under Settings → Machine scripts and running or distributing it again',
  ] },
  { version: '0.32.0', date: '2026-11-15', de: [
    'Sicherungen der Datenbank liegen komprimiert auf dem Server (.sqlite.gz, meist nur ein Bruchteil der Größe); Standard jetzt 10 statt 7 (wer 7 eingestellt hatte, hat jetzt 10). Vorhandene Sicherungen werden einmal komprimiert, Kopien vor Updates und vor dem Einspielen sammeln sich nicht mehr an (je die 10 neuesten). Einspielen geht mit .sqlite und .sqlite.gz',
    'Windows-Ereignisse: neue Installationen nehmen das übliche Rauschen gar nicht erst an (An-/Abmeldungen, Prozessstart, Objektzugriffe, Firewall-Verbindungen, Dienststatus 7036, DCOM 10016, WMI 5858 …); bestehende behalten ihre Liste und können sie unter Empfang einstellen mit „Übliches Rauschen einsetzen“ ergänzen. Fehlanmeldungen, Kontosperren und die fertigen Regeln bleiben unberührt',
  ], en: [
    'Database backups are kept compressed on the server (.sqlite.gz, mostly a fraction of the size); default now 10 instead of 7 (who had 7 set now has 10). Existing backups are compressed once, copies before updates and before a restore no longer pile up (the 10 newest each). Restoring takes .sqlite and .sqlite.gz',
    'Windows events: new installations do not take the usual noise at all (logons/logoffs, process start, object access, firewall connections, service state 7036, DCOM 10016, WMI 5858 …); existing ones keep their list and can add to it under Receiving settings with "Add the usual noise". Failed logons, account lockouts and the ready-made rules are not touched',
  ] },
  { version: '0.31.0', date: '2026-11-15', de: [
    'Aussehen: Standard ist wieder „wie das System“ - hell oder dunkel, wie der Rechner oder das Handy eingestellt ist; Konten auf „hell“ wurden umgestellt, eine eigene Wahl bleibt unter Mein Konto möglich',
  ], en: [
    'Look: the default is "like the system" again - light or dark as the computer or phone is set; accounts on "light" were switched over, an own choice stays possible under My account',
  ] },
  { version: '0.30.0', date: '2026-11-15', de: [
    'Ereignis-Konsole: Regeln zählen („ab 5 Treffern in 10 Minuten“, auf Wunsch je Absender), prüfen reguläre Ausdrücke (vor dem Speichern auf gefährliche Formen und Tempo geprüft, eine im Betrieb zu langsame Regel schaltet sich ab) und führen offene Ereignisse: der erste Treffer meldet, weitere zählen nur hoch; Quittieren, Schließen durch die Gegenmeldung (z. B. „Port 7 link up“ schließt nur Port 7), von Hand oder nach Zeit; Ansicht Meldungen → Offen. Neue fertige Regeln: SSH- und Windows-Anmeldefehler, Switch-Port down, USV auf Batterie',
    'Meldungen: was gespeichert wird - für alle ab einer Schwere (Empfang einstellen) und je Absender eigener Filter (alles, ab Warnung, ab Fehler … oder stumm); stumme Absender bleiben mit der Zahl der verworfenen Meldungen in der Liste',
    'Windows-Ereignisse nach Nummer filtern (Empfang einstellen): nur bestimmte Nummern annehmen und/oder bestimmte nie (z. B. 8004 Gruppenrichtlinie, 4624/4634 An- und Abmeldung); Regeln für nicht angenommene Nummern werden abgelehnt, die Regelliste warnt',
    'Umlaute: UTF-8 und Codepage von Windows gemischt in einer Zeile werden beide richtig gelesen („NT-AUTORITÄT … für“ statt „… fÃ¼r“)',
  ], en: [
    'Event console: rules count ("from 5 matches in 10 minutes", per sender if wanted), check regular expressions (checked for dangerous shapes and speed before saving, a rule too slow while running switches itself off) and keep open events: the first match notifies, further ones only count up; acknowledge, close by the counter-message (e.g. "Port 7 link up" only closes port 7), by hand or after a time; view Messages → Open. New ready-made rules: SSH and Windows failed logons, switch port down, UPS on battery',
    'Messages: what is kept - for all from a severity on (Receiving settings) and per sender its own filter (everything, warning and worse, error and worse … or muted); muted senders stay in the list with the number of dropped messages',
    'Filter Windows events by id (Receiving settings): only take some ids and/or never some (e.g. 8004 group policy, 4624/4634 logon and logoff); rules for ids not taken are refused, the rule list warns',
    'Umlauts: UTF-8 and the Windows code page mixed in one line are both read right ("NT-AUTORITÄT … für" instead of "… fÃ¼r")',
  ] },
  { version: '0.29.0', date: '2026-11-15', de: [
    'Meldungen nach Absender: je Rechner oder Gerät eine Zeile mit der letzten Meldung und den Meldungen, Warnungen und Fehlern der letzten 24 Stunden; ein Klick zeigt nur seine Meldungen, „Alle Meldungen“ wie bisher alles. Auf der Geräteseite: Mehr → Meldungen des Geräts',
    'Umlaute in Windows-Meldungen (NXLog in der Codepage von Windows) werden richtig gelesen: „NT-AUTORITÄT“ statt „NT-AUTORIT\uFFFDT“',
    'Diagnosepaket: neue Datei meldungen.json - Empfänger von Syslog und Traps (Ports, Fehler, Verbindungen), Platz der Meldungsdatei, Meldungen im Zeitraum nach Art, Schwere und NXLog-Format, Ereignisregeln mit Treffern, Wartenden und Fehlversuchen; Absender anonymisiert, Wörter der Regeln nur gezählt',
    'Meldungen: Anzahl und Platz stimmen sofort, sobald neue Meldungen kommen (zeigten bis zu einer Minute lang noch den alten Stand, nach dem Einschalten „0 gespeichert“ neben der Liste)',
  ], en: [
    'Messages by sender: one row per computer or device with the last message and the messages, warnings and errors of the last 24 hours; a click shows only its messages, "All messages" everything as before. On the device page: More → Messages of the device',
    'Umlauts in Windows messages (NXLog in the code page of Windows) are read right: "NT-AUTORITÄT" instead of "NT-AUTORIT\uFFFDT"',
    'Diagnostic package: new file meldungen.json - syslog and trap receivers (ports, errors, connections), space of the messages file, messages in the period by kind, severity and NXLog format, event rules with matches, waiting and failed attempts; senders anonymised, words of the rules only counted',
    'Messages: count and space are right as soon as new messages come (showed the old figures for up to a minute, after switching on "0 stored" next to the list)',
  ] },
  { version: '0.28.0', date: '2026-11-15', de: [
    'Meldungen in einer eigenen Datei (data/events.sqlite): die Datenbank und ihre täglichen Sicherungen bleiben klein; vorhandene Meldungen ziehen beim Update einmal um. Grenze jetzt in Speicherplatz statt 200 000 Stück: 30 Tage in höchstens 2 GB, bei knappem Datenträger bleiben mindestens 10 % frei. Die Seite zeigt belegten Platz, Meldungen am Tag, wie viele Tage der Platz reicht - und wer die meisten Meldungen schickt, wenn er nicht reicht',
  ], en: [
    'Messages in a file of their own (data/events.sqlite): the database and its daily backups stay small; existing messages move once with the update. The limit is now space instead of 200 000 pieces: 30 days in at most 2 GB, with a short disk at least 10 % stay free. The page shows the space used, messages a day, how many days the space lasts - and who sends the most when it does not',
  ] },
  { version: '0.27.0', date: '2026-11-15', de: [
    'NAS (gefunden im ersten echten Diagnosepaket): Antwortet ein beschäftigtes NAS nur halb, galten Platten, Volumes und Speicherpools für eine Abfrage als „nicht gefunden“ - nachts kamen so Dutzende Fehlalarme und Entwarnungen. Jetzt fragt WhatsOnMyNet die Tabellen nacheinander ab, erkennt unvollständige Antworten und behält fehlende Einträge bis zu zwei Abfragen lang',
    'Sensoren mit Grenze geben erst mit Abstand Entwarnung (2 °C bzw. 2 Prozentpunkte) - ein Fühler, der um seine Grenze pendelt, alarmiert nicht mehr alle 5 Minuten',
    'Proxmox: Fehlt ein Wert nur einmal, heißt es „gerade kein Wert (vom Host nicht geliefert)“ statt „dem Konto fehlen wohl Leserechte“ - das nur noch, wenn wirklich Rechte fehlen',
    'Diagnosepaket: auch der SMTP-Benutzername wird zum Platzhalter',
    'Jeder Monitor und Sensor zeigt „So wird geprüft“: was genau gefragt wird, woher die Werte kommen und wie alt sie sind, wann alarmiert wird (mit Abstand für die Entwarnung) und die letzte Antwort im Wortlaut',
    'Proxmox VE und Backup Server: Fehlgeschlagene Aufgaben zeigen die Fehlerzeilen aus dem Aufgabenprotokoll und einen verständlichen Namen statt „aptupdate“ oder „verificationjob“. Wartungsaufgaben sind gelb statt rot',
    'Paketlisten: Scheitert nur eine fremde Paketquelle (z. B. Webmin), ist das ein Hinweis und kein Fehler - Alarm gibt es nur, wenn eine offizielle Quelle von Proxmox oder Debian nicht klappt',
    'Neu: Cloud - AWS, Microsoft Azure und Google Cloud über ein Konto, das nur lesen darf: VMs mit den Prüfungen des Anbieters (Status-Checks, Resource Health) und geplanten Wartungen, Datenbanken (RDS, Azure SQL/PostgreSQL/MySQL, Cloud SQL), Load Balancer, die Alarme des Anbieters und auf Wunsch die Kosten des Monats - mit Sensoren. Fehlende Rechte werden genau benannt',
    'Neu: Meldungen der Geräte - WhatsOnMyNet empfängt SNMP-Traps (v1, v2c) und Syslog, ordnet sie dem Gerät zu und zeigt sie unter Überwachung → Meldungen. Mit „Überwachen“ wird aus einer Meldung ein Monitor, der sofort alarmiert, wenn sie wiederkommt. Aus, bis man es einschaltet; Ports 1162 und 1514 (Umleitung von 162/514 im Handbuch)',
    'Neue Prüfarten: Mailserver (SMTP, IMAP, POP3 - STARTTLS/TLS und Ablauf des Zertifikats, ohne Anmeldung), DNS-Auflösung an einem bestimmten Server mit erwarteter Antwort, LDAP/Active Directory (rootDSE, „Domänencontroller nicht synchronisiert“), Zeitserver (NTP: synchronisiert, Abweichung) und Microsoft SQL Server (Version, auch benannte Instanzen)',
    'Syslog auch über TCP (RFC 6587, Port 1514) und verschlüsselt über TLS (RFC 5425, Port 6514, mit dem Zertifikat dieses Servers) - Meldungen gehen nicht verloren und lassen sich nicht mitlesen; auch Zeilen ohne Syslog-Kopf wie von NXLog im Standardformat; einschalten unter Überwachung → Meldungen → Empfang einstellen',
    'Neu: Ereignisregeln - ausgewählte Meldungen gehen per Mail, Webhook oder ans Ticketsystem, getrennt von den Monitoren und nie an die Standard-Empfänger; fertige Regeln für Windows (Virenfund, Software-Einschränkung, AppLocker, gesperrtes Konto, Sicherheitsgruppe, gelöschtes Protokoll, neuer Dienst), einzeln mit Obergrenze je Stunde oder gesammelt, Test mit den Meldungen der letzten 7 Tage; nichts geht verloren, wenn ein Empfänger nicht erreichbar ist',
    'Windows-Ereignisse über NXLog: Ereignisnummer, Protokoll, Quelle und Konto werden erkannt und unter der Meldung gezeigt - ob NXLog im Standardformat, lesbar mit [Nummer] [Protokoll] oder als JSON schickt; die Suche findet eine Ereignisnummer',
    'Syslog über TCP/TLS: Eine einzelne zu lange Meldung wird übersprungen, statt die Verbindung zu beenden',
    'Neu: Prometheus und Grafana - /metrics mit dem Zustand aller Monitore und Sensoren (nur mit Schlüssel, nur lesend), Zertifikat zum Herunterladen für ca_file und ein fertiges Grafana-Dashboard (Einstellungen → Prometheus & Grafana)',
    'Neu: Eigene Prüfungen - Skripte im Ordner checks auf Windows- und Linux-Rechnern geben Zeilen im Checkmk-Format aus (OK/Warnung/kritisch/unbekannt), das Rechner-Skript schickt sie mit; Sensor „Eigene Prüfung …“. Gestartet wird nur, was niemand sonst ändern kann, je höchstens 30 Sekunden. Rechner-Skript dafür neu ausrollen',
    'Neu: Veeam Backup & Replication (ab 12) - Jobs mit letztem Ergebnis, letztem und nächstem Lauf, Repositories mit Platz; Sensoren für Fehler und Warnungen, zu lange nicht gelaufene Jobs und volle Repositories. Konto mit der Rolle „Veeam Backup Viewer“',
    'Neu: Microsoft 365 - Zustand der Dienste, offene Störungen, Abonnements und freie Lizenzen über Microsoft Graph (nur Leserechte); Alarm, wenn ein Dienst gestört ist oder ein Abonnement ausläuft',
    'Switches: Auslastung jedes Ports (ein/aus in Mbit/s und Prozent) aus den Byte-Zählern, mit Sensor „Auslastung Port …“ (Alarm ab 80 %) - kein Wert statt eines falschen nach einem Neustart des Switches',
    'Deutsche Meldungen: Prozentwerte jetzt mit Komma (85,5 % statt 85.5 %)',
  ], en: [
    'NAS (found in the first real diagnostic package): when a busy NAS answered only halfway, disks, volumes and storage pools counted as "not found" for one poll - at night that gave dozens of false alarms and all-clears. Now WhatsOnMyNet reads the tables one after the other, recognises incomplete answers and keeps missing entries for up to two polls',
    'Sensors with a limit only give the all-clear with a margin (2 °C or 2 percentage points) - a sensor swinging around its limit no longer alarms every 5 minutes',
    'Proxmox: a value missing for once now says "no value at the moment (not delivered by the host)" instead of "the account probably lacks read rights" - that only when rights are really missing',
    'Diagnostic package: the SMTP user name becomes a placeholder too',
    'Every monitor and sensor shows "How it is checked": what exactly is asked, where the values come from and how old they are, when it alarms (with the margin for the all-clear) and the last answer word for word',
    'Proxmox VE and Backup Server: failed tasks show the error lines from the task log and a plain name instead of "aptupdate" or "verificationjob". Upkeep tasks are yellow instead of red',
    'Package lists: when only a third-party repository fails (e.g. Webmin), that is a note, not an error - it alarms only when an official Proxmox or Debian repository fails',
    'New: cloud - AWS, Microsoft Azure and Google Cloud through an account that may only read: VMs with the checks of the provider (status checks, Resource Health) and scheduled maintenance, databases (RDS, Azure SQL/PostgreSQL/MySQL, Cloud SQL), load balancers, the alarms of the provider and, if wanted, the costs of the month - with sensors. Missing rights are named exactly',
    'New: messages of the devices - WhatsOnMyNet receives SNMP traps (v1, v2c) and syslog, matches them to the device and shows them under Monitoring → Messages. "Watch" turns a message into a monitor that alarms at once when it comes again. Off until switched on; ports 1162 and 1514 (redirect from 162/514 in the manual)',
    'New kinds of checks: mail servers (SMTP, IMAP, POP3 - STARTTLS/TLS and certificate expiry, without signing in), DNS resolution at a given server with an expected answer, LDAP/Active Directory (rootDSE, "domain controller not synchronized"), time servers (NTP: synchronized, offset) and Microsoft SQL Server (version, named instances too)',
    'Syslog also over TCP (RFC 6587, port 1514) and encrypted over TLS (RFC 5425, port 6514, with the certificate of this server) - messages are not lost and cannot be read on the way; lines without a syslog header too, like NXLog in its default format; switch on under Monitoring → Messages → Receiving settings',
    'New: event rules - chosen messages go by mail, webhook or to the ticket system, apart from the monitors and never to the default recipients; ready-made rules for Windows (virus found, software restriction, AppLocker, locked account, security group, cleared log, new service), one by one with a limit per hour or collected, test with the messages of the last 7 days; nothing is lost when a recipient cannot be reached',
    'Windows events through NXLog: event id, log, source and account are recognised and shown below the message - whether NXLog sends its default format, readable with [id] [log] or JSON; the search finds an event id',
    'Syslog over TCP/TLS: a single message that is too long is skipped instead of ending the connection',
    'New: Prometheus and Grafana - /metrics with the state of all monitors and sensors (only with a key, read only), the certificate to download for ca_file and a ready-made Grafana dashboard (Settings → Prometheus & Grafana)',
    'New: own checks - scripts in the checks folder of Windows and Linux machines print lines in the Checkmk format (OK/warning/critical/unknown), the machine script sends them along; sensor "Own check …". Only files nobody else can change are started, each for at most 30 seconds. Roll out the machine script again for this',
    'New: Veeam Backup & Replication (12 or newer) - jobs with last result, last and next run, repositories with space; sensors for errors and warnings, jobs that have not run for too long and full repositories. Account with the role "Veeam Backup Viewer"',
    'New: Microsoft 365 - service health, open incidents, subscriptions and free licences through Microsoft Graph (read permissions only); alarm when a service is degraded or a subscription runs out',
    'Switches: load of every port (in/out in Mbit/s and percent) from the byte counters, with the sensor "Load port …" (alarm from 80 %) - no value rather than a wrong one after a restart of the switch',
    'German messages: percent values now with a decimal comma (85,5 % instead of 85.5 %)',
  ] },
  { version: '0.26.0', date: '2026-11-15', de: [
    'Ausfallsicherung: Auf dem Standby lässt sich nichts mehr verstellen - keine Kanäle, E-Mail, Webhooks, Einstellungen, Benutzer, Hypervisoren oder Berichte, auch nicht, während er für den Master überwacht. Die Seiten zeigen nur an und sagen warum. Erlaubt bleiben die Steuerung der Ausfallsicherung (Entkoppeln, zum Master machen, Wartezeit) und Hell/Dunkel und Sprache des eigenen Kontos',
  ], en: [
    'Failover: nothing can be changed on the standby any more - no channels, e-mail, webhooks, settings, users, hypervisors or reports, also not while it monitors in place of the master. The pages only show and say why. Still possible: the failover controls (unpair, make master, waiting time) and light/dark and language of one\'s own account',
  ] },
  { version: '0.25.0', date: '2026-11-14', de: [
    'Benachrichtigungen: Anzeigename (Absender) pro Kanal - steht über jeder Meldung, damit man sieht, woher sie kommt; bei E-Mail als Absendername und im Betreff, bei ntfy, Gotify, Pushover & Co. als Titel, bei Discord und Mattermost als Name des Bots, im Webhook als „sender“',
    'Ausfälle in der Verlaufsgrafik: Bei Gründen ohne Doppelpunkt fehlte der erste Buchstabe („onnection refused“) - jetzt steht der Grund vollständig da',
    'Handbuch, Hilfe und Projektseite: alle Bilder im neuen, hellen Aussehen',
  ], en: [
    'Notifications: display name (sender) per channel - shown above every message so one sees where it comes from; for e-mail as the sender name and in the subject, for ntfy, Gotify, Pushover & co. as the title, for Discord and Mattermost as the bot name, in the webhook as "sender"',
    'Outages in the history chart: reasons without a colon lost their first letter ("onnection refused") - now the reason is shown in full',
    'Manual, help and project page: all pictures in the new, light look',
  ] },
  { version: '0.24.0', date: '2026-11-14', de: [
    'Neues Aussehen: ruhiger und heller im Stil einer Mac-App - Systemschrift (San Francisco auf dem Mac, sonst Inter), weiche Flächen, abgerundete Schaltflächen, Reiter als Segmente, durchscheinende Seitenleiste; die Anmeldeseite mit dem Radar auf tiefem Blau',
    'Hell ist jetzt der Standard. Dunkel oder „Wie das System“ stellt jeder unter Mein Konto → Darstellung um; Konten, die noch auf dem alten Standard „Wie das System“ standen, sind jetzt hell',
  ], en: [
    'New look: calmer and lighter in the style of a Mac app - system font (San Francisco on a Mac, Inter elsewhere), soft surfaces, rounded buttons, tabs as segments, a translucent sidebar; the sign-in page with the radar on deep blue',
    'Light is the default now. Everyone switches to dark or "like the system" under My account → Appearance; accounts still on the old default "like the system" are light now',
  ] },
  { version: '0.23.0', date: '2026-11-14', de: [
    'Tipp „Per Skript überwachen“ jetzt auch bei Linux-Rechnern und Hypervisoren wie Proxmox (bisher vor allem Windows) und unter Virtualisierung bei Proxmox-Knoten ohne Skript - freundlich formuliert: zusätzliche Infos über das System. Er verschwindet von selbst, sobald das Gerät Werte liefert (Skript oder iDRAC/iLO), und lässt sich pro Gerät mit „Nicht mehr anzeigen“ ausblenden',
    'Skript-Dialoge und Tipp: Link „Was bringt das Skript?“ direkt zum passenden Abschnitt der Hilfe; Hilfe und Handbuch erklären ausführlicher, wofür das Skript gut ist (gerade bei Mini-PCs ohne Server-Hardware)',
  ], en: [
    'Tip "Monitor with script" now also for Linux machines and hypervisors such as Proxmox (so far mainly Windows), and under Virtualisation for Proxmox nodes without the script - in friendly words: additional information about the system. It disappears by itself once the device delivers values (script or iDRAC/iLO) and can be hidden per device with "Do not show again"',
    'Script dialogs and tip: link "What does the script bring?" straight to the matching section of the help; help and manual explain in more detail what the script is good for (especially on mini PCs without server hardware)',
  ] },
  { version: '0.22.0', date: '2026-11-14', de: [
    'Mehrere Sensoren oder Monitore ankreuzen und löschen: nach dem Bestätigen passierte nichts - jetzt werden sie gelöscht. Ebenso das Einspielen einer hochgeladenen Sicherung',
    'Neue NAS: Sensoren nur auf den Datenvolumes (/volume1 …), nicht auf der Systempartition (/, /opt) oder internen Ordnern wie /volume1/@docker',
    'USV: die Restlaufzeit unter einer Stunde in Minuten („reicht 25 Min.“ statt „reicht 0 Std.“)',
    'Diagnosepaket (Einstellungen → Diagnose): ein ZIP für die Fehlersuche mit Protokoll, Warnungen und Fehlern, Monitoren, Sensoren, Geräten mit ihren Werten, Hypervisoren, Scans und Einstellungen - für 1 bis 30 Tage oder seit dem letzten Update. Standardmäßig anonymisiert mit Platzhaltern, die in jedem Paket gleich bleiben und sich nachschlagen lassen; nie mit Kennwörtern oder Schlüsseln, nichts wird verschickt. Das Programm bewahrt sein Protokoll dafür 30 Tage auf',
    'Hilfe, Handbuch und Projektbeschreibung: Ping in einem Proxmox-LXC freischalten (ping_group_range im LXC setzen, Schritt für Schritt); der Hinweis beim Scan zeigt dorthin',
    'Nichts doppelt: Einen Monitor oder Sensor für etwas, das schon überwacht wird, gibt es kein zweites Mal (Hinweis mit dem Namen des vorhandenen) - Rechnername und IP desselben Geräts gelten als dasselbe Ziel, mehrere Dienste eines Servers bleiben möglich. Schon vorhandene Doppelte werden nach dem Update einmal zusammengelegt (der laufende bleibt)',
    'Scan: Ein gefundenes Gerät, das vermutlich schon im Inventar ist (gleicher Rechnername, z. B. zweite Netzwerkkarte, oder gleiche IP mit anderer MAC), steht mit Tipp in der Liste und wird beim Übernehmen übersprungen - „Diesem Gerät zuordnen“ oder „Trotzdem als neues Gerät“',
    'Inventar: Geräte, die vermutlich doppelt drin sind, stehen oben als Hinweis und lassen sich zusammenführen (Monitore, Sensoren, Verlauf und Werte gehen mit)',
    'Windows- und Linux-Rechner ohne Skript: Tipp auf der Geräteseite „Per Skript überwachen“ (CPU, RAM, Laufwerke, Dienste, Updates); auch nach dem Übernehmen aus dem Scan',
  ], en: [
    'Tick several sensors or monitors and delete them: nothing happened after confirming - now they are deleted. The same for restoring an uploaded backup',
    'New NAS: sensors only on the data volumes (/volume1 …), not on the system partition (/, /opt) or internal folders such as /volume1/@docker',
    'UPS: runtime left under an hour in minutes ("lasts 25 min" instead of "lasts 0 h")',
    'Diagnostic package (Settings → Diagnostics): a ZIP for troubleshooting with log, warnings and errors, monitors, sensors, devices with their values, hypervisors, scans and settings - for 1 to 30 days or since the last update. Anonymised by default with placeholders that stay the same in every package and can be looked up; never with passwords or keys, nothing is sent anywhere. For it the program keeps its log for 30 days',
    'Help, manual and project description: allowing ping in a Proxmox LXC (set ping_group_range inside the LXC, step by step); the notice of the scan points there',
    'Nothing twice: a monitor or sensor for something watched already is refused (with the name of the existing one) - host name and IP of the same device count as the same target, several services of one server stay possible. Duplicates from before are merged once after the update (the running one stays)',
    'Scan: a device found that is probably in the inventory already (same host name, e.g. a second network card, or same IP with another MAC) is listed with a tip and skipped when adopting - "Assign to this device" or "Add as new device anyway"',
    'Inventory: devices that are probably in it twice are shown at the top and can be merged (monitors, sensors, history and values go along)',
    'Windows and Linux machines without script: tip on the device page "Monitor with script" (CPU, RAM, drives, services, updates); also after adopting from the scan',
  ] },
  { version: '0.21.0', date: '2026-11-14', de: [
    'Gleich überwacht: Übernommene oder neu angelegte Geräte bekommen sofort einen Monitor (Weboberfläche, sonst Ping) und, sobald sie Werte liefern, ein paar wichtige Sensoren - Toner beim Drucker, Volumes, RAID und Temperatur beim NAS, CPU, RAM, Systemlaufwerk, Temperatur und Dienste bei Rechnern mit Skript, Knoten, Speicher und Sicherungen bei Hypervisoren. Abschaltbar unter Einstellungen → Benachrichtigungen',
    'Neue Bilder in der Projektbeschreibung und im Handbuch: Diagramm mit Ausfällen, Sensor mit Grenzwert, Sensoren, Ausfallsicherung; Übersicht „Auf einen Blick“',
    'Neuigkeiten auch als Datei im Projekt (CHANGELOG.md, englisch CHANGELOG.en.md) und als Text jeder Version auf GitHub - dieselben Texte wie hier',
  ], en: [
    'Watched right away: adopted or newly added devices get a monitor at once (web interface, else ping) and, as soon as they deliver values, a few important sensors - toner for printers, volumes, RAID and temperature for a NAS, CPU, RAM, system drive, temperature and services for machines with the script, nodes, storage and backups for hypervisors. Can be switched off under Settings → Notifications',
    'New pictures in the project description and the manual: chart with outages, sensor with limit, sensors, failover; "At a glance" overview',
    'Changelog also as a file in the project (CHANGELOG.md, English CHANGELOG.en.md) and as the text of every release on GitHub - the same texts as here',
  ] },
  { version: '0.20.0', date: '2026-11-14', de: [
    'Ausfallsicherung (Einstellungen → Ausfallsicherung): ein zweites WhatsOnMyNet als Standby. Koppeln mit Adresse und Code vom Master; der Standby übernimmt jede Minute ein Lebenszeichen und alle 5 Minuten die Daten, alarmiert selbst nicht und zeigt nur an. Antwortet der Master länger als eingestellt (Standard 10 Minuten) nicht, überwacht und alarmiert der Standby; ist der Master wieder da, gibt er ab und holt dessen Daten. „Zum Master machen“ für den Fall, dass der alte nicht wiederkommt',
  ], en: [
    'Failover (Settings → Failover): a second WhatsOnMyNet as standby. Pair it with address and code of the master; the standby takes a sign of life every minute and the data every 5 minutes, does not alarm itself and only shows. When the master does not answer for longer than set (10 minutes by default), the standby monitors and alarms; when the master is back, it hands back and takes its data. "Make this the master" for when the old one does not come back',
  ] },
  { version: '0.19.0', date: '2026-11-14', de: [
    'Diagramm eines Monitors oder Sensors: Ausfälle rot hinterlegt mit Beginn, Ende und Dauer, darunter als Liste mit Grund; Zusammenfassung (wie oft, wie lange); Fadenkreuz mit Uhrzeit und Wert beim Zeigen; bei Sensoren der Grenzwert als Linie; Zeitachse mit Uhrzeiten und Tagen, auch am Telefon gut lesbar',
    'Kaffee-Knopf unter „Über WhatsOnMyNet“ wie der offizielle Buy-Me-a-Coffee-Knopf (gelb, Tassen-Logo, „Buy me a coffee“); das Logo auch klein im Menü - alles im Programm enthalten, nichts wird aus dem Internet geladen',
  ], en: [
    'Chart of a monitor or sensor: outages with a red background with start, end and length, listed below with their reason; summary (how often, how long); crosshair with time and value when pointing; for sensors the alarm limit as a line; time axis with hours and days, readable on a phone too',
    'Coffee button under "About WhatsOnMyNet" like the official Buy Me a Coffee button (yellow, cup logo, "Buy me a coffee"); the logo also small in the menu - all shipped with the program, nothing is loaded from the internet',
  ] },
  { version: '0.18.0', date: '2026-11-14', de: [
    'Überwachung: mehrere Monitore oder Sensoren ankreuzen (auch „alle angezeigten“) und gemeinsam bearbeiten - Prüfintervall, Fehlversuche, Zeitlimit, Wiederholung, Eskalation und Kanäle, bei Sensoren auch Bedingung und Grenzwert; nur ausgefüllte Felder werden geändert. Pausieren, Fortsetzen und Löschen gehen ebenfalls für alle auf einmal',
  ], en: [
    'Monitoring: tick several monitors or sensors (also "all shown") and edit them together - check interval, failed checks, time limit, repeat, escalation and channels, for sensors also condition and limit; only filled-in fields change. Pause, resume and delete work for all of them at once as well',
  ] },
  { version: '0.17.0', date: '2026-11-14', de: [
    'Sensor anlegen: Werte, die schon ein Sensor überwacht, werden nicht noch einmal angeboten (auch nicht über den Hypervisor, wenn das Linux-Skript denselben Wert liefert)',
    'Dialoge: Enter speichert, Fehler stehen direkt am betroffenen Feld; Einstellungen am Handy als Auswahlliste',
    'Rechnername: von Hand eingetragen bleibt er - der Scan füllt ihn nur, solange er leer ist oder vom Scan stammt (gilt auch für Namen, die vor dem Update von Hand eingetragen wurden)',
    'Monitore mit gespeichertem Passwort werden bei neuer IP des Geräts pausiert und zeigen „Gerät hat neue IP - Passwort bitte neu eingeben“; mit neuem Passwort laufen sie an der neuen Adresse weiter. Die Benachrichtigungskanäle des Monitors erfahren davon; kehrt das Gerät zur alten Adresse zurück, läuft er von selbst wieder',
    'Übernehmen und Ignorieren nur noch aus dem neuesten Scan eines Subnetzes (ältere Scans bleiben lesbar, „Nicht mehr ignorieren“ geht weiter); „Wartung“ wird ab Beginn des Wartungsfensters angezeigt',
    'Scan: öffentliche Netze dürfen nur Administratoren scannen; die Tiefenprüfung fragt bei unbekannten Geräten erst Port 4742 und prüft Kartenterminals nur schonend',
    'Sicherheit: CSV-Export entschärft auch Formeln nach einem Komma; die Sicherung zum Herunterladen liegt nur für WhatsOnMyNet lesbar im Datenordner',
    'Code-Audit - Sicherheit: HSTS nie mit einem hochgeladenen, selbst signierten Zertifikat; ein hochgeladenes Zertifikat wird nicht mehr durch ein selbst erzeugtes ersetzt (auch nicht bei fehlenden Metadaten oder gleichzeitiger Erneuerung); zusätzliche Schutz-Header für den Browser',
    'Code-Audit - Sicherheit: AD kann den letzten Administrator nicht mehr herabstufen; nach einer Wiederherstellung müssen sich alle neu anmelden; die Liste ignorierter Geräte zeigt standortbeschränkten Konten nur ihre Standorte',
    'Code-Audit - Stabilität: ein Proxmox-Token mit unzulässigen Zeichen kann den Server nicht mehr beenden (wird beim Speichern abgelehnt); ein kaputter Zeitstempel im Linux-Skript verwirft nicht mehr den ganzen Bericht',
    'Code-Audit - Inventar: ein Rechner-Skript mit dem gemeinsamen Schlüssel landet nie auf einem Gerät mit anderer MAC; Monitore aller Arten folgen dem Gerät bei neuer IP (auch bei Änderung von Hand; mit gespeichertem Passwort bleiben sie an der alten Adresse); keine doppelten Geräte ohne MAC bei der Übernahme; Übernahme aus einem älteren Scan zeigt das Gerät nicht fälschlich online; Weblink wird bei IP-Wechsel nicht mehr verfälscht; Umbenennen ändert nur den Gerätenamen am Anfang der Monitornamen; Typwechsel räumt alte SNMP-Meldungen weg; Redfish macht aus einem Hypervisor keinen Server',
    'Code-Audit - Scan: HPE-Geräte (iLO, Aruba) werden nicht mehr als Drucker erkannt, Samsung-/LG-Fernseher und Dahua-/Uniview-Kameras richtig; Abbruch wirkt sofort; überlappende Subnetze werden nur einmal gescannt; der Nacht-Scan läuft auch nach Mitternacht nach; Scans von Agenten werden aufgeräumt',
    'Code-Audit - Alarme: ein Ausfall, der über ein Wartungsfenster hinaus andauert, meldet sich nicht doppelt, und die Entwarnung nennt die ganze Dauer',
    'Bedienung: kein doppeltes Anlegen bei mehrfachem Klick auf Speichern; Fehlermeldungen in Dialogen sichtbar; Handy-Ansicht ohne seitliches Scrollen; Leser und Bearbeiter bekommen passende Hinweise; Portnamen ohne englische Begriffe; Sprachwechsel auf Anmelde-/Einrichtungsseite behält die Eingaben; besser per Tastatur und Screenreader bedienbar (Sprunglink, Menü, Beschriftungen)',
  ], en: [
    'Add sensor: values another sensor already watches are not offered again (also not through the hypervisor when the Linux script delivers the same value)',
    'Dialogs: Enter saves, errors are shown at the field concerned; settings on phones as a selection list',
    'Host name: typed by hand it stays - the scan only fills it while it is empty or came from the scan (also for names typed by hand before the update)',
    'Monitors with a stored password are paused when their device gets a new IP and show "device has a new IP - please enter the password again"; with a new password they continue at the new address. The notification channels of the monitor are told; when the device returns to the old address, it runs again by itself',
    'Adopt and ignore only from the newest scan of a subnet (older scans stay readable, "stop ignoring" still works); "maintenance" is shown from the start of the window',
    'Scan: only administrators may scan public networks; the deep check first asks port 4742 for unknown devices and checks card terminals gently only',
    'Security: CSV export also neutralises formulas after a comma; the backup for download is stored in the data folder, readable for WhatsOnMyNet only',
    'Code audit - security: HSTS never with an uploaded certificate that is self-signed; an uploaded certificate is no longer replaced by a generated one (not even with missing metadata or a renewal at the same time); additional protective browser headers',
    'Code audit - security: AD can no longer demote the last administrator; after a restore everyone signs in again; the list of ignored devices shows location-restricted accounts only their locations',
    'Code audit - stability: a Proxmox token with invalid characters can no longer stop the server (refused when saving); a broken timestamp in the Linux script no longer discards the whole report',
    'Code audit - inventory: a host script with the shared key never lands on a device with another MAC; monitors of all kinds follow the device to a new IP (also when changed by hand; with a stored password they stay at the old address); no duplicate devices without MAC when adopting; adopting from an older scan no longer shows the device online by mistake; web link no longer garbled on IP change; renaming only changes the device name at the start of monitor names; type change clears old SNMP messages; Redfish no longer turns a hypervisor into a server',
    'Code audit - scan: HPE devices (iLO, Aruba) are no longer taken for printers, Samsung/LG TVs and Dahua/Uniview cameras recognised; cancel acts at once; overlapping subnets are scanned once; the night scan also catches up after midnight; agent scans are cleaned up',
    'Code audit - alarms: an outage lasting beyond a maintenance window is not reported twice, and the all-clear states the full duration',
    'Usability: no duplicates when clicking save several times; error messages visible in dialogs; phone view without sideways scrolling; viewers and editors get fitting hints; port names without English terms in German; language switch on the sign-in/setup page keeps the input; better keyboard and screen reader support (skip link, menu, labels)',
  ] },
  { version: '0.16.0', date: '2026-11-13', de: [
    'Sensor bearbeiten: wird ein anderer Wert gewählt, bekommt der Sensor dessen Namen (z. B. „pve2: Temperatur: NVMe nvme0 Sensor 2“) - außer der Name wird im Dialog selbst geändert',
    'Beim Update einmalig: alle Sensoren werden nach ihrem Wert benannt, damit alte Namen wie „Temperatur pve2“ nach einem Wechsel des Werts wieder stimmen',
  ], en: [
    'Edit sensor: choosing another value gives the sensor its name (e.g. "pve2: Temperature: NVMe nvme0 Sensor 2") - unless the name is changed in the dialog itself',
    'Once with the update: all sensors are named after their value, so old names like "Temperatur pve2" are right again after the value was changed',
  ] },
  { version: '0.15.0', date: '2026-11-13', de: [
    'Ein Dialog für alle Sensoren: ob vom Gerät im Inventar oder vom Host unter Virtualisierung - ein Proxmox-Knoten zeigt dieselbe Liste mit den Werten von Proxmox und denen des Linux-Skripts (jede Temperatur, Festplatten, Dienste). Doppelte Werte (CPU, RAM, höchste Temperatur) nur einmal. Unter Virtualisierung nach Knoten gruppiert. Bestehende Sensoren lassen sich beim Bearbeiten auf jeden Wert der Liste umstellen',
  ], en: [
    'One dialog for all sensors: whether from the device in the inventory or from the host under Virtualization - a Proxmox node shows the same list with the values of Proxmox and those of the Linux script (every temperature, disks, services). Values both deliver (CPU, RAM, highest temperature) only once. Under Virtualization grouped by node. Existing sensors can be switched to any value of the list when editing',
  ] },
  { version: '0.14.1', date: '2026-11-13', de: [
    'Sensor anlegen: jede Temperatur, jede Festplatte und jedes Zertifikat steht mit Namen in der Auswahl (z. B. „Temperatur: NVMe nvme0 Sensor 2“) statt zigmal nur „Temperatur“; bei vielen Werten nach Bereichen gruppiert',
    'Kaffee-Knopf unter „Über WhatsOnMyNet“ gelb, damit er auffällt',
  ], en: [
    'Add sensor: every temperature, disk and certificate is listed by name (e.g. "Temperature: NVMe nvme0 Sensor 2") instead of "Temperature" many times; with many values grouped by area',
    'Coffee button under "About WhatsOnMyNet" in yellow so it stands out',
  ] },
  { version: '0.14.0', date: '2026-11-13', de: [
    'Alarme sagen, was los ist: bei Messwerten „Grenzwert überschritten - 83,9 °C (≥ 80)“ und „wieder im normalen Bereich“, bei Zuständen „Störung“/„wieder in Ordnung“, ohne Werte „keine aktuellen Werte“ - „nicht erreichbar“ nur noch für Webseite, Port und Ping. Ergebnisse der Prüfungen auf Deutsch',
    'Sensoren eigener Menüpunkt unter Überwachung (Monitore - Sensoren - Wartungsfenster)',
    'Wartungsfenster: Auswahl nach Monitoren und Sensoren, je Gerät bzw. Hypervisor gruppiert, mit Suche und „ganzes Gerät“; auf der Seite jedes Monitors/Sensors „Zeiten ohne Alarm“ mit „Zeitfenster ohne Alarm“ nur für diesen',
  ], en: [
    'Alarms say what is going on: for measured values "limit exceeded - 83.9 °C (≥ 80)" and "back in the normal range", for states "fault"/"fine again", without values "no current values" - "down" only for web page, port and ping',
    'Sensors have their own menu entry under Monitoring (monitors - sensors - maintenance windows)',
    'Maintenance windows: choice by monitors and sensors, grouped per device or hypervisor, with search and "whole device"; on the page of each monitor/sensor "times without alarm" with "time window without alarm" for just this one',
  ] },
  { version: '0.13.0', date: '2026-11-13', de: [
    'Proxmox-VE-Cluster: einen Knoten eintragen genügt - WhatsOnMyNet holt sich die Adressen und Zertifikate der anderen Knoten vom Cluster selbst. Antwortet der eingetragene Knoten nicht, wird der nächste gefragt (mit demselben Token, Zertifikat geprüft); die Seite Virtualisierung zeigt, über welchen Knoten gelesen wurde',
  ], en: [
    'Proxmox VE cluster: entering one node is enough - WhatsOnMyNet gets the addresses and certificates of the other nodes from the cluster itself. If the entered node does not answer, the next one is asked (with the same token, certificate checked); the virtualisation page shows which node was read through',
  ] },
  { version: '0.12.0', date: '2026-11-13', de: [
    'Sensor „Temperatur“ direkt am Proxmox-Knoten (Virtualisierung → Sensor anlegen): die höchste Temperatur des Knotens mit Alarm, Warnschwelle vom Chip',
  ], en: [
    'Sensor "Temperature" right at the Proxmox node (Virtualization → Add sensor): the highest temperature of the node with alarm, limit from the chip',
  ] },
  { version: '0.11.0', date: '2026-11-13', de: [
    'Temperaturen von Linux-Rechnern und Proxmox-Knoten: das Linux-Skript liest CPU, NVMe, Chipsatz und Mainboard (wie „sensors“, ohne lm-sensors und ohne root) - mit Sensoren „Temperatur“ und „die höchste“, Warnschwelle vom Chip selbst. Auf der Seite Virtualisierung steht die Temperatur am Knoten. Linux-Skript einmal neu erzeugen',
  ], en: [
    'Temperatures of Linux machines and Proxmox nodes: the Linux script reads CPU, NVMe, chipset and mainboard (like "sensors", without lm-sensors and without root) - with sensors "Temperature" and "the highest", warning limit from the chip itself. The virtualisation page shows the temperature at the node. Create the Linux script once more',
  ] },
  { version: '0.10.2', date: '2026-11-13', de: [
    'Menü passt auch in niedrige Fenster: es lässt sich scrollen und rückt bei wenig Höhe enger zusammen - Konto, Abmelden, Version und Kaffee-Link sind immer erreichbar',
    'Code-Audit - Sicherheit: AD-Anmeldung zählt Fehlversuche je Konto (auch bei gleichzeitigen Versuchen und anderer Schreibweise), verrät nicht mehr, ob ein AD-Passwort stimmt, und angemeldete AD-Benutzer werden alle 15 Minuten neu geprüft (im AD gesperrt → abgemeldet, andere Gruppe → neue Rolle)',
    'Code-Audit - Sicherheit: ein gespeichertes Passwort (Datenbank, Netzlaufwerk, Proxmox-Token) geht nur noch an die Adresse, für die es eingegeben wurde; ein angehefteter Firmen-CA prüft wieder den Namen des Servers; Datenbank-Monitore können das Server-Zertifikat prüfen',
    'Code-Audit - Sicherheit: Standort-Beschränkungen bleiben auch, wenn ein Standort gelöscht wird; Scan-Agenten ändern nur Geräte ihres Standorts; der gemeinsame Rechner-Schlüssel erreicht keine Geräte mit eigenem Schlüssel; Windows-Skript schützt seinen Ordner vor dem Kopieren',
    'Code-Audit - Stabilität: ein bösartiges Gerät kann Scan, Monitoring und Benachrichtigungen nicht mehr anhalten oder den Server beenden (Zeitlimits für die ganze Abfrage, Größengrenzen, kein Absturz durch kaputte NetBIOS-Pakete)',
    'Code-Audit - Alarme: Wartung am Switch hält die Alarme dahinter zurück, Zertifikatswarnungen kommen nach einer Wartung nach, Entwarnung an die Eskalation auch nach einer Wartung, keine Alarme pausierter Monitore, gelöschte Kanäle verschwinden aus allen Monitoren, Zeitumstellung der Uhr hält die Prüfungen nicht an',
    'Code-Audit - Daten: Wiederherstellung prüft die Sicherung vorher vollständig (Schema-Update probeweise, ein Administrator vorhanden) und behält die letzten Änderungen in der Kopie davor; zwei gleich große NAS-Volumes, anders geschriebene Seriennummern und lange Linux-Laufwerksnamen werden richtig erkannt',
    'Selbstsigniertes Zertifikat: bei der Erneuerung bleibt der Schlüssel - Rechner-Skripte melden weiter. Windows-Skripte einmal neu erzeugen (sie prüfen jetzt den Schlüssel statt des Zertifikats)',
    'Handbuch: Tabellen werden als Tabellen angezeigt; Hinweise zu KVM-Rechten, Windows-Update, Scan-Agent mit Firmen-CA',
  ], en: [
    'Menu fits low windows too: it scrolls and moves closer together when there is little height - account, sign-out, version and coffee link always reachable',
    'Code audit - security: AD sign-in counts failed attempts per account (also for attempts at the same time and other spellings), no longer tells whether an AD password is right, and signed-in AD users are checked again every 15 minutes (disabled in AD → signed out, other group → new role)',
    'Code audit - security: a stored password (database, network drive, Proxmox token) only goes to the address it was entered for; a pinned company CA checks the server name again; database monitors can check the server certificate',
    'Code audit - security: location limits stay when a location is deleted; scan agents only change devices of their location; the shared machine key reaches no device with a key of its own; the Windows script protects its folder before copying',
    'Code audit - stability: a malicious device can no longer hold scan, monitoring and notifications or end the server (deadlines for the whole request, size limits, no crash from broken NetBIOS packets)',
    'Code audit - alarms: maintenance on the switch holds back the alarms behind it, certificate warnings come after a maintenance, all clear to the escalation also after a maintenance, no alarms of paused monitors, deleted channels leave all monitors, setting the clock back does not stop the checks',
    'Code audit - data: a restore checks the backup completely first (schema update tried, an administrator present) and keeps the latest changes in the copy before; two NAS volumes of the same size, serial numbers written differently and long Linux drive names are recognised correctly',
    'Self-signed certificate: the key stays when it is renewed - machine scripts go on reporting. Create Windows scripts once more (they now check the key instead of the certificate)',
    'Manual: tables are shown as tables; notes on KVM rights, Windows Update, scan agent with a company CA',
  ] },
  { version: '0.10.1', date: '2026-11-13', de: [
    'Virtualisierung, Netzwerk-Controller, Server-Hardware: die kompakte Ansicht schon ab zwei Hosts',
    'Kaffee-Link sichtbar unten im Menü',
  ], en: [
    'Virtualisation, network controllers, server hardware: the compact view from two hosts on',
    'Coffee link visible at the bottom of the menu',
  ] },
  { version: '0.10.0', date: '2026-11-13', de: [
    'Rechner-Skripte melden Hardware (Modell, Seriennummer, BIOS, CPU, Speicher, Netzwerkkarten), Festplatten mit Zustand, Updates und Neustart, Virenschutz, Firewall, kritische Ereignisse und Zertifikate - Skript einmal neu erzeugen und verteilen',
    'Server-Hardware über iDRAC, iLO, XClarity, Supermicro (Redfish): Lüfter, Netzteile, Temperaturen, RAID und Laufwerke, Gesamt- und Stromzustand, mit Sensoren',
    'Virtualisierung übersichtlich auch bei vielen Hosts: Lage in Zahlen, eine Zeile je Host, Probleme zuerst, Suche bis hinunter zur VM',
    'Über WhatsOnMyNet: für alle über die Versionsnummer unten links erreichbar, mit „Was ist neu“, Quellcode, Website und Kaffee-Link',
    'Proxmox Backup Server: Port 8007 und Token-ID @pbs beim Anlegen richtig vorbelegt',
  ], en: [
    'Machine scripts report hardware (model, serial number, BIOS, CPU, memory, network cards), disks with health, updates and restart, virus protection, firewall, critical events and certificates - create and roll out the script once more',
    'Server hardware through iDRAC, iLO, XClarity, Supermicro (Redfish): fans, power supplies, temperatures, RAID and drives, overall and power state, with sensors',
    'Virtualisation clear also with many hosts: the situation in numbers, one line per host, problems first, search down to the VM',
    'About WhatsOnMyNet: reachable for everyone by the version number at the bottom left, with "What\'s new", source code, website and coffee link',
    'Proxmox Backup Server: port 8007 and token ID @pbs filled in correctly when adding',
  ] },
  { version: '0.9.0', date: '2026-11-13', de: [
    'Verlauf über Monate: 30 Tage, 90 Tage und ein Jahr, mit Spanne vom niedrigsten zum höchsten Wert und Verfügbarkeitsleiste',
    'USV-Werte: Synology, USV-Netzwerkkarten (UPS-MIB, APC), Linux (NUT, apcupsd) und Windows (USB) - Netz oder Akku, Akkustand, Restlaufzeit, Last',
    'Eskalation: ist eine Störung nach einer eingestellten Zeit nicht behoben, geht eine Meldung zusätzlich an weitere Kanäle',
  ], en: [
    'History over months: 30 days, 90 days and a year, with the range from lowest to highest value and an availability strip',
    'UPS values: Synology, UPS network cards (UPS-MIB, APC), Linux (NUT, apcupsd) and Windows (USB) - mains or battery, charge, runtime, load',
    'Escalation: when an outage is not solved after a set time, a message also goes to further channels',
  ] },
  { version: '0.8.0', date: '2026-11-13', de: [
    'Abhängigkeiten: fällt ein Switch aus, kommt eine Meldung statt einer Alarmflut - alles dahinter ist Folgestörung',
    '„Rechner per Skript“ direkt unter „Überwachen“ und „Monitor anlegen“',
    'Scan: ignorierte Geräte lassen sich zurückholen',
  ], en: [
    'Dependencies: when a switch fails, one message instead of an alarm flood - everything behind it is a follow-up outage',
    '"Machine by script" right under "Monitor" and "Add monitor"',
    'Scan: ignored devices can be brought back',
  ] },
  { version: '0.7.0', date: '2026-11-13', de: [
    'Windows- und Linux-Rechner per Skript überwachen, ohne Agent - mit Deinstallationsskript',
    'Gerätedaten bleiben aktuell, ein Gerätetausch an gleicher Adresse wird erkannt',
    'Netzwerk-Controller: UniFi, Omada und MikroTik; bessere Erkennung beim Scan',
  ], en: [
    'Monitor Windows and Linux machines by script, without agent - with uninstall script',
    'Device data stays current, an exchanged device at the same address is recognised',
    'Network controllers: UniFi, Omada and MikroTik; better recognition while scanning',
  ] },
  { version: '0.6.0', date: '2026-11-13', de: [
    'Eigenes Erscheinungsbild',
    'Monitoring: Messwerte direkt in der Liste',
    '15 weitere Benachrichtigungsdienste mit Anleitung',
    'Virtualisierung: VMware, XCP-ng, Hyper-V, Nutanix, oVirt und KVM neben Proxmox',
    'Gerät umbenennen nimmt die Monitore mit; Seriennummer, Modell und Firmware per SNMP ins Gerät',
  ], en: [
    'An appearance of its own',
    'Monitoring: measured values right in the list',
    '15 more notification services with instructions',
    'Virtualisation: VMware, XCP-ng, Hyper-V, Nutanix, oVirt and KVM next to Proxmox',
    'Renaming a device renames its monitors; serial number, model and firmware by SNMP into the device',
  ] },
  { version: '0.5.0', date: '2026-11-13', de: [
    'Übersichtlichere Oberfläche',
    'Active Directory: Zertifikat vom DC abrufen, Test Schritt für Schritt',
    'Proxmox: geführte Einrichtung; Berichte für einzelne Geräte',
  ], en: [
    'A clearer interface',
    'Active Directory: fetch the certificate from the DC, test step by step',
    'Proxmox: guided setup; reports for single devices',
  ] },
  { version: '0.4.0', date: '2026-11-13', de: [
    'Sensoren auf Gerätewerte, Proxmox VE und Backup Server, Netzlaufwerke (SMB)',
    'Geplante Berichte per E-Mail, Sicherung und Wiederherstellung im Browser',
    'Anmeldung mit zweitem Faktor; Handbuch als PDF und Hilfe in der App',
  ], en: [
    'Sensors on device values, Proxmox VE and Backup Server, network drives (SMB)',
    'Planned reports by e-mail, backup and restore in the browser',
    'Two-factor sign-in; manual as PDF and help in the app',
  ] },
  { version: '0.3.0', date: '2026-11-12', de: [
    'Nächtlicher Leicht-Scan mit Meldung neuer Geräte, Drucker, Switches und NAS per SNMP',
    'Docker-Container und Datenbanken überwachen, Netzplan',
    'Anmeldung mit Active Directory, Rechte pro Standort, Scan-Agent für Außenstellen',
  ], en: [
    'Nightly light scan with notice of new devices, printers, switches and NAS by SNMP',
    'Monitor Docker containers and databases, network map',
    'Sign-in with Active Directory, rights per location, scan agent for branch offices',
  ] },
  { version: '0.2.0', date: '2026-11-12', de: [
    'Monitoring: Prüfungen, Alarme per E-Mail, Telegram und Webhook, Zertifikate, Wartungsfenster',
    'Inventar: Vorschläge beim Tippen und Sammelbearbeitung',
  ], en: [
    'Monitoring: checks, alarms by e-mail, Telegram and webhook, certificates, maintenance windows',
    'Inventory: suggestions while typing and bulk edit',
  ] },
  { version: '0.1.0', date: '2026-11-12', de: ['Die erste Version: Netzwerkscan, Geräteerkennung und Inventar'], en: ['The first version: network scan, device recognition and inventory'] },
];
