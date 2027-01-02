# WhatsOnMyNet - Handbuch

WhatsOnMyNet findet, was in deinem Netz läuft, und hält nur das im Inventar, was du übernimmst. Dazu überwacht es Geräte, Dienste und Webseiten, liest Drucker, Switches, NAS und Hypervisoren (Proxmox, VMware, Hyper-V …) aus und meldet sich per E-Mail, Messenger, Push aufs Handy oder Webhook, wenn etwas nicht stimmt.

![Übersicht](img/dashboard-de.png)

## Installation

WhatsOnMyNet läuft als Docker-Container mit Host-Netzwerk - nur so sieht der Scan die MAC-Adressen der Geräte.

1. `docker-compose.yml` und `env.example` aus dem Release in einen Ordner legen, `env.example` in `.env` umbenennen.
2. In der `.env` bei Bedarf Ports (`WOMN_HTTPS_PORT`, Standard 8743), Zeitzone (`TZ`) und Besitzer der Daten (`PUID`/`PGID`) anpassen.
3. `docker compose up -d` - oder den Stack in Dockhand anlegen.
4. Den **Einrichtungscode** aus dem Log holen (`docker compose logs whatsonmynet`) und `https://<server>:8743/setup` öffnen. Dort legst du den ersten Administrator an.

Die Oberfläche läuft immer über HTTPS. Beim ersten Start erzeugt WhatsOnMyNet ein selbstsigniertes Zertifikat; ein eigenes (PEM oder PFX) lädst du unter *Einstellungen → HTTPS-Zertifikat* hoch.

**Zertifikat wechseln, ohne etwas neu zu verteilen:** Rechner-Skripte, Hyper-V-/libvirt-Skripte, Scan-Agenten und der Standby vertrauen dem **Schlüssel** des Zertifikats. Behält das neue Zertifikat den Schlüssel, gilt es sofort. Hat es einen anderen, wird es erst **vorbereitet** (noch nicht verwendet): WhatsOnMyNet nennt den neuen Schlüssel in jeder Antwort, über die Verbindung, der sie schon vertrauen, und sie merken ihn sich (Windows: `womn-host-keys.txt` neben dem Skript, Linux: `keys` im Cache-Ordner, Scan-Agent: in seiner Zustandsdatei). Die Seite zeigt, wer ihn schon kennt - Rechner-Skripte melden alle 5 Minuten, der Standby fragt jede Minute. Kennen ihn alle, **Jetzt wechseln**. Wer ihn noch nicht kennt, steht mit Namen da; wechselst du trotzdem, hört er auf zu senden, bis er neu eingerichtet ist (ein Standby übernimmt sonst nach seiner Wartezeit). Skripte älter als 0.63 lernen den Schlüssel nach ihrem Selbst-Update. Das bisherige Zertifikat bleibt als `*.bak` im Ordner `tls` liegen.

**Ping:** Der Container läuft ohne Root-Rechte. Ping funktioniert, wenn der Host normalen Benutzern ICMP erlaubt (`net.ipv4.ping_group_range`, bei Debian/Ubuntu/Proxmox Standard). Ohne Ping findet der Scan Geräte trotzdem über ARP und TCP.

**Ping im Proxmox-LXC freischalten** (im LXC ist es meist aus - `cat /proc/sys/net/ipv4/ping_group_range` zeigt `1 0`). Im LXC als root, nicht auf dem Proxmox-Host:

```sh
echo 'net.ipv4.ping_group_range = 0 65535' > /etc/sysctl.d/99-ping.conf
sysctl -p /etc/sysctl.d/99-ping.conf
docker compose restart
```

Die Einstellung bleibt nach einem Neustart erhalten und braucht keine zusätzlichen Rechte für den Container. Höher als `65535` geht im unprivilegierten LXC nicht („Invalid argument“). In der `docker-compose.yml` geht es nicht: Docker erlaubt `sysctls` im Host-Netzwerk nicht.

## Erste Schritte

**Die Liste „Erste Schritte“:** Auf einer neuen Installation zeigt die *Übersicht* Administratoren, was als Nächstes dran ist: Standort mit Subnetz anlegen, Netzwerk scannen, gefundene Geräte übernehmen, Kanal für Meldungen einrichten, ersten Monitor anlegen und - für ein eigenes Konto - die Zwei-Faktor-Anmeldung. Jeder Schritt hat einen Knopf, der direkt an die richtige Stelle führt; was erledigt ist, hakt WhatsOnMyNet selbst ab. Ist alles erledigt, verschwindet die Liste; **Ausblenden** blendet sie vorher für alle Administratoren aus.

![Erste Schritte auf einer neuen Installation](img/start-de.png)

**Suche über alles:** Mit **Strg K** (Mac: **⌘K**), mit **/** oder über *Suchen …* oben im Menü findest du von jeder Seite aus Geräte (Name, IP, MAC - auch ohne Trennzeichen -, Rechnername, Seriennummer, Verantwortlicher, Schlagwort), Monitore und Sensoren (mit ihrem Zustand), Standorte, Hypervisoren und andere Hosts, Benutzer, die Seiten des Menüs, die Bereiche der Einstellungen (auch über ihr Thema, z. B. „Mail“) und Kapitel dieses Handbuchs. Pfeiltasten wählen, Enter öffnet, Esc schließt. Jeder findet nur, was er auch sehen darf - ein Benutzer mit Standort-Einschränkung nur die Geräte seiner Standorte.

![Suche über alles](img/search-de.png)

Jeder Bereich unter *Einstellungen* beginnt mit einem kurzen Hinweis, wozu er da ist, und einem Link zum passenden Abschnitt dieses Handbuchs.

1. **Standort anlegen** (*Standorte*): Name und Subnetze, z. B. „Hauptgebäude“ mit `192.168.10.0/24`.
2. **Netzwerk scannen** (*Netzwerk scannen*): Standort anhaken, „Scan starten“. Der Radar zeigt die gefundenen Geräte; der Scan ist schonend (ARP, 26 typische Ports, SNMP nur lesend).
3. **Übernehmen**: Im Ergebnis unter „Neu“ Typ und Name prüfen, Geräte anhaken, „Ins Inventar übernehmen“. Was du nicht im Inventar willst, „Ignorieren“. Versehentlich ignoriert? Im Reiter „Ignoriert“ anhaken und „Nicht mehr ignorieren“ (steht dann wieder unter „Neu“) oder gleich „Ins Inventar übernehmen“. Die ganze Liste steht unter *Einstellungen → Ignorierte Geräte*. Übernehmen und Ignorieren geht nur aus dem neuesten Scan eines Subnetzes - hat ein neuerer Scan das Subnetz erfasst, bleibt ein älterer Scan lesbar, übernommen oder ignoriert wird im neueren. „Nicht mehr ignorieren“ geht auch im älteren Scan.

![Scan mit Radar](img/scan-de.png)

Die MAC-Adresse ist die Identität eines Geräts: Bekommt es eine neue IP, übernimmt der nächste Scan sie automatisch und schreibt es in den Verlauf. Einen Rechnernamen, den du von Hand eingetragen hast, lässt der Scan stehen; er füllt den Rechnernamen nur, solange das Feld leer ist oder der Name vom Scan stammt. Leerst du das Feld, füllt der Scan es wieder.

**Schon im Inventar?** Findet der Scan ein Gerät, das vermutlich schon im Inventar steht - gleicher Rechnername (z. B. die zweite Netzwerkkarte eines NAS) oder gleiche IP mit anderer MAC (VM, ausgetauschtes Gerät) -, steht in der Liste ein Tipp mit dem vorhandenen Gerät. Beim Übernehmen wird es übersprungen. „Diesem Gerät zuordnen“ übernimmt bei gleicher IP die neue MAC bzw. legt die zweite Netzwerkkarte mit Hinweis auf die Ignorierliste; „Trotzdem als neues Gerät“ nimmt es doch auf. Stehen Geräte schon doppelt im Inventar (gleicher Rechnername), zeigt das Inventar oben einen Hinweis mit „Zusammenführen“.

**Nichts doppelt überwachen:** Einen Monitor oder Sensor für etwas, das schon überwacht wird, legt WhatsOnMyNet kein zweites Mal an - es nennt den vorhandenen. Rechnername und IP desselben Geräts gelten als dasselbe Ziel; mehrere Dienste eines Servers (Weboberfläche, SSH, Datenbank …) gehen natürlich. Windows- und Linux-Rechner ohne Skript zeigen auf der Geräteseite den Tipp „Per Skript überwachen“.

## So ist WhatsOnMyNet aufgebaut: alles vom Gerät aus

Seit Version 0.60 geht alles vom **Gerät** aus. Das Menü hat nur noch wenige Einträge, und was zu einem Gerät gehört, steht auf seiner Seite:

- **Hinzufügen** - der Knopf oben im Menü bietet alles, was man anlegen kann: Netzwerk scannen, Gerät von Hand, Webseite oder Dienst überwachen, Messwert, Hypervisor und Sicherung, Netzwerk-Controller, Management-Chip, Cloud, Rechner melden lassen, Meldungen empfangen. Ein Klick führt zur richtigen Seite und öffnet dort gleich den Dialog - du musst nicht wissen, wo das steht.
- **Inventar** - was du hast. Oben zeigen Kacheln, was es gibt - *Geräte*, *Virtualisierung und Sicherung*, *Netzwerk und Firewall*, *Server-Hardware*, *Cloud und Dienste* -, jeweils mit Anzahl und rot, wie viele davon Probleme haben (ein Gerät: ein Monitor gestört oder im letzten Scan nicht gesehen, wie der Filter *Mit Problemen*; eine Anbindung: wie der Filter *Probleme* ihrer Liste); ein Klick zeigt die Liste. Die vier Kacheln nach *Geräte* sind die *Anbindungen*: was WhatsOnMyNet über eine Schnittstelle liest - Hypervisoren und Sicherung (Proxmox, VMware, Hyper-V, Veeam, TrueNAS …), Netzwerk-Controller (UniFi, Omada, MikroTik), Management-Chips von Servern (iDRAC, iLO …), Cloud-Konten und Microsoft 365.
- **Geräteseite** - alles zu einem Gerät: Reiter *Zustand* (auf einen Blick), *Überwachung* (alle Monitore und Sensoren dieses Geräts, mit **Überwachen** und **Sensor anlegen**), *Anbindungen* (der Hypervisor mit seinen Knoten, VMs und Speichern, der Management-Chip mit Lüftern und Netzteilen, der Controller …), *Angaben*, *Netzwerk*, *Verlauf*. Ein Access Point oder Switch, den ein Controller verwaltet, zeigt „Verwaltet von …“.
- **Überwachung** - alles, was überwacht wird, in **einer** Liste, nach Gerät: was gestört ist, steht oben. Der Filter *Erreichbarkeit* zeigt Ping, Ports, Webseiten und Dienste, *Messwerte* die Sensoren (Temperaturen, Füllstände, VMs, Festplatten …). Was zu keinem Gerät im Inventar gehört (eine Webseite draußen, ein Gruppen-Alarm), steht unter *Ohne Gerät*. Die Ansicht *Nach Zustand* oder *Nach Gruppe* gibt es weiter. Reiter *Wartungsfenster* und *Statusseiten*.
- **Meldungen**, **Berichte**, **Netzwerk scannen**, **Netzplan** und **Standorte** sind geblieben, wie sie waren.

![Hinzufügen](img/addmenu-de.png)

**Kurze Einführung:** Nach dem Update zeigt WhatsOnMyNet einmal in wenigen Schritten, wo was jetzt steht (Überwachung, Inventar, Hinzufügen - für alle, die anlegen dürfen -, Geräteseite). Mit *Überspringen* oder *Fertig* kommt sie für dein Konto nicht wieder - auch nicht in einem anderen Browser. Unter *Hilfe* → **Kurze Einführung** siehst du sie jederzeit noch einmal. Auf dem Handy (schmales Fenster, Menü eingeklappt) kommt sie erst im breiten Fenster.

**Wo ist was hin?** *Monitoring* und *Sensoren* sind jetzt die Seite *Überwachung* (Filter *Messwerte* = die frühere Seite *Sensoren*). *Virtualisierung*, *Netzwerk-Controller*, *Server-Hardware* und *Cloud* sind jetzt Kacheln oben im *Inventar* (zusammen die *Anbindungen*) - und jede Anbindung zusätzlich auf der Seite ihres Geräts. Alte Links und Lesezeichen führen von selbst an die neue Stelle.

**Welche Anbindung gehört zu welchem Gerät?** Beim Update ordnet WhatsOnMyNet jede Anbindung über ihre Adresse dem passenden Gerät im Inventar zu (IP oder Rechnername; beim Management-Chip der Server über MAC-Adresse oder Seriennummer). Passt keins oder mehr als eins, bleibt sie ohne Gerät und steht weiter im *Inventar* unter ihrer Kachel - nichts geht verloren. Mit **Gerät zuordnen** wählst du das Gerät selbst (oder „Keinem Gerät“); was du wählst, ändert WhatsOnMyNet danach nicht mehr. Cloud-Konten und Microsoft 365 sind Dienste ohne eigenes Gerät. Bindest du auf der Seite eines Geräts etwas an, gehört es gleich zu diesem Gerät.

## Inventar

![Inventar](img/inventory-de.png)

- **Suchen und filtern** nach Name, IP, MAC, Hersteller, Typ, Standort oder Schlagwort; Export als CSV oder JSON.
- **Geräteseite**: alle Angaben, Kauf- und Garantiedaten, Notizen, Schnellzugriff auf die Weboberfläche, was der Scan erkannt hat, Verlauf aller Änderungen.
- **Vorschläge beim Ausfüllen**: Hersteller, Modell, Betriebssystem, Verantwortlicher, Lieferant und Schlagwörter schlagen vor, was schon im Inventar steht. Ein bekanntes Modell füllt Hersteller und Typ aus.
- **Mehrfachauswahl**: Geräte anhaken und gemeinsam bearbeiten (Typ, Standort, Hersteller, Modell, Daten, Schlagwörter) oder löschen. Ist schon etwas angehakt, wählt ein Klick in die Zeile das Gerät aus; geöffnet wird dann über den Namen.
- **Tiefenprüfung**: prüft ein einzelnes Gerät mit einer längeren Port-Liste. Telematik-Geräte (Konnektor, Kartenterminal) werden immer nur schonend geprüft. Bei einem noch unklaren Gerät fragt die Tiefenprüfung zuerst nur Port 4742 (SICCT) ab - antwortet ein Kartenterminal, bleibt es beim schonenden Profil.

## Nächtlicher Leicht-Scan

**Von sich aus scannt WhatsOnMyNet nichts:** Bei einer neuen Installation ist der nächtliche Scan aus. Die Seite *Netzwerk scannen* sagt das und bietet Administratoren **Nächtlichen Scan einschalten** an (das steht im Protokoll); Installationen von vor 0.42 behalten ihre Einstellung. Eingeschaltet sucht WhatsOnMyNet jede Nacht (Standard 02:30) in allen Subnetzen deiner Standorte nur nach Geräten: ARP, NetBIOS und - wenn erlaubt - Ping; in gerouteten Subnetzen zusätzlich wenige TCP-Verbindungsversuche (Ports 443, 80, 22, 445, 3389) und die ARP-Tabelle der Router per SNMP. Keine Port-Prüfung der Geräte, keine Webanfragen. Bekannte Geräte bekommen ihre neue IP; ein Gerät, das zum allerersten Mal auftaucht, wird einmal gemeldet. Einstellungen, Uhrzeit und „Jetzt ausführen“ findest du unter *Einstellungen → Scan*.

## Überwachung

![Monitoring](img/monitoring-de.png)

**Gleich überwacht:** Übernimmst du Geräte aus dem Scan ins Inventar (oder legst eins von Hand an), bekommt jedes sofort einen Monitor: die Weboberfläche, sonst Ping oder einen offenen Port. Sobald das Gerät Werte liefert, kommen ein paar wichtige Sensoren dazu:

- **Drucker:** jede Tonerkartusche und Störungen
- **NAS:** Volumes, RAID, Zustand (System, Lüfter, Netzteil) und Temperatur
- **USV:** Netz/Akku, Ladung und Restlaufzeit
- **Windows- und Linux-Rechner mit Skript:** online, CPU, RAM, Systemlaufwerk, höchste Temperatur, ausgefallene Dienste und der Zustand der Speicherpools (ZFS, RAID, Storage Spaces)
- **Hosts unter Virtualisierung:** Knoten, Speicher und Sicherungen; bei Backup Server Datenspeicher und Aufgaben; bei Controllern die Geräte; bei Servern mit Verwaltungschip der Zustand

Das gilt für Geräte und Hosts, die neu dazukommen, und jeweils einmal: Löschst du einen dieser Sensoren, kommt er nicht wieder. Abschalten unter *Einstellungen → Benachrichtigungen → Neue Geräte automatisch überwachen*.

Ein Monitor prüft regelmäßig (20 Sekunden bis 24 Stunden) und meldet sich erst nach mehreren Fehlversuchen hintereinander. Arten:

- **Web (HTTP/S)** mit Statuscodes, Stichwort und Ablaufdatum des Zertifikats (Warnung z. B. 30, 14 und 7 Tage vorher)
- **TCP-Port** und **Ping**
- **Docker-Container** (über einen Socket-Proxy, *Einstellungen → Docker*): läuft, startet ständig neu, Healthcheck „unhealthy“
- **Datenbanken**: MariaDB/MySQL, PostgreSQL, Redis/Valkey - Anmeldung und eine harmlose Abfrage
- **Netzlaufwerk (SMB)**: Windows-Freigaben und NAS - siehe unten
- **Mailserver**: SMTP, IMAP oder POP3 - Begrüßung, STARTTLS bzw. TLS und Ablauf des Zertifikats; ohne Anmeldung, es wird keine Mail verschickt
- **DNS-Auflösung**: ein Name (A, AAAA, MX, TXT, SRV …) an einem bestimmten DNS-Server, optional mit erwarteter Antwort - z. B. ob der interne DNS die richtige IP liefert
- **LDAP / Active Directory**: liest die rootDSE ohne Anmeldung (LDAPS oder StartTLS) - meldet, wenn ein Domänencontroller nicht synchronisiert ist; dazu der Ablauf des Zertifikats
- **Zeitserver (NTP)**: antwortet, ist selbst synchronisiert, und seine Uhr weicht höchstens so viele Millisekunden von der des WhatsOnMyNet-Servers ab
- **Microsoft SQL Server**: Anmeldevorbereitung (PRELOGIN) ohne Konto - Version und Verschlüsselung; benannte Instanzen über den SQL Browser
- **Telefonanlage (SIP)**: fragt Anlage, Trunk oder Telefon mit OPTIONS (über UDP, TCP oder TLS), was sie können - ohne Anmeldung, es klingelt nichts. Mehr als „Port 5060 offen“: es antwortet wirklich der SIP-Dienst. Jede Antwort zählt als erreichbar, auch „Anmeldung nötig“ (401/407) oder „nicht gefunden“ (404), denn so antworten viele Anlagen auf eine Frage ohne Konto; nur ein Serverfehler (5xx, z. B. „503 Service Unavailable“) und keine Antwort lösen Alarm aus. Über UDP wird die Frage bei Verlust im Abstand von 0,5, 1, 2 und 4 Sekunden wiederholt. Mit TLS wird auch der Ablauf des Zertifikats überwacht. Antwortet die Anlage nicht, prüfe, ob sie Anfragen von der Adresse des WhatsOnMyNet-Servers zulässt (z. B. die Sperrliste von 3CX oder fail2ban bei Asterisk).
- **Bildgebung (DICOM)**: baut zu PACS, Röntgen-, Ultraschall- oder anderem DICOM-Gerät eine Verbindung (Association) auf und schickt C-ECHO, den „DICOM-Ping“ - es werden keine Bilder und keine Patientendaten abgefragt oder gespeichert. Einzutragen sind der **AE-Titel des Geräts** (wie dort eingestellt; viele Geräte nehmen jeden Titel an) und der **eigene AE-Titel**, unter dem sich WhatsOnMyNet meldet (Standard `WHATSONMYNET`). Nimmt das Gerät nur bekannte Gegenstellen an, diesen Titel dort eintragen - sonst meldet die Prüfung „Verbindung abgelehnt: eigener AE-Titel dort unbekannt“. Standardport 104, viele Geräte nutzen 11112; DICOM über TLS wird nicht geprüft.
- **Meldung (Trap/Syslog)**: siehe *Meldungen der Geräte*
- **Sensor** (Wert eines Geräts, Rechners mit Skript, Hypervisors oder Controllers) und **SNMP-Wert (OID)** - siehe unten

Auf der Geräteseite legt „Überwachen“ einen passenden Monitor an. Ändert sich die IP eines Geräts, ziehen seine Monitore mit. Ausnahme: Ein Monitor mit gespeichertem Passwort (Datenbank, Netzlaufwerk) wird pausiert, denn das Passwort wurde für die alte Adresse eingegeben und geht nie ungefragt an eine andere. Er zeigt „Gerät hat neue IP - Passwort bitte neu eingeben“, seine Benachrichtigungskanäle bekommen eine Meldung, und im Bearbeiten-Dialog ist die neue Adresse schon eingetragen: Mit dem Passwort gespeichert läuft er wieder. Kehrt das Gerät zur alten Adresse zurück, läuft er von selbst weiter. Benennst du das Gerät um, heißen seine Monitore und Sensoren auch gleich so, damit ein Alarm den aktuellen Namen nennt (ein Monitor mit selbst vergebenem Namen ohne den Gerätenamen bleibt, wie er ist).

![Monitor mit Verlauf](img/monitor-de.png)

**Benachrichtigungen** (*Einstellungen → Benachrichtigungen → Kanal hinzufügen*): Dienst wählen, die kurze Anleitung im Formular befolgen, speichern und mit **Testnachricht** prüfen. Mit dem **Anzeigenamen** (Absender) steht über jeder Meldung, woher sie kommt - praktisch, wenn mehrere Installationen in denselben Chat melden. Bei E-Mail ist er der Name des Absenders und steht im Betreff, bei ntfy, Gotify, Pushover & Co. ist er der Titel, bei Discord und Mattermost der Name des Bots.

- **Häufig:** E-Mail (über den SMTP-Server), Telegram-Bot, Webhook mit eigener JSON-Vorlage (z. B. für n8n oder ein Skript)
- **Chat und Messenger:** Discord, Slack, Microsoft Teams (Workflows; Adressen auf logic.azure.com hat Microsoft am 30.11.2025 abgeschaltet - die neue Adresse des Workflows enthält powerplatform.com), Google Chat, Mattermost, Rocket.Chat, **Synology Chat** (eigener Chat auf der Synology, mit App fürs Handy; ein selbst ausgestelltes Zertifikat wird beim Speichern gemerkt. Fällt diese Synology aus, kommt auch die Meldung darüber nicht an - dafür einen zweiten Kanal behalten, z. B. E-Mail), Matrix/Element, Signal (über signal-cli-rest-api), WhatsApp (CallMeBot, an die eigene Nummer)
- **Push aufs Handy:** ntfy, Gotify, Pushover, Pushbullet, Home Assistant (Companion-App)
- **Alles andere:** Apprise - eine Brücke zu über 100 weiteren Diensten (SMS, Threema …)

Tokens, Schlüssel und Webhook-Adressen werden verschlüsselt gespeichert und nie wieder angezeigt. Störungen kommen bei Push-Diensten mit hoher Priorität.

**Wartungsfenster** (*Überwachung → Wartungsfenster*): einmalig oder an bestimmten Wochentagen von-bis (auch über Mitternacht). Es gilt für die angehakten Monitore und Sensoren - die Auswahl ist nach Gerät bzw. Hypervisor gruppiert, mit Suche, ein Haken beim Gerät nimmt alles davon. Nichts angehakt = alles. Schneller für einen einzelnen: auf der Seite des Monitors oder Sensors unter *Zeiten ohne Alarm* → **Zeitfenster ohne Alarm** (vorbelegt: täglich 20-23 Uhr, z. B. für die Zeit des Backups, in der eine SSD warm wird). Geprüft und aufgezeichnet wird auch im Wartungsfenster, nur die Meldungen schweigen. Der Status „Wartung“ steht ab Beginn des Fensters da (nicht erst nach der nächsten Prüfung) und verschwindet mit seinem Ende.

**Zu sehen, damit niemand erschrickt** – etwa bei einem Backup-System, das von 18 Uhr bis morgens um 10 aus ist: Der Monitor zeigt in der Liste *Wartung bis morgen 10:00 · Backup-Nacht* (mit Werkzeug-Symbol), auf seiner Seite einen Hinweis mit Fenster und Ende. Die Geräteseite sagt oben *Gerät im Wartungsfenster „Backup-Nacht“ bis morgen 10:00*, im Inventar steht in der Spalte Status dasselbe statt *Monitor gestört* oder *fehlt*. Ein Gerät im Wartungsfenster zählt nicht als Problem (Filter *Mit Problemen*) und auf der Übersicht nicht als fehlend; dort stehen die Monitore im Wartungsfenster still unter *Monitoring*. Unter *Wartungsfenster* ist das gerade laufende markiert. Bei mehreren Fenstern gilt das, das am längsten dauert.

**Was in einem Alarm steht:** Webseite, Port und Ping melden „ist nicht erreichbar“. Ein Messwert meldet „Grenzwert überschritten - 83,9 °C (≥ 80)“ und später „wieder im normalen Bereich“, ein Zustand (Dienst, VM, Festplatte, Container …) „Störung“ und „wieder in Ordnung“, ein Sensor ohne aktuelle Werte „keine aktuellen Werte“. Deutsche Kanäle bekommen auch die Einzelheiten auf Deutsch.

**So wird geprüft:** Jede Detailansicht eines Monitors oder Sensors zeigt, was genau gefragt wird (Adresse, Statuscode, Suchwort, OID, Freigabe, Messwert eines Geräts oder Hypervisors), woher die Werte kommen und wie alt sie sind (z. B. „neu alle 5 min · Stand vor 2 min“), wann alarmiert wird - mit Grenze, Abstand für die Entwarnung und Zahl der Fehlversuche - und die letzte Antwort im Wortlaut. So lässt sich jede Meldung bis zu ihrer Quelle zurückverfolgen.

### Mehrere Monitore oder Sensoren auf einmal ändern

In der Liste *Überwachung* hat jede Zeile ein Kästchen, das Kästchen im Tabellenkopf nimmt alle gerade angezeigten (Suche und Filter gelten). Darüber erscheint eine Leiste mit der Anzahl und den Knöpfen **Pausieren**, **Fortsetzen**, **Löschen** (mit Rückfrage) und **Gemeinsam bearbeiten**. Im Dialog stehen die Felder aus *Erweitert*: Prüfen alle, Alarm nach … Fehlversuchen, Zeitlimit, Alarm wiederholen, Eskalation sowie - nach einem Haken bei *Kanäle ändern* - die Eskalations- und Benachrichtigungskanäle; bei Sensoren außerdem Bedingung und Grenzwert. Alle Felder stehen auf *unverändert*: Geändert wird nur, was du ausfüllst, alles andere bleibt bei jedem Monitor, wie es war. Ist ein Wert ungültig (z. B. weniger als 20 Sekunden), wird nichts geändert. Bedingung und Grenzwert gehen nur an Sensoren mit Zahlenwert; Zustands-Sensoren (online, in Ordnung …) werden dabei übersprungen, die Meldung nennt ihre Anzahl. Bearbeiter mit Standort-Beschränkung können nur Monitore ihrer Standorte auswählen. Ist schon etwas angekreuzt, wählt ein Klick irgendwo in eine Zeile sie aus oder ab – geöffnet wird dann nur mit Klick auf den Namen, ein Fehlklick wirft die Auswahl also nicht weg. Die Auswahl bleibt auch stehen, wenn du einen Eintrag öffnest und zurückgehst (im selben Browser-Tab). Das gilt ebenso im Inventar.

### Eskalation

Bleibt eine Störung zu lange bestehen, soll es noch jemand anderes erfahren, z. B. die Leitung oder eine zweite Bereitschaft. Dafür gibt es die **Eskalation**.

- **Für alle Monitore:** *Einstellungen → Benachrichtigungen → Eskalation*. Dort wählst du, nach wie vielen Minuten noch gestört (15 Min. bis 8 Std.) eskaliert wird und an welche Kanäle. Die Kanäle legst du vorher wie gewohnt an, etwa eine eigene E-Mail oder einen zweiten Telegram-Chat.
- **Je Monitor:** Im Formular unter *Erweitert → Eskalation* stellst du eine andere Zeit ein, schaltest sie ab (*nie eskalieren*) oder wählst eigene Kanäle. Ohne eigene Auswahl gelten die Einstellungen für alle.
- Die Eskalation kommt **einmal je Störung**, mit hoher Priorität: „🚨 Eskalation: Firewall ist seit 30 Min. nicht erreichbar“. Ist die Störung behoben, kommt die Entwarnung auch an die Eskalationskanäle.
- Folgestörungen (siehe Abhängigkeiten) und Wartungsfenster eskalieren nicht. Im Verlauf des Monitors steht *Eskaliert*, mit den Kanälen, die erreicht wurden.

### Verlauf über Monate

Auf der Seite eines Monitors wählst du den Zeitraum: **24 h, 3 T, 7 T** zeigen jede einzelne Prüfung, **30 T, 90 T, 1 J** die Zusammenfassung.

- **Linie:** der Mittelwert, bei 30 Tagen je 6 Stunden, sonst je Tag. Je nach Monitor ist das die Antwortzeit oder der gemessene Wert, etwa CPU oder Füllstand.
- **Fläche:** der Bereich vom niedrigsten bis zum höchsten Wert.
- **Leiste darunter:** zeigt die Verfügbarkeit. Grün heißt immer erreichbar bzw. in Ordnung, gelb kurz gestört, rot länger gestört. Wenn du mit der Maus auf einen Abschnitt zeigst, stehen dort Datum, Prozent und Werte.

**Ausfälle im Diagramm:** Über dem Diagramm steht, wie oft der Monitor im gewählten Zeitraum ausgefallen ist, wie lange zusammen und wie lange am längsten (bei Sensoren: wie oft Alarm war). Jeder Ausfall ist rot hinterlegt, von der ersten fehlgeschlagenen Prüfung bis zur nächsten erfolgreichen. Darunter stehen die Ausfälle als Liste mit Beginn, Ende, Dauer und Grund, bei Sensoren mit dem höchsten (oder niedrigsten) Wert während des Alarms. Zeigst du auf eine Zeile, wird der Ausfall im Diagramm hervorgehoben. Klickst du im Diagramm in einen Ausfall, springt die Liste zur passenden Zeile.

**Zeigen statt suchen:** Wenn du mit der Maus über das Diagramm fährst (am Telefon: tippen), zeigt eine Linie die Stelle. Ein Kasten nennt Uhrzeit und Wert, bei fehlgeschlagenen Prüfungen den Grund und innerhalb eines Ausfalls dessen Zeitraum. Bei Sensoren zeigt eine gestrichelte rote Linie den Grenzwert.

Einzelne Prüfungen werden 7 Tage aufbewahrt, die stündliche Zusammenfassung gut ein Jahr. Für die ersten Monate nach dem Update auf 0.9 gilt: Ältere Stunden kennen nur den Mittelwert, die Fläche erscheint erst für neue Daten.

### Gruppen

Monitore und Sensoren lassen sich in **Gruppen** ordnen, z. B. „Webseiten“, „Telefonie“, „Speicher“ (Formular → *Gruppe*; vorhandene werden vorgeschlagen). Ohne eigene Gruppe gilt der **Standort des Geräts** als Gruppe, sonst *Ohne Gruppe*. Mehrere auf einmal: in der Liste ankreuzen → *Ändern* → *Gruppe* (oder *Aus der Gruppe nehmen*).

- **Ansicht „Nach Gruppe“** wie in Uptime Kuma (Auswahl über der Liste; sobald es eine eigene Gruppe gibt, ist sie der Standard, der Browser merkt sich die Wahl): Jede Gruppe ist eine eigene Zeile mit Zustand, einem Balken für alle Mitglieder (rot, wo eines gestört war – der Tooltip nennt es), dem Mittel ihrer Verfügbarkeit und „2 von 6 gestört“; die Mitglieder stehen eingerückt darunter. Gibt es für die Gruppe einen Gruppen-Monitor, ist er diese Zeile – mit seinen eigenen Prüfungen und Verfügbarkeit, ein Klick öffnet ihn. Gruppen mit einer Störung stehen oben und sind immer aufgeklappt, die übrigen lassen sich zuklappen. Die Suche findet auch Gruppennamen. Bei den Sensoren genauso.
- **Ein Alarm für die ganze Gruppe:** *Monitor anlegen* → *Gruppe*. Er ist gestört, wenn **ein** Mitglied gestört ist – oder erst, wenn **alle** gestört sind (z. B. zwei redundante Internetleitungen). Es zählen gestörte und nicht erreichbare Mitglieder; pausierte, solche im Wartungsfenster und noch nicht geprüfte nicht. Er hat eigene Kanäle, Eskalation und Wartungsfenster wie jeder Monitor. Tipp: Kanäle nur beim Gruppen-Monitor setzen, nicht bei den Mitgliedern – dann kommt ein Alarm statt vieler.
- **Wartungsfenster:** Monitore mit eigener Gruppe stehen dort unter *Gruppe …* – ein Haken nimmt die ganze Gruppe.
- Eine Webseite ohne Gerät gehört so trotzdem irgendwohin. Läuft sie auf einem eigenen Server, kann sie zusätzlich von dessen Ping **abhängen** (unten): Fällt der Server aus, kommt nur dessen Alarm.

### Statusseiten ohne Anmeldung

![Statusseite](img/statuspage-de.png)

Wie in Uptime Kuma: eine Seite, die ohne Anmeldung zeigt, was läuft und was nicht – für Kollegen, den Empfang oder einen Bildschirm im Flur. Es gibt sie erst, wenn ein Administrator eine anlegt: *Überwachung → Statusseiten → Statusseite anlegen*.

- **Was sie zeigt**, bestimmst du: Gruppen und einzelne Monitore, in deiner Reihenfolge, jeweils unter einem **angezeigten Namen** (leer = der Name in WhatsOnMyNet). Eine Gruppe ist eine Zeile („Teilweise gestört“, wenn ein Teil ausfällt) – oder mit *Jeden einzeln zeigen* ein Abschnitt mit ihren Monitoren.
- Je Zeile: Zustand (*In Betrieb*, *Gestört*, *Teilweise gestört*, *Wartung*, *Nicht überwacht*), die **letzten 90 Tage** als Balken (auf dem Handy 30) und die Verfügbarkeit in Prozent (abschaltbar). Oben die Gesamtlage („Störung bei 2 von 6“ – gezählt werden die Zeilen mit eigenem Zustand, nicht ausgeschaltete oder noch nicht geprüfte), darunter auf Wunsch ein **Hinweis** (z. B. eine angekündigte Wartung) und eine Beschreibung.
- **Nie** auf der Seite: Adressen, Ziele und Fehlertexte – nur Namen: die du vergibst, sonst die der Monitore (bei *Jeden einzeln zeigen* also z. B. „DC01 Ping“ – dann lieber Gruppe als eine Zeile). Sie lädt nichts aus dem Internet, hat kein JavaScript und aktualisiert sich jede Minute; Suchmaschinen sollen sie nicht aufnehmen.
- **Zugang:** *Geheimer Link* (Standard) – eine Adresse aus Zufallszeichen, nur wer sie bekommt, sieht die Seite; *Neuer Link* macht den alten sofort ungültig. Oder *Eigene Adresse* wie `/status/it` – die kann jeder aufrufen, der sie kennt. Beide lassen sich auf **Netze beschränken** (z. B. `10.0.10.0/24`); hinter einem Reverse Proxy zählt die Adresse, die er weitergibt (`WOMN_TRUST_PROXY`).
- Ein gelöschter Monitor verschwindet von der Seite (beim Zusammenführen doppelter Monitore zeigt die Zeile auf den verbliebenen, mit ihrem Namen).
- Eine ausgeschaltete, gelöschte oder für das Netz nicht freigegebene Seite antwortet genauso wie eine, die es nie gab: „nicht gefunden“.

### Abhängigkeiten: keine Alarmflut

Fällt ein Switch aus, sind auch alle Geräte dahinter nicht mehr erreichbar. Damit dann nicht zwanzig Meldungen kommen, kann jeder Monitor von einem anderen **abhängen** (Formular → *Hängt ab von*, z. B. der Ping auf den Switch oder den Internet-Router).

- Ist der Monitor davor gestört, gilt der dahinter als **Folgestörung** (hohler roter Punkt) und meldet nichts extra. Gemeldet wird nur die Ursache.
- Fallen beide gleichzeitig aus, wartet der dahinter kurz auf das Ergebnis des Monitors davor, statt selbst Alarm zu schlagen.
- Läuft der Monitor davor wieder, werden die dahinter sofort neu geprüft. Wer dann noch gestört ist, hat ein eigenes Problem und meldet sich ganz normal.
- Ketten sind möglich (Internet-Router → Core-Switch → Etagen-Switch → Drucker). Kreise lehnt das Programm ab.

**Automatisch über den Switch-Port:** Wird ein Switch per SNMP abgefragt, weiß WhatsOnMyNet, an welchem Switch ein Gerät steckt. Beim **Überwachen** eines Geräts ist der Monitor seines Switches dann schon als Abhängigkeit vorausgewählt. Auf der Seite des Switch-Monitors steht zudem, wie viele überwachte Geräte an ihm stecken und noch von nichts abhängen. **Hinter diesen Monitor hängen** ordnet sie alle auf einmal zu.

## Meldungen der Geräte: SNMP-Traps und Syslog

Viele Geräte melden ein Problem von sich aus, sobald es passiert: Ein Switch meldet einen getrennten Port, eine USV den Wechsel auf Akku, ein NAS eine Plattenwarnung, eine Firewall einen Ausfall der Leitung. WhatsOnMyNet empfängt diese Meldungen - **SNMP-Traps** (v1, v2c, auch Informs) und **Syslog** (RFC 3164 und 5424, über UDP, TCP oder verschlüsselt über TLS) - und ordnet sie über die Adresse dem Gerät im Inventar zu.

1. *Meldungen* → **Empfang einschalten**: SNMP-Traps und/oder Syslog anhaken. Traps werden nur mit einer bekannten Community angenommen (leer = die Communities des Scans).
2. In den Geräten WhatsOnMyNet als Ziel eintragen - Trap-Empfänger bzw. Syslog-Server.

![Meldungen der Geräte](img/events-de.png)

**Ports:** WhatsOnMyNet läuft ohne Root-Rechte und horcht deshalb auf **UDP 1162** (Traps) und **UDP 1514** (Syslog), nicht auf 162/514. Entweder in den Geräten diese Ports eintragen, oder auf dem Docker-Host einmal umleiten:

```
iptables -t nat -A PREROUTING -p udp --dport 162 -j REDIRECT --to-ports 1162
iptables -t nat -A PREROUTING -p udp --dport 514 -j REDIRECT --to-ports 1514
iptables -t nat -A PREROUTING -p tcp --dport 514 -j REDIRECT --to-ports 1514
```

Andere Ports: `WOMN_TRAP_PORT`, `WOMN_SYSLOG_PORT` (UDP), `WOMN_SYSLOG_TCP_PORT` und `WOMN_SYSLOG_TLS_PORT` in der `.env`.

**Syslog über TCP und TLS:** Über UDP können Meldungen verloren gehen oder gefälscht werden. Wer es zuverlässiger will, schaltet zusätzlich **TCP** (Port 1514, RFC 6587 - beide Arten der Trennung: Länge vorweg oder Zeile für Zeile) und/oder **TLS** (Port 6514, RFC 5425) ein. TLS nutzt das Zertifikat dieses Servers; es steht unter *Einstellungen → Prometheus & Grafana* zum Herunterladen, damit der Absender es prüfen kann (z. B. rsyslog: `StreamDriverAuthMode="x509/name"`). Je Absender höchstens 10 Verbindungen, insgesamt 200; eine Stunde ohne Meldung beendet die Verbindung; eine einzelne zu lange Meldung (über 8 KB) wird übersprungen, unsinnige Längenangaben beenden die Verbindung.

### Rechner läuft, meldet aber nichts mehr

Stürzt auf einem Rechner der Dienst ab, der die Meldungen schickt (NXLog, rsyslog), oder schaltet jemand die Protokollierung aus, bleibt der Ping grün - und du siehst dort nichts mehr. WhatsOnMyNet warnt deshalb, wenn ein Absender **verstummt, obwohl er läuft**, und sagt Bescheid, sobald er wieder meldet.

- **Beachtet werden nur Absender mit festem Rhythmus** in der Woche davor (es braucht mindestens drei Tage Meldungen): Wer fast jede Stunde meldet, gilt nach 3 Stunden Stille als verstummt - oder nach dem Doppelten seiner längsten Pause. Windows-Rechner, die an den meisten Tagen melden, nach 24 Stunden Laufzeit ohne Meldung. Ein Switch, der nur ab und zu etwas schickt, löst nichts aus.
- **Der Rechner muss nachweislich laufen:** Er steht mit seiner IP-Adresse im Inventar, und ein Monitor (Ping, Weboberfläche, Port) ist in Ordnung oder das Rechnerskript meldet. Ist er aus, gestört oder in Wartung, kommt hier nichts.
- Meldungen, die ein Filter verwirft, zählen als Lebenszeichen. Nach einem Neustart von WhatsOnMyNet zählt die Stille von vorn.
- Mehrere Rechner kommen in **einer** Nachricht. Ist es mindestens die Hälfte aller Absender, liegt es eher am Empfang (Firewall, Adresse, Zertifikat).

Ein- und ausschalten und Kanäle wählen: *Meldungen → Empfang einstellen*. Für einen einzelnen Absender: *Meldungen → Nach Absender → Filter*.

### Ereignis-Konsole: Zählen, reguläre Ausdrücke, offene Ereignisse

Ereignisregeln können mehr als „bei jedem Treffer eine Mail“:

- **Zählen:** *Erst ab so vielen Treffern innerhalb von … Minuten*, auf Wunsch **je Absender** - z. B. 5 fehlgeschlagene SSH-Anmeldungen in 10 Minuten am selben Rechner. Dann geht **eine** Nachricht mit allen Treffern hinaus; weniger im Zeitfenster gehen still verloren. Danach wird neu gezählt. Beim Versand *gesammelt* wartet sie bis zum Ende der Sammelzeit.
- **Regulärer Ausdruck** auf den Text (Groß-/Kleinschreibung egal), z. B. `Failed password|Invalid user` oder `Port (\d+) link down`. Beim Zählen *je Schlüssel* ist eine Klammer mit dem Namen `page`, also `(?<page>…)`, ein zweiter Schlüssel: Gezählt wird dann nur, was in beiden gleich ist. Vor dem Speichern wird er geprüft: Formen, die sich endlos verrennen können (eine wiederholte Gruppe, die sich selbst wiederholt oder Alternativen hat, Rückverweise), werden abgelehnt, und er wird in einem eigenen Prozess mit Zeitlimit an feindseligen Texten und echten Meldungen ausprobiert. Im Betrieb läuft er in einem eigenen Thread mit festem Zeitlimit (0,2 s): Was sich trotzdem verrennt, wird abgebrochen – der Server hängt nie. Braucht er für eine Meldung länger als 20 ms oder wird abgebrochen, wird die Regel ausgeschaltet und zeigt den Grund.
- **Offene Ereignisse** (*Als offenes Ereignis führen*): Der erste Treffer öffnet ein Ereignis und benachrichtigt; weitere zählen nur hoch, statt erneut zu melden. Jedes Ereignis gehört zu einem Absender und einem **Schlüssel** - der ersten Klammer des Ausdrucks, z. B. der Portnummer. Geschlossen wird es durch die **Gegenmeldung** (Wörter, Ereignisnummern oder Ausdruck - mit Klammer nur das Ereignis mit demselben Schlüssel, also „Port 7 link up“ schließt nur Port 7), von Hand, oder nach einer einstellbaren Zeit ohne neue Meldung. Auf Wunsch kommt bei der Gegenmeldung eine Entwarnung. Unter *Meldungen → Offen* stehen alle offenen Ereignisse; **Quittieren** heißt „gesehen, wird erledigt“.
- Fertige Regeln dafür: SSH (5 in 10 Min. je Rechner), Windows-Anmeldefehler 4625 (10 in 10 Min. je Rechner), Switch-Port down (offen bis „up“), USV auf Batterie (offen bis Netzbetrieb).
- **Fehlgeschlagene Anmeldungen (4625)** zählen ab Werk ohne die Dienst-Anmeldungen des Rechners selbst (*Anmeldetyp 5*) und ohne „kein Anmeldeserver erreichbar“ (*0xC000005E* - z. B. ein Laptop beim Hochfahren, bevor das VPN steht): beides ist kein Angriff. Übrig bleiben falsche Kennwörter und unbekannte Benutzer über das Netz, am Gerät oder per Remotedesktop. Eine so angelegte Regel aus einer älteren Version bekommt die Ausnahmen beim Update; eine von Hand geänderte bleibt, wie sie ist.
- **Kurzfassung bei Anmeldeereignissen:** Bei 4625, 4740, 4771 und 4776 steht in der Benachrichtigung und in der Meldungsliste statt des Textanfangs, worum es geht - z. B. „Konto FIRMA\\m.muster · Netzwerk (3) · falsches Kennwort (0xC000006A) · von 10.0.10.23“. Meldungstexte werden bis 4000 Zeichen gespeichert; lange Texte zeigt die Liste gekürzt, *ganzer Text* klappt den Rest auf.

### Windows-Ereignisse (NXLog, Fluent Bit)

Windows-Server und -Clients schicken ihre Ereignisanzeige mit einem kleinen, kostenlosen Agenten per Syslog an WhatsOnMyNet. WhatsOnMyNet erkennt darin **Ereignisnummer**, **Protokoll**, **Quelle** und **Konto** und zeigt sie unter dem Meldungstext - so wie in der Ereignisanzeige. Das Konto kommt bei der Konfiguration unten (lesbare Form) und bei Fluent Bit aus dem Text: bei Anmeldefehlern und Änderungen an Konten (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) das betroffene Konto, nicht das, das die Änderung gemacht hat. Unter *Meldungen → Empfang einstellen* **Syslog über TCP** einschalten (Port 1514); bei den Agenten muss nur die Adresse von WhatsOnMyNet eingetragen werden (hier `womn.firma.local`).

**NXLog** (NXLog Community Edition, https://nxlog.co, kostenlos, läuft als Dienst). Eine vollständige `C:\Program Files\nxlog\conf\nxlog.conf`, die so im Betrieb läuft:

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

Danach den Dienst neu starten (`Restart-Service nxlog`). Unter *Meldungen* steht bei jeder neuen Meldung z. B. „Ereignis 101 · Microsoft-Windows-Kernel-Cache/Operational · Microsoft-Windows-Kernel-Cache“. Fehlen die drei `Exec`-Zeilen ab `$Channel`, schickt NXLog nur Zeit, Rechner, Stufe, Nummer und Text: Regeln erkennen die Ereignisse dann nur an der Nummer, und ein Ausschluss für eine Quelle (`1@Ntfs`) greift nicht. Auch `Exec $Message = to_json(); to_syslog_ietf();` (alle Felder als JSON) wird verstanden, die Meldungen werden damit aber deutlich länger. Mit dem NXLog Agent 6 (früher Enterprise Edition) gilt dieselbe Konfiguration; ohne die `Exec`-Zeilen schickt er die Felder dort als Schlüssel-Wert-Paare, aus denen WhatsOnMyNet keine Ereignisnummer liest.

**Nachgeschickte Ereignisse:** NXLog CE merkt sich, bis wohin es das Ereignisprotokoll gelesen hat, nur beim sauberen Beenden seines Dienstes (Datei `configcache.dat`). Stürzt der Dienst ab oder wird der Rechner einfach ausgeschaltet – typisch für Rechner in Seminar- und Schulungsräumen –, schickt NXLog beim nächsten Start noch einmal, was es seit dem letzten sauberen Beenden schon geschickt hatte. WhatsOnMyNet erkennt das an der Zeit des Ereignisses, die NXLog mitschickt: Ist ein Ereignis älter als Ereignisse, die derselbe Rechner schon geschickt hat, steht es unter *Meldungen* mit dem Hinweis **nachgeschickt** und seiner eigenen Zeit („Ereignis vom 10.12.2026 10:30:12“). Es bleibt gespeichert und durchsuchbar, löst aber **keine Regel und keine Überwachung** aus – sonst sähen alte Fehlanmeldungen wie neue aus, und eine Regel „10 in 10 Minuten“ schlüge an. Die Grenze: 15 Minuten älter, ohne Zeitzone in der Zeit (wie bei `to_syslog_bsd()` oben) 90 Minuten, weil die Uhr im Herbst eine Stunde zurückgeht; vom ersten Ereignis eines Rechners nach dem Start von WhatsOnMyNet an mehr als 15 Stunden. Das gilt nur für Windows-Ereignisse – ein Switch, dessen Uhr nach einem Stromausfall wieder bei 1970 steht, behält seine Alarme. Das Diagnosepaket zählt sie (`meldungen.json` → `sent_again`). Fluent Bit speichert seine Position laufend (`DB` unten) und schickt nach einem Absturz nichts doppelt.

**Fluent Bit** (https://fluentbit.io, kostenlos, Apache-Lizenz, läuft als Dienst) geht genauso. `fluent-bit.conf`:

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

Fluent Bit schickt jedes Ereignis als JSON-Zeile; WhatsOnMyNet liest daraus Nummer, Quelle, Protokoll, Rechner und Schwere (auch „Überwachung fehlgeschlagen“ als Warnung) und bei Anmeldefehlern und Änderungen an Konten (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) das betroffene Konto aus dem Text – Fluent Bit selbst schickt nur die SID. Den Ordner `C:\ProgramData\fluent-bit` vorher anlegen. Diese Konfiguration wird bei jeder Änderung an WhatsOnMyNet auf einem echten Windows Server mit Fluent Bit geprüft.

**Andere Agenten:** Winlogbeat (Elastic) kann nicht direkt per Syslog senden, nur über einen weiteren Dienst (Logstash) - für WhatsOnMyNet also nicht geeignet. Wer NXLog oder Fluent Bit nicht auf jedem Rechner verteilen will, kann die in Windows eingebaute **Ereignisweiterleitung** (Windows Event Forwarding, per Gruppenrichtlinie) nutzen: Die Rechner schicken ihre Ereignisse an einen Sammelserver, und nur dort läuft der Agent. Als Absender erscheint dann der Sammelserver; der echte Rechner steht in jeder Meldung als Rechnername.

Die Suche findet eine Ereignisnummer, wenn man nur die Zahl eingibt. Umlaute in der Codepage von Windows (z. B. „NT-AUTORITÄT“) werden richtig gelesen, auch gemischt mit UTF-8 in derselben Zeile.

**Was gespeichert wird:** Unter *Empfang einstellen* gilt für alle Absender z. B. „ab Warnung“; in der Ansicht *Nach Absender* bekommt jeder Absender über **Filter** seine eigene Grenze - alles (ein wichtiger Server), ab Fehler (ein gesprächiger Switch) oder gar nichts (stumm). Ein stummer Absender bleibt in der Liste, mit der Zahl der verworfenen Meldungen, damit man ihn wiederfindet. Was nicht gespeichert wird, löst auch keine Regel und keinen Monitor aus.

**Nur bestimmte Ereignisnummern:** Unter *Empfang einstellen* legst du fest, welche Windows-Ereignisse überhaupt gespeichert werden - *nur diese Nummern annehmen* (z. B. `1116, 1117, 4740, 865-868`; leer = alle) und *diese Nummern nie annehmen*. Eine neue Installation beginnt dort mit dem üblichen Rauschen: An-/Abmeldungen und Sonderrechte (4624, 4634, 4647, 4672), Prozessstart und -ende (4688, 4689), Objektzugriffe (4656, 4658, 4663, 4690), Token und Gruppenabfragen (4703, 4798, 4799), Firewall-Verbindungen (5156, 5158), Anmeldeinformationen gelesen (5379), WMI (5858), Uptime (6013), Dienststatus (7036), DCOM (10016), Softwareschutz (16384, 16394), Benutzerprofildienst (1531, 1532). Eine bestehende Installation behält ihre Liste; der Knopf *Übliches Rauschen einsetzen* ergänzt sie, ohne etwas zu entfernen. Fehlanmeldungen (4625), Kontosperren (4740) und die Nummern der fertigen Regeln sind nicht dabei, 8004 auch nicht (siehe unten). Das hält die Liste und den Platz klein; Meldungen von Switches, NAS und Co. betrifft es nicht. Eine Ereignisregel für eine Nummer, die der Empfang nicht annimmt, lässt sich nicht speichern, und die Regelliste warnt, wenn eine Regel deshalb nie mehr greifen kann.

**Gut zu wissen:** Dieselbe Nummer gibt es bei verschiedenen Quellen - 8004 ist bei AppLocker „Programm blockiert“, bei der Gruppenrichtlinie „Verarbeitung abgeschlossen“. Schickt NXLog ohne `Exec` (nur Nummer, keine Quelle), kann eine Regel beides nicht unterscheiden. Mit den `Exec`-Zeilen oben kommt die Quelle mit, und die Regel trifft genau.

**Nach Absender:** Die Seite zeigt zuerst je Rechner oder Gerät eine Zeile - mit der letzten Meldung und den Meldungen, Warnungen und Fehlern der letzten 24 Stunden - statt alle Meldungen untereinander. Ein Klick auf den Absender zeigt nur seine Meldungen; *Alle Meldungen* zeigt wie bisher alles. Auf der Seite eines Geräts führt *Mehr → Meldungen des Geräts* direkt dorthin. Die Liste kommt seitenweise (100 Absender, darunter *Weitere 100 anzeigen*), damit sie auch mit Tausenden Rechnern schnell bleibt. Darüber filtern Schnellfilter mit ihrer Anzahl: *Fehler* und *Warnungen* der letzten 24 Stunden, *Still seit 24 Std.* (ein Rechner, der plötzlich nichts mehr schickt - Agent beendet, Ziel geändert, Rechner aus) und *Mit eigenem Filter*. Daneben lassen sich die Absender nach Gerätetyp aus dem Inventar eingrenzen (*Server*, *Computer*, *NAS* …, *Nicht im Inventar*) und ordnen: neueste Meldung zuerst, meiste Meldungen oder nach Name. Die Reihenfolge merkt sich der Browser. Unter jedem Absender steht, **wie er schickt**: *UDP*, *TCP*, *TLS* oder *Trap* (der Weg der neuesten Meldung), dazu *auch UDP*, wenn in den letzten 24 Stunden noch etwas über UDP kam. Der Schnellfilter *Noch per UDP* zeigt die Geräte, die man umstellen kann: Über TCP geht bei einer Flut nichts verloren, und das Gerät merkt, wenn WhatsOnMyNet nicht erreichbar ist. Synology (*Protokoll-Center → Protokoll senden*), NXLog und Fluent Bit können TCP - derselbe Port wie UDP. Viele Switches, Drucker und USVs können nur UDP; die schicken meist wenig und bleiben so. SNMP-Traps kommen immer über UDP.

**Suchen:** Die Suche findet **ganze Wörter und Wortanfänge** in Text, Quelle, Absender, Protokoll und Konto - Groß- und Kleinschreibung und Umlaute egal (`Lufter` findet *Lüfter*). `m.muster` findet das Konto *FIRMA\m.muster*, `Druck` die *Druckwarteschlange*. **Mehrere Begriffe** mit Leerzeichen müssen alle vorkommen, egal in welcher Reihenfolge und in welchem Feld: `PC-0001 4104 svc-pocketknife` findet die Ereignisse 4104 von PC-0001, in denen *svc-pocketknife* steht. In **Anführungszeichen** steht eine feste Wortfolge (`"link down"`), ein **Minus** schließt aus (`4625 -svc-backup`: alle 4625 außer denen des Dienstkontos). Eine Zahl wie `4625` findet zusätzlich die Windows-Ereignis-ID, ein Name auch das Gerät aus dem Inventar. **Nur die Ereignis-ID** (nicht die Zahl irgendwo im Text): `Ereignis 1002`, `Event 1002`, `ID 1002` oder `id:1002`. Unter dem Suchfeld stehen Beispiele zum Anklicken. Findet eine Suche nach einer Ereignis-ID nichts, sagt die Seite warum: wird nicht gespeichert (Einstellungen), kam zuletzt am … (außerhalb des Zeitraums – mit Knopf *Ganzen Zeitraum zeigen*) oder ist gar nicht angekommen – dann sendet der Rechner es vermutlich nicht (Weiterleitungen wie NXLog oder Fluent Bit schicken oft nur System und Sicherheit, nicht Anwendung). Dafür führt WhatsOnMyNet einen **Suchindex** - so bleibt die Suche auch bei vielen Gigabyte und 30 oder 90 Tagen schnell. Teile mitten im Wort (z. B. `006A` aus *0xC000006A*) findet die normale Suche nicht; findet sie nichts, bietet die Seite **Auch in Wortteilen suchen** an - dann wird jede Meldung im gewählten Zeitraum gelesen, mit einem kurzen Zeitraum geht das trotzdem flott.

**Suchen speichern:** Was man öfter braucht, speichert man unter **Gespeichert → Aktuelle Suche speichern …** mit einem Namen - Suchbegriff, Schwere, Art (Traps/Syslog) und Zeitraum (die Vorgaben wie *Letzte 24 Stunden*, kein fester Tag). Ein Klick in der Liste stellt alles wieder ein, auch aus der Übersicht *Nach Absender*. Mit *Für alle sichtbar* sehen alle sie, die die Meldungen sehen; löschen kann sie nur, wer sie angelegt hat, oder ein Administrator. Derselbe Name noch einmal überschreibt die Suche; höchstens 50 je Benutzer.

Nach dem Update auf 0.39 baut WhatsOnMyNet den Index für die schon gespeicherten Meldungen einmal im Hintergrund auf (etwa eine halbe Minute je Million Meldungen); die Seite zeigt *Suchindex wird aufgebaut: … %*. Gesucht werden kann die ganze Zeit, bis dahin nur langsamer. Neue Meldungen kommen alle paar Sekunden in den Index und werden bis dahin trotzdem gefunden.

**Zeitraum und Zeitleiste:** In *Alle Meldungen* und bei einem einzelnen Absender legst du neben der Schwere den **Zeitraum** fest - letzte 15 Minuten, Stunde, 24 Stunden, 7 oder 30 Tage oder einen *eigenen Zeitraum* mit Von und Bis. Über der Liste zeigt eine Zeitleiste, wie viele Meldungen mit denselben Filtern je Zeitabschnitt kamen - unten rot die Fehler, darüber gelb die Warnungen, grau der Rest. Bei einem häufigen Wort (z. B. `netlogon` über 30 Tage) zählt die Zeitleiste Hunderttausende Meldungen - das läuft im Hintergrund: Die Liste erscheint sofort, die Zeitleiste zeigt „wird gezählt …“ und folgt; der Server bleibt dabei ansprechbar. Dauert das Zählen länger als zwei Minuten, wird es abgebrochen - dann einen kürzeren Zeitraum oder ein genaueres Suchwort wählen. So geht die Suche wie in Splunk oder Wazuh:

1. Nach dem Ereignis suchen, z. B. `4625` oder einem Kontonamen - die Zeitleiste zeigt, wann es gehäuft kam.
2. Einen Balken anklicken oder mit der Maus über mehrere ziehen: Liste und Zeitleiste zeigen nur noch diese Zeit, mit feineren Balken (bis hinunter zu einer Minute). Mit der Tastatur: Zeitleiste anwählen, Pfeiltasten, Eingabe.
3. Ein Klick auf die **Uhrzeit** einer Meldung zeigt, was sonst in den 5 Minuten davor und danach kam - ohne Suchbegriff, also auch die Meldungen drumherum.
4. *Zurück* geht einen Schritt zurück (mit dem Suchbegriff von vorher), *Ganzer Zeitraum* hebt die Eingrenzung auf.

Die gewählte Vorgabe (z. B. *Letzte 24 Stunden*) merkt sich der Browser; ein eigener Zeitraum gilt nur, solange die Seite offen ist. Die Übersicht *Nach Absender* zählt weiter die letzten 24 Stunden.

**Was belegt den Platz?** Der Knopf oben auf der Seite zeigt für die letzten 24 Stunden, 7 oder 30 Tage, welche **Windows-Ereignisse** und **Absender** die meisten Meldungen schicken: Menge pro Tag, Anteil, geschätzter Platz über die eingestellten Tage, von welchen Rechnern, ein Beispiel und ob nur Info oder auch Warnungen und Fehler dabei sind. Hinweise helfen beim Entscheiden: *Regel braucht es* (eine Benachrichtigungsregel wartet auf diese Nummer - ausschließen geht dann nicht), *meist wichtig* (Sicherheit, Abstürze, Neustarts wie 4625, 4740, 1102, 7045 - nur mit gutem Grund weglassen) und *übliches Rauschen*. Administratoren schließen ein Ereignis mit **Nicht speichern** aus; es kommt in die Liste *Windows-Ereignisse: diese Nummern nie annehmen* und lässt sich dort wieder herausnehmen. Schon gespeicherte bleiben bis zum Aufräumen. Für Geräte ohne Ereignis-ID (Switches, NAS) zeigt die Tabelle *Absender*, wie viel davon nur Info ist - oft reicht dort der Filter „ab Warnung“. „von 1.204 Rechnern“ ist genau gezählt, auch bei Tausenden (ganze Tage: im Zeitraum *Letzte 24 Stunden* zählt der erste Tag ganz). Unter den 15 größten Absendern steht, was **alle übrigen zusammen** schicken - in großen Netzen liegt dort oft der meiste Platz: viele Clients mit wenig statt eines Servers mit viel. Sind die Absender im Inventar, zeigt *Nach Gerätetyp*, wie sich die Meldungen auf Clients, Server, NAS usw. verteilen. Schon ausgeschlossene Ereignisse stehen zugeklappt am Ende unter *Schon ausgeschlossen*: Ihre älteren Meldungen sind noch gespeichert und verschwinden von selbst - „weg bis“ nennt den Tag. Oben steht, wie viel der Meldungen pro Tag nur noch solche Altlast ist.

**Dieselbe Nummer, verschiedene Quellen:** Die 1 von NTFS ist Rauschen, die 1 von Sysmon ein Prozessstart. Kommt eine Nummer von mehreren Quellen, zeigt die Übersicht je Quelle eine eigene Zeile, und **Nicht speichern** schließt dann nur diese Quelle aus. In der Liste *Windows-Ereignisse: diese Nummern nie annehmen* steht das als `1@Microsoft-Windows-Ntfs`; von Hand genügt ein Teil des Namens (`1@Ntfs`), Groß- und Kleinschreibung egal. Unter dem Feld steht lesbar, welche Einträge nur für eine Quelle gelten. Das wirkt nur, wenn die Meldung ihre Quelle mitbringt - bei NXLog mit der Konfiguration aus diesem Handbuch (JSON oder die lesbare Form); fehlt sie, wird die Meldung behalten. Eine Benachrichtigungsregel für eine andere Quelle verhindert das Ausschließen nicht.

**Für KI kopieren** macht aus der Liste eine fertige Frage an einen KI-Chat (welche Ereignisse sind ohne Wert, welche behalten?). Schon ausgeschlossene Ereignisse fragt sie nicht noch einmal, sie stehen nur in der Liste am Ende; die Quelle steht je Ereignis dabei, und die KI wird gebeten, Nummern mit wichtiger Bedeutung bei anderen Quellen als `ID@Quelle` zu nennen. Rechnernamen, IP-Adressen, Konten, SIDs, E-Mail-Adressen und Domänen sind darin durch Platzhalter wie *<Rechner 1>* oder *<Konto 2>* ersetzt; der Text wird vor dem Kopieren angezeigt, damit man sieht, was hinausgeht. Die Antwort ist ein Vorschlag - die Hinweise oben und die eigenen Regeln gehen vor.

**Auch bei Millionen Meldungen schnell:** Für die Zeitleiste ohne Suchbegriff, die Zahlen in *Nach Absender* und die Angaben zum Platz führt WhatsOnMyNet eine Zählung je Minute und Stunde (Absender, Art, Schwere, Windows-Ereignis-ID) - sie liest also nicht jedes Mal alle Meldungen. Neue Meldungen kommen alle paar Sekunden in die Zählung und werden bis dahin direkt mitgezählt; die Zahlen sind immer genau. Die Zählung braucht nur wenige Prozent der Meldungsdatei. Nach dem Update auf 0.41 wird eine bestehende Datei einmal im Hintergrund nachgezählt (einige Sekunden je Million Meldungen). Alte Meldungen werden in kleinen Stücken gelöscht (je Runde etwa eine Zehntelsekunde), damit ein großer Tag den Empfang nicht aufhält.

### Ereignisregeln: ausgewählte Meldungen per Mail oder ans Ticketsystem

Unter *Meldungen → Ereignisregeln* legst du fest, welche Meldungen wohin gehen - **getrennt von den Monitoren**: Eine Regel schickt nur an die Empfänger, die bei ihr angehakt sind, nie an die Standard-Empfänger. So landet „Virus gefunden“ im Postfach des Ticketsystems und nicht auf dem Handy.

![Ereignisregeln](img/eventrules-de.png)

- **Ein und aus:** Der Schalter in der Spalte *Aktiv* der Regelliste schaltet eine Regel direkt ein oder aus. Ausgeschaltet verfallen noch nicht verschickte Treffer, offene Ereignisse der Regel werden geschlossen.
- **Vor Versehen geschützt:** Fertige Regeln haben in der Liste keinen Löschknopf, dort lassen sie sich nur ausschalten. Löschen geht über *Bearbeiten*, mit Rückfrage. Hast du eine verstellt, setzt *Ursprüngliche Bedingungen wieder einsetzen* sie zurück; die Empfänger bleiben.
- **Nach System geordnet:** Die Auswahl *Fertige Regel* und die Liste sind gegliedert in Windows, Linux und NAS, Webseiten und Reverse Proxy, FRITZ!Box, Switches und USV, Alle Systeme und eigene Regeln. Unter dem Namen steht, **ab wann die Regel meldet** (z. B. *ab 3 Treffern in 10 Min. von einer Adresse*), so wie es gerade eingestellt ist.
- **Fertige Regeln:** Virenfund (Defender 1116/1117), Software-Einschränkung (865-868), AppLocker (8004/8007), App Control for Business (3077, Nachfolger von AppLocker), Benutzerkonto gesperrt (4740), Mitglied zu einer Sicherheitsgruppe hinzugefügt (4728/4732/4756), Ereignisprotokoll gelöscht (1102 Sicherheit, 104 System), neuer Dienst (7045), neue geplante Aufgabe (4698), Benutzerkonto angelegt (4720), Echtzeitschutz von Defender ausgeschaltet (5001), PowerShell: verdächtiges Skript (4104, nur Warnungen) und Fehler eines Befehls (4100), Fehler eines Geräts oder Rechners (Syslog ab Schwere *Fehler*, darunter fallen auch Windows-Ereignisse), dazu gezählt: fehlgeschlagene Anmeldungen (4625) und SSH-Fehlversuche. Danach lässt sich alles ändern.
  - 4698 und 4720 schreibt Windows nur mit erweiterter Überwachung (Gruppenrichtlinie *Erweiterte Überwachungsrichtlinienkonfiguration*: *Objektzugriff → Andere Objektzugriffsereignisse* bzw. *Kontoverwaltung → Benutzerkontenverwaltung*, jeweils *Erfolg*). Die PowerShell-Regeln brauchen die Skriptblockprotokollierung (*Administrative Vorlagen → Windows-Komponenten → Windows PowerShell*).
  - Die PowerShell-Regeln sind am aussagekräftigsten, wenn die eigenen Werkzeuge still sind: Das Windows-Skript von WhatsOnMyNet erzeugt keine Warnungen 4104 und keine 4100.
- **Bedingungen:** Ereignisnummern (auch Bereiche), Quelle, Protokoll, Absender (Teil des Rechnernamens oder des Geräts aus dem Inventar, Groß-/Kleinschreibung egal - `switch` passt zu *core-switch-01*, `*` steht für beliebige Zeichen: `core-*-01`; eine IP-Adresse genau - `10.0.10.1` nicht für 10.0.10.15; ein Netz wie `10.0.10.0/24` oder der Anfang einer Adresse wie `10.0.10.` bzw. `10.0.10`. Adressen gelten für den sendenden Rechner und für die Adresse, die eine Meldung als Rechnername mitbringt - z. B. hinter einem rsyslog-Relay), Wörter im Text, Wörter, die nicht vorkommen dürfen, Art und Schwere. Alle angegebenen Bedingungen müssen passen. Fehlen Quelle und Protokoll in der Meldung (NXLog ohne `Exec`), entscheidet die Nummer; eine Regel ohne Nummer trifft solche Meldungen nicht.
- **Testen** zeigt, welche der Meldungen der letzten 7 Tage die Regel getroffen hätte - bevor sie gespeichert ist. Bei jeder Meldung macht **Regel** daraus eine neue Regel.
- **Versand:** *einzeln* - jede Meldung eine Nachricht (beim Ticketsystem: ein Ticket je Ereignis), höchstens so viele je Stunde wie eingestellt (Standard 20); was darüber hinaus kommt, geht nach der Sammelzeit gesammelt hinterher. *Gesammelt* - eine Nachricht mit allen Meldungen, sobald die älteste so alt ist wie die Sammelzeit (Standard 15 Minuten).
- **Nichts geht verloren:** Jeder Treffer wird zuerst gespeichert und erst nach dem Versand als erledigt markiert. Ist ein Empfänger nicht erreichbar, wird es alle 5 Minuten wieder versucht - eine Stunde lang; die Liste zeigt wartende und nicht zugestellte Meldungen.
- Die Mail nennt im Betreff Regel, Rechner, Ereignisnummer und Quelle, im Text Absender, Zeit, Schwere, Protokoll, Konto und die ganze Meldung. Ein Webhook bekommt dieselben Angaben als JSON (`rule`, `count`, `events`).
- Bei der Ausfallsicherung schickt nur die aktive Installation; die Regeln selbst gehen mit auf den Standby.

**Überwachen:** Bei jeder Meldung macht **Überwachen** daraus einen Monitor der Art *Meldung (Trap/Syslog)*: vom selben Gerät (oder jedem Absender), Trap oder Syslog, ab welcher Schwere, optional mit einem Text, den die Meldung enthalten muss. Kommt eine passende Meldung, alarmiert der Monitor **sofort** und bleibt so lange gestört, wie eingestellt (Standard 15 Minuten); kommt sie wieder, beginnt die Zeit neu.

**Gut zu wissen:**
- Die Meldungen liegen in einer **eigenen Datei** (`data/events.sqlite`) - nicht in der Datenbank und nicht in den täglichen Sicherungen. Aufbewahrt werden sie 30 Tage in höchstens 2 GB (beides unter *Empfang einstellen*); was zuerst erreicht ist, zählt, die ältesten gehen zuerst. Wird der Datenträger knapp, bleiben mindestens 10 % (und 1 GB) frei - dann wird früher aufgeräumt. Die Seite zeigt den belegten Platz, die Meldungen pro Tag und wie viele Tage der Platz reicht; reicht er nicht für die eingestellten Tage, steht dort, von wem die meisten Meldungen kommen.
- **Schutz vor Flut:** Über UDP (und bei Traps) höchstens 100 Meldungen pro Sekunde je Absender und 3.000 insgesamt - was darüber kommt, wird verworfen und oben auf der Seite gezählt („… wegen Überflutung verworfen“). Über **TCP und TLS geht nichts verloren:** Je Absender werden bis 500 pro Sekunde angenommen, der Rest wartet - die Verbindung pausiert bis zur nächsten Sekunde, NXLog bzw. Fluent Bit halten die Meldungen so lange fest. Für Windows-Rechner und Domänencontroller deshalb TCP nehmen. Die Grenze insgesamt lässt sich mit `WOMN_MESSAGES_PER_SECOND` in der `.env` ändern (100 bis 100.000).
- *Nur von Geräten im Inventar* verwirft Meldungen fremder Absender. Syslog über UDP lässt sich fälschen - für Alarme lieber Traps mit eigener Community nutzen.
- Bei der Ausfallsicherung empfängt jede Installation für sich: In den Geräten Master **und** Standby als Ziel eintragen.
- SNMPv3-Traps werden (noch) nicht angenommen.

### Webseiten und Reverse Proxy: Angriffsversuche erkennen

Ein Reverse Proxy (Nginx Proxy Manager, nginx, Traefik, Caddy, Apache, HAProxy) sieht jeden Zugriff auf deine Webseiten. Schickt er sein Zugriffsprotokoll per Syslog, meldet WhatsOnMyNet Auffälligkeiten. **Blockiert wird dadurch nichts** - dafür sind Werkzeuge wie CrowdSec oder fail2ban am Proxy da.

**Nginx Proxy Manager:** zwei Dateien im Datenordner anlegen, unter `data/nginx/custom/`. In der Weboberfläche geht das nicht.

1. `http_top.conf` - legt fest, was geschickt wird: nur Fehler (Status 4xx und 5xx), Anmeldeversuche und Aufrufe bekannter Angriffspfade. Normale Zugriffe bleiben beim Proxy, das spart Platz und Besucherdaten.

```
map "$status $request_method $request_uri" $womn {
    default 0;
    "~^[45]" 1;
    "~*(/\.env|/\.git/|/\.aws/|wp-login\.php|xmlrpc\.php|phpmyadmin|/cgi-bin/|/etc/passwd)" 1;
    "~* POST [^ ]*(log_?in|logon|sign_?in|auth|/ticket|/token|xmlrpc|firstfactor)" 1;
}
```

2. `server_proxy.conf` - gilt für alle Proxy-Hosts. Die Adresse ist die des WhatsOnMyNet-Servers, `1514` der UDP-Port aus *Meldungen → Empfang einstellen*. Mit einem Standby die Zeile ein zweites Mal mit dessen Adresse eintragen.

```
access_log syslog:server=10.0.10.20:1514,tag=npm proxy if=$womn;
```

3. Prüfen und neu laden: `docker exec <Container> nginx -t`, danach `docker exec <Container> nginx -s reload`. Das eigene Protokoll des Proxy Managers läuft unverändert weiter.
4. In WhatsOnMyNet unter *Meldungen → Empfang einstellen* Syslog (UDP) einschalten.

5. Als Absender steht sonst die Kennung des Containers da (z. B. `e9662a841870`), und sie ändert sich bei jedem Neuaufbau. Für einen lesbaren Namen in der `docker-compose.yml` beim Proxy Manager, gleich eingerückt wie `image:`, die Zeile `hostname: npm` ergänzen und `docker compose up -d` ausführen.

**So prüfst du es, bei jedem System:** Syslog (UDP) unter *Meldungen → Empfang einstellen* einschalten, dann eine deiner Webseiten mit `/.env` am Ende aufrufen. Der Aufruf erscheint kurz darauf unter *Meldungen* (bei Traefik nur, wenn die Seite dabei mit einem Fehler wie 404 antwortet). In allen Beispielen steht `10.0.10.20` für den WhatsOnMyNet-Server.

**nginx ohne Proxy Manager** (auch SWAG und andere auf nginx-Basis): dieselbe `map` wie oben in den `http`-Block, in den `server`-Block diese Zeile:

```
access_log syslog:server=10.0.10.20:1514,tag=nginx combined if=$womn;
```

Steht im `server`-Block schon ein `access_log`, bleibt es daneben stehen. Kam es bisher aus dem `http`-Block, muss es im `server`-Block noch einmal genannt werden, sonst schreibt nginx dort kein eigenes Protokoll mehr. Danach `nginx -t` und neu laden.

**Traefik** (in Docker): In der `docker-compose.yml` das Zugriffsprotokoll einschalten, nur Fehler, und Docker schickt es weiter. Diese Zeilen beim Dienst `traefik` ergänzen, danach `docker compose up -d`:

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

Wer Traefik über eine `traefik.yml` einstellt, trägt die beiden `accesslog`-Zeilen dort ein (`accessLog:` → `filters:` → `statusCodes: ["400-599"]`); beides mischen geht bei Traefik nicht. Traefik kann nur nach Status filtern: Anmeldeversuche und Angriffspfade, auf die eine Seite ohne Fehler antwortet, fehlen deshalb. Wer sie braucht, lässt die Zeile mit `filters` weg - dann kommt aber jeder Zugriff an. Auch Traefiks eigene Meldungen kommen so in WhatsOnMyNet an.

**Caddy:** Oben ins `Caddyfile`, vor die Seiten:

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

und in jede Seite, die überwacht werden soll, die Zeile `import womn`. Hat die Seite schon ein eigenes `log`, bekommen beide einen Namen (`log womn {` im Beispiel, `log datei {` im eigenen), sonst nimmt Caddy sie nicht an. Danach `caddy reload`. Caddy kann normale Zugriffe nicht weglassen; WhatsOnMyNet speichert von Caddy trotzdem nur Fehler, Anmeldeversuche und Angriffspfade.

**Apache** (Debian, Ubuntu): in den `VirtualHost`, neben das vorhandene `CustomLog`:

```
CustomLog "|/usr/bin/logger -n 10.0.10.20 -P 1514 -d -t apache" combined "expr=%{REQUEST_STATUS} -ge 400 || %{REQUEST_URI} =~ m#/\.env|/\.git/|/\.aws/|wp-login\.php|xmlrpc\.php|phpmyadmin|/cgi-bin/|/etc/passwd#i || (%{REQUEST_METHOD} == 'POST' && %{THE_REQUEST} =~ m#log_?in|logon|sign_?in|auth|/ticket|/token|xmlrpc|firstfactor#i)"
```

Danach `apachectl configtest` und neu laden. Apache startet dafür das Programm `logger` (Paket *bsdutils*, dort immer vorhanden).

**HAProxy:** in den `frontend`-Abschnitt. Ein vorhandenes `option httplog` dort entfernen, es legt sonst ein anderes Format fest. Schreibt HAProxy schon ein eigenes Protokoll, gelten Format und Auswahl auch dafür:

```
log 10.0.10.20:1514 local0
log-format "%ci - - [%trl] %{+Q}r %ST %B \"-\" \"-\""
http-request set-var(txn.womn) bool(true) if { path_sub -i /.env /.git/ /.aws/ wp-login.php xmlrpc.php phpmyadmin /cgi-bin/ /etc/passwd }
http-request set-var(txn.womn) bool(true) if METH_POST { url_sub -i login log_in logon signin sign_in auth /ticket /token xmlrpc firstfactor }
http-response set-log-level silent if { status lt 400 } !{ var(txn.womn) -m bool }
```

Danach `haproxy -c -f /etc/haproxy/haproxy.cfg` und neu laden.

Andere Systeme gehen auch, wenn sie das verbreitete Format *combined* per Syslog schicken. Beim Proxy Manager und bei Caddy nennt die Zeile auch die Webseite, bei den anderen nicht.

**Fertige Regeln** (*Meldungen → Ereignisregeln → Neue Regel*):

- **Abgelehnte Zugriffe:** ab 20-mal 401 oder 403 in 10 Minuten von einer Adresse **auf dieselbe Seite** - jemand probiert Passwörter. Ein Scanner, der viele verschiedene Seiten je einmal abfragt, löst sie nicht aus.
- **Viele Anmeldeversuche:** ab 10 in 10 Minuten von einer Adresse, egal wie die Seite antwortet - viele Programme beantworten ein falsches Passwort nicht mit einem Fehler. Erkannt werden die Anmeldeadressen von Nextcloud, ownCloud, WordPress, Bitwarden/Vaultwarden, Open WebUI, Home Assistant, Jellyfin/Emby, Immich, Paperless, Gitea/Forgejo, GitLab, Grafana, Portainer, Proxmox, Nginx Proxy Manager, UniFi, authentik, Authelia, Keycloak, Roundcube, Exchange (OWA), Synology, QNAP und FRITZ!Box, dazu jede andere, die auf `/login`, `/signin` oder `/logon` endet. Sitzen viele Leute hinter einer Adresse (z. B. ein Büro), die Zahl erhöhen. Manche Seiten schicken auch ohne Passwort an ihre Anmeldeadresse, z. B. zum Verlängern der Sitzung.
- **Geheime Datei ausgeliefert:** Ein Aufruf von `.env`, `.git/` oder `.aws/` wurde mit 200 beantwortet. Das ist dringend: nachsehen, ob die Datei wirklich im Webordner liegt, sie entfernen und alle Passwörter darin ändern. Höchstens eine Nachricht am Tag je Webseite (ohne Namen der Webseite im Protokoll: je Adresse). Traefik meldet das mit der Einstellung oben nicht, dort werden nur Fehler geschickt.
- **Suche nach Lücken:** ab 3 Aufrufen in 10 Minuten von einer Adresse nach Dateien wie `.env`, `wp-login.php` oder `.git`. Das machen Bots bei jeder öffentlichen Seite ständig. Antwortet die Seite mit 404, ist nichts passiert; voreingestellt ist deshalb eine gesammelte Nachricht am Tag, am besten per E-Mail.
- **Serverfehler:** ab 20 Antworten 5xx in 10 Minuten, beim Proxy Manager und bei Caddy je Webseite - die Anwendung dahinter ist gestört.

**Was wohin?** Aufs Handy und ins Ticketsystem gehören *Viele Anmeldeversuche*, *Abgelehnte Zugriffe* und *Geheime Datei ausgeliefert*. *Suche nach Lücken* ist Grundrauschen.

**Empfehlung: solche Aufrufe gleich abweisen.** Manche Programme (z. B. Open WebUI) antworten auf jede Adresse mit ihrer Startseite und 200, auch auf `/.env`. Dann meldet *Geheime Datei ausgeliefert* ohne echten Fund. Diese Zeile im `server`-Block weist die Aufrufe schon am Proxy ab, beim Nginx Proxy Manager in der `server_proxy.conf` für alle Webseiten zugleich:

```
location ~ ^/\.(env|git/|aws/|ssh/|svn/) { return 404; }
```

Sie gilt nur direkt unter der Webadresse, `/.well-known/` (Zertifikate) und eigene Dateien in Nextcloud bleiben erreichbar. Im Protokoll stehen die Aufrufe weiterhin, mit 404.

Jede Adresse wird nur einmal gemeldet, solange sie weitermacht; nach einer Stunde Ruhe schließt sich das Ereignis. Mehr als 20 Meldungen in der Stunde gehen gesammelt hinaus. Manche Programme (z. B. Abgleich-Clients) bekommen beim normalen Arbeiten viele 401: Dann die Zahl erhöhen oder ihre Adresse unter *Text enthält keins davon* eintragen. Steht bei allen Zugriffen dieselbe Adresse wie `172.17.0.1`, sieht der Proxy im Docker-Netz die echten Besucher nicht; dann lässt sich nicht je Besucher zählen. IP-Adressen von Besuchern sind personenbezogene Daten - sie werden nach der eingestellten Aufbewahrungszeit gelöscht.

### Fehlgeschlagene Anmeldungen am NAS

Die fertige Regel *NAS: fehlgeschlagene Anmeldungen* zählt je Adresse, von der es kam, ab 5 in 10 Minuten. Sie liest, was das NAS selbst per Syslog schickt, und bemerkt deshalb auch Versuche über SMB oder aus dem eigenen Netz. Einmal am NAS einschalten, Ziel ist der WhatsOnMyNet-Server, Port 1514, UDP:

- **Synology:** *Protokoll-Center → Protokolle senden*, Format BSD (RFC 3164).
- **QNAP:** *QuLog Center → QuLog-Dienst → Protokollsender → An Syslog-Server senden*, als Protokolltyp auch das **Zugriffsprotokoll**, Format RFC 3164.
- **TrueNAS:** *System → Erweiterte Einstellungen → Syslog*, dort auch die Audit-Protokolle mitschicken, falls angeboten.
- **Unraid:** *Settings → Syslog Server*, entfernter Server. **openmediavault:** *Diagnose → Systemprotokolle → Entfernt*.
- **UGREEN und Asustor:** Dafür ist nicht dokumentiert, dass sie ihre Anmeldungen per Syslog verschicken. Sind sie über einen Reverse Proxy erreichbar, hilft die Regel *Viele Anmeldeversuche*.

Den Wortlaut bestimmt der Hersteller, er kann sich mit Version und Sprache ändern. Deshalb einmal absichtlich falsch anmelden und im Formular der Regel **Mit den Meldungen der letzten 7 Tage testen**.

### Wie viel Platz brauchen die Meldungen?

Eine gespeicherte Meldung braucht in `data/events.sqlite` gemessen rund **0,5 KB** (Zeile eines Switches, NAS oder einer USV) bis **5 KB** (langes Windows-Ereignis wie eine fehlgeschlagene Anmeldung 4625); gemischt kann man mit **2 KB** rechnen. Darin steckt der Suchindex (ab Version 0.39), der etwa ein Viertel davon ausmacht und die Suche auch in vielen GB schnell hält. Daraus:

**Platz ≈ Meldungen pro Tag × Tage × 2 KB**

| Meldungen pro Tag | 30 Tage | 90 Tage |
|---:|---:|---:|
| 1.000 | 60 MB | 180 MB |
| 10.000 | 600 MB | 1,8 GB |
| 50.000 | 3 GB | 9 GB |
| 100.000 | 6 GB | 18 GB |
| 300.000 | 18 GB | 54 GB |

Wie viele Meldungen kommen? Grobe Werte pro Absender und Tag, mit der ab Werk ausgefilterten Rauschliste:

| Absender | Meldungen pro Tag |
|---|---|
| Windows-Client | 100 - 1.000 (meist um 300) |
| Windows-Server (Dateien, Druck, Anwendungen) | 500 - 5.000 |
| Domänencontroller | 10.000 - 100.000 (Kerberos- und NTLM-Anmeldungen 4768, 4769, 4776) |
| Switch, NAS, USV, Drucker | 50 - 500 |
| Firewall oder Router mit Verbindungsprotokoll | 100.000 und mehr - nur Warnungen und Fehler schicken |

Typische Umgebungen:

| Umgebung | Beispiel | Meldungen pro Tag | Platz für 30 Tage | Einstellung |
|---|---|---:|---:|---|
| Klein | 5 - 20 PCs, 1 Server, NAS, Switches | 5.000 - 10.000 | 0,3 - 0,6 GB | Standard: 30 Tage, 2 GB |
| Klein mit Domänencontroller | dazu ein DC | 20.000 - 40.000 | 1,2 - 2,4 GB | 4 GB - oder der DC *ab Warnung* |
| Mittel | 20 - 100 PCs, 3 - 5 Server, 2 DCs | 50.000 - 150.000 | 3 - 9 GB | 10 GB |
| Groß | 100 - 500 PCs, 10 - 20 Server, 2 - 4 DCs | 150.000 - 500.000 | 9 - 30 GB | 40 GB, Rauschen und DCs filtern; ab hier lohnt zusätzlich ein SIEM (z. B. Wazuh) |

Für 90 Tage gilt das Dreifache. Dazu kommt, was WhatsOnMyNet ohnehin frei hält: mindestens 10 % des Datenträgers und 1 GB.

**So gehst du vor:**

1. Mit den Standardwerten anfangen (30 Tage, 2 GB).
2. Nach einer Woche unter *Meldungen* ablesen: „… Meldungen am Tag“ und „reicht für etwa … Tage“.
3. Reicht der Platz nicht: Unter *Nach Absender* steht, wer am meisten schickt. Erst dort ansetzen - gesprächige Absender auf *ab Warnung* (Domänencontroller, Firewalls), das übliche Rauschen unter *Empfang einstellen* ergänzen. Erst dann *Höchstens Platz (GB)* unter *Empfang einstellen* erhöhen.
4. **Tage:** 30 Tage reichen für den Alltag (Was war letzte Woche los?). Wer Vorfälle auch später noch nachvollziehen will - ein Angriff fällt oft erst nach Wochen auf -, nimmt 90 Tage. Die Meldungen enthalten Benutzer- und Rechnernamen: die Dauer mit Datenschutz bzw. Personalrat abstimmen und nicht länger aufbewahren als nötig.
5. Die Meldungsdatei ist nicht in den täglichen Sicherungen - ihre Größe zählt also nur einmal.

### Wie viele Meldungen schafft der Server?

Neue Meldungen werden gesammelt geschrieben: alles, was in einem Augenblick ankommt, in einem Rutsch. Wie viele pro Sekunde ein Server dauerhaft annimmt, hängt vor allem am Datenträger (SSD oder nicht) - der Lasttest misst es auf deiner Hardware, neben dem laufenden Programm:

```sh
docker compose exec whatsonmynet womn-admin loadtest
```

Er legt eine eigene Testdatei neben den Daten an (`data/loadtest-…`, braucht 3 GB frei, wird am Ende gelöscht - deine Meldungen bleiben unberührt), schickt Windows-Ereignisse über TCP wie NXLog, Stufe für Stufe schneller (250, 500, 1.000 … pro Sekunde, je 6 Sekunden), und hört auf, sobald der Server nicht mehr mitkommt: Meldungen bleiben liegen, Suchindex und Zählung fallen zurück oder das Programm muss länger als eine Viertelsekunde auf seine Runde warten. Am Ende steht, was das in Rechnern heißt, und wie viel Platz eine Meldung braucht. Beispiel auf einem kleinen Server mit 2 Kernen und SSD:

```
  asked/s  stored/s  index behind  waits (p99)
    4,000     3,949           380        18 ms
    8,000     7,926         9,326        46 ms
   16,000    15,710        16,041        73 ms
   32,000    31,924        86,745       253 ms   ← no longer keeps up

Kept up with 16,000 messages a second.
For every day count half of it (logon peaks, cleanup, the web pages): 8,000 a second ...
```

Für den Alltag die Hälfte rechnen - morgens melden sich alle gleichzeitig an, und Aufräumen und Weboberfläche brauchen auch ihren Teil. Meist begrenzt ohnehin der **Platz**, nicht die Geschwindigkeit: ein Windows-Rechner, der alles schickt, belegt einige MB am Tag. Bei sehr vielen Rechnern (ab etwa 1.000, die alles schicken) gehören die Ereignisse zusätzlich in eine Log-Plattform wie Graylog, Wazuh oder Elastic; WhatsOnMyNet bekommt dann nur, was wichtig ist (*ab Warnung*, Ereignisregeln).

### Welche Hardware braucht der Server? (Lasttest mit Millionen Meldungen)

Gemessen mit 3,6, 20 und 50 Millionen gespeicherten Meldungen (Windows-Ereignisse über 7 Tage) auf einem kleinen Server: 2 Kerne, 8 GB RAM, SSD, als VM. Gespeichert = Meldungen pro Tag × Tage, z. B. 120.000 am Tag × 30 Tage = 3,6 Millionen. „Server angehalten“ heißt: So lange antwortet keine Seite und keine Meldung wird angenommen.

| Gespeicherte Meldungen | 3,6 Mio. | 20 Mio. | 50 Mio. |
|---|---:|---:|---:|
| Meldungsdatei (Testtexte, rund 0,75 KB je Meldung) | 2,7 GB | 15 GB | 38 GB |
| Arbeitsspeicher des Programms | 220 MB | 300 MB | 420 MB |
| Liste, häufiges Wort (z. B. *netlogon*) | 0,07 s | 0,36 s | 0,9 s |
| Liste, seltenes Wort oder Ereignis-ID | unter 0,01 s | unter 0,01 s | unter 0,03 s |
| Zeitleiste, häufiges Wort, 7 Tage | 1,6 s | 26–35 s | 69–79 s |
| Zeitleiste, häufiges Wort, 24 Stunden | 0,2 s | 1 s | 5–7 s |
| Server angehalten bei Suche und Zeitleiste | unter 0,02 s | unter 0,02 s | unter 0,02 s |
| Server angehalten beim Aufräumen, höchstens | 0,24 s | 0,22 s | 0,48 s |
| Server angehalten im Betrieb danach, höchstens | 0,04 s | 0,15 s | 0,15 s |
| Server angehalten beim Entfernen alter Index-Teile, höchstens | | 0,2 s | |

Liste, Zeitleiste und die Zahlen im Kopf der Seite laufen in eigenen Threads: Auch eine lange Zählung hält den Server nicht an, sie dauert nur. Eine Zeitleiste, die länger als 2 Minuten zählt, bricht ab („dauert zu lange“) – dann den Zeitraum verkürzen oder genauer suchen (zwei Wörter, ein Rechner, eine Ereignis-ID).

**Empfehlung:**

| Gespeicherte Meldungen | Beispiel | Prozessor | RAM (für den Server insgesamt) | Datenträger |
|---|---|---|---|---|
| bis 5 Mio. | 150.000 am Tag × 30 Tage | 2 Kerne | 4 GB | SSD |
| bis 20 Mio. | 650.000 am Tag × 30 Tage oder 220.000 × 90 Tage | 2–4 Kerne | 8 GB | SSD |
| bis 50 Mio. | 1,6 Mio. am Tag × 30 Tage | 4 Kerne | 16 GB | SSD, besser NVMe |
| darüber | | nicht getestet – die Ereignisse gehören dann in eine Log-Plattform (Graylog, Wazuh, Elastic), WhatsOnMyNet bekommt nur das Wichtige | | |

Den Platz rechnest du wie oben (*Wie viel Platz brauchen die Meldungen?*) mit 2 KB je Meldung – echte Windows-Ereignisse sind oft länger als die Testtexte. Der Arbeitsspeicher über das Programm hinaus dient dem Betriebssystem als Zwischenspeicher für die Meldungsdatei: Je mehr davon hineinpasst, desto schneller die Suche. Eine SSD ist Pflicht; auf Festplatten dauert jede Suche ein Vielfaches.

**Der Suchindex in Teilen (ab 0.65):** Der Index ist in Teile geteilt, einen je Tag (höchstens eine Million Meldungen je Teil). Alte Meldungen nehmen ihre Wörter nicht mehr einzeln aus dem Index; ihr Teil verschwindet als Ganzes, sobald keine seiner Meldungen mehr da ist (stückweise, damit auch das den Server nicht anhält). Bis dahin belegt er noch seinen Platz – im Schnitt einen Tag Index mehr als nötig. Der Index von vor dem Update bleibt der erste Teil und verschwindet so, sobald seine Meldungen weg sind.

## Drucker, Switches und NAS

Geräte vom Typ *Drucker*, *Switch* und *NAS* werden per SNMP gefragt (nur lesend). Die Community stellst du unter *Einstellungen → Scan* ein; am Gerät muss SNMP an sein - v1/v2c oder v3.

**SNMPv3 (Authentifizierung und Verschlüsselung):** Spricht ein Gerät kein v1/v2c mehr - oder willst du Anmeldung und Verschlüsselung -, legst du unter *Einstellungen → Scan → SNMPv3-Zugänge* bis zu fünf Benutzer an: Name, Sicherheitsstufe (*authPriv* = Authentifizierung und Verschlüsselung, *authNoPriv* = nur Authentifizierung, *noAuthNoPriv*), Verfahren (SHA-1/224/256/384/512 oder MD5; AES-128, AES-256 oder DES) und die beiden Passwörter (8 bis 128 Zeichen), selten ein Kontext. Am Gerät legst du denselben Benutzer mit *nur Lesen* an.

- WhatsOnMyNet probiert zuerst die Communities, dann die v3-Benutzer, und merkt sich je Gerät, was geantwortet hat - beim nächsten Mal wird gleich damit gefragt. Antwortet ein Gerät auf v3 gar nicht, werden nicht alle Benutzer nacheinander probiert.
- Das gilt überall, wo SNMP gefragt wird: Scan, Drucker, Switches, NAS, USV, ARP-Tabellen der Router und Sensoren vom Typ *SNMP-Wert*. Scan-Agenten bekommen nur, was bei ihnen gewählt ist (siehe *Scan-Agent für Außenstellen*).
- **Zugang testen** fragt ein Gerät mit allen gespeicherten Zugängen und zeigt, welcher antwortet (z. B. „v3 · womn-read · authPriv“) - vorher speichern.
- Die Passwörter werden verschlüsselt gespeichert und nie an den Browser geschickt: Das Feld bleibt leer und behält das gespeicherte Passwort; was du eintippst, ersetzt es. Im Diagnosepaket steht nur „(gesetzt)“.
- Traps werden weiter mit Community angenommen (v1/v2c).

**Eigener Zugang für ein einzelnes Gerät (ab 0.67):** Hat jedes Gerät eigene Zugangsdaten - etwa drei NAS mit demselben Benutzer und drei verschiedenen Passwörtern -, trägst du sie am Gerät ein: Gerät im Inventar öffnen, *Bearbeiten → Zugangsdaten* (nur für Administratoren). Zur Wahl stehen *wie in den Einstellungen* (Voreinstellung), *eigene Community* oder *eigener SNMPv3-Benutzer*. **Testen** fragt das Gerät mit dem, was gerade im Fenster steht, ohne es zu speichern. Eine Obergrenze für die Zahl der Geräte gibt es nicht.

- Der eigene Zugang wird immer zuerst probiert. Antwortet das Gerät darauf nicht, folgen die Zugänge aus *Einstellungen → Scan* wie bei jedem anderen Gerät.
- Er gilt für alles, was dieses Gerät per SNMP fragt: Abfrage von Drucker, Switch, NAS und USV, überwachte Ports, ARP-Tabelle eines Routers, Scan und Sensoren vom Typ *SNMP-Wert*. Scan und Sensoren ohne zugeordnetes Gerät finden ihn über die IP-Adresse; tragen zwei Geräte dieselbe Adresse (zwei Standorte), nehmen sie dort nur die Zugänge aus den Einstellungen.
- Gespeichert wird verschlüsselt. Community und Passwörter werden nicht wieder angezeigt; ein leeres Feld behält das gespeicherte. Im Diagnosepaket steht nur, ob ein eigener Zugang gesetzt ist.
- Scan-Agenten bekommen die eigenen Zugänge der Geräte nicht. Für Außenstellen gibt es die SNMP-Auswahl des Agenten.
- Schickt das Gerät auch Traps mit einer eigenen Community, trägst du diese zusätzlich unter *Meldungen → Empfang einstellen* ein.

**Empfehlungen: SNMP sicher und mit wenig Aufwand**

Hunderte Drucker einzeln auf SNMPv3 umzustellen, lohnt sich selten. Oft bringt es mehr, zu begrenzen, **wer** überhaupt fragen darf - dann ist auch die Community `public` vertretbar.

1. **Nur WhatsOnMyNet fragen lassen.** Am wenigsten Arbeit macht eine Regel an zentraler Stelle: Liegen Drucker und Switches in einem eigenen Netz (VLAN), erlaubt die Firewall UDP 161 dorthin nur von der IP-Adresse des WhatsOnMyNet-Servers. Eine Regel ersetzt so hunderte Einstellungen. Sie wirkt aber nicht zwischen Geräten im selben Netz.
2. **Oder am Gerät selbst.** Viele Switches, NAS und Drucker haben dafür eine Liste erlaubter Adressen (je nach Hersteller *Zugriffsliste*, *ACL*, *Trusted Hosts*, *IP-Filter* oder die eingebaute Firewall). Für viele Drucker auf einmal geht das über die Verwaltungssoftware des Herstellers.
3. **Den Standby mit eintragen.** Nutzt du die Ausfallsicherung, fragt nach einem Ausfall der Standby - von **seiner** Adresse aus. Trage also beide Adressen ein, die des Masters und die des Standbys. Nimmt ein Gerät nur **eine** Adresse an, hast du drei Möglichkeiten: die Begrenzung an der Firewall machen (Punkt 1, dort gehen beliebig viele Adressen); einen kleinen Adressbereich eintragen, in dem beide Server liegen (z. B. `10.0.10.8/30` für 10.0.10.8 bis 10.0.10.11), falls das Gerät Bereiche kennt; oder für dieses Gerät statt der Begrenzung SNMPv3 nehmen. Sonst bekommt der Standby nach der Übernahme keine Antwort und meldet die SNMP-Sensoren dieses Geräts als gestört.
4. **Niemanden vergessen, der sonst noch fragt:** den Scan-Agenten einer Außenstelle, andere Überwachungsprogramme - und bei Druckern den **Druckserver** bzw. die Arbeitsplätze. Windows fragt Netzwerkdrucker am Anschluss ebenfalls per SNMP (*SNMP-Status aktiviert*); wird das gesperrt, kann der Drucker dort als „Offline“ erscheinen.
5. **Nur Lesen.** WhatsOnMyNet schreibt nie. Schalte am Gerät den Schreibzugriff ab (Community `private`, *Read/Write*, *Set Community*).
6. **SNMPv3 dort, wo es sich lohnt:** Switches, Router, Firewalls und NAS. Bei v1/v2c gehen Community und Werte unverschlüsselt durchs Netz, und eine Absenderadresse lässt sich im selben Netz fälschen - die Begrenzung auf eine Adresse ersetzt v3 also nicht, wo es auf Vertraulichkeit ankommt.
7. **Nichts nach außen:** UDP 161 und 162 gehören nie ins Internet freigegeben.

Danach an einem Gerät mit *Bearbeiten → Zugangsdaten → SNMP → Testen* prüfen, ob WhatsOnMyNet noch Antwort bekommt, bevor du die Einstellung auf alle verteilst.

![Drucker](img/printer-de.png)

- **Drucker**: Toner bzw. Tinte je Farbe, Trommel, Resttoner, Seitenzähler, Störungen und Display-Text. Unter 15 % kommt eine Meldung - einmal pro Kartusche. Viele Farbdrucker nennen für Farbtoner keinen Füllstand, nur „vorhanden“ (gestreifter Balken); meldet der Drucker selbst „wenig“ oder „leer“ (wie auf seinem Display), zeigt WhatsOnMyNet das so an und meldet es genauso.
- **Switch**: Ports als Kacheln, welche Geräte an welchem Port hängen (auch mit VLANs), LLDP-Nachbarn, Firmware. Jede Geräteseite zeigt „Angeschlossen an“. Ab der zweiten Abfrage auch die **Auslastung** jedes Ports (ein und aus, in Mbit/s und Prozent der Portgeschwindigkeit) - das Mittel zwischen zwei Abfragen (Standard 15 Minuten). Stark belastete Ports sind in der Kachel markiert; der Sensor *Auslastung Port …* alarmiert ab 80 %.
- **NAS**: Volumes, bei Synology auch Festplatten, RAID, Temperatur, Lüfter, Netzteil und DSM-Update. Probleme werden gemeldet - und wieder, wenn alles in Ordnung ist.
- **Ins Inventar übernommen**: Was das Gerät über sich selbst sagt - Seriennummer, Modell, Firmware bzw. Betriebssystem (z. B. DSM-Version), bei Synology/QNAP der Hersteller - landet gleich in den Angaben des Geräts und bleibt aktuell (z. B. nach einem Firmware-Update). Was du selbst mit einem anderen Wert eingetragen hast, bleibt stehen. Der Verlauf zeigt jede Übernahme.
- **Gerät ausgetauscht**: Meldet das Gerät unter derselben IP eine andere Seriennummer, ist es neue Hardware. Seriennummer, Modell, Hersteller und Firmware kommen dann vom neuen Gerät, die alte MAC-Adresse wird verworfen und beim nächsten Scan durch die neue ersetzt (statt eines „neuen Geräts“). Der Verlauf vermerkt den Tausch - Kaufdatum und Garantie bitte selbst prüfen.

![Switch](img/switch-de.png)

![NAS](img/nas-de.png)

### Netzwerk-Ports von NAS, Router, Firewall und Rechnern

Bei Switches liest WhatsOnMyNet die Ports immer. Bei anderen Geräten schaltest du das **je Gerät** ein: Geräteseite → *Netzwerk-Ports* → **Ports überwachen**. Standardmäßig ist es aus, dann wird nichts zusätzlich abgefragt.

- **NAS, Router, Firewall, Access Point, Server ohne Rechner-Skript:** per SNMP über den Standard **IF-MIB** - das können praktisch alle verwalteten Geräte, egal von welchem Hersteller (LANCOM, Cisco, HPE/Aruba, Netgear, Zyxel, MikroTik, Sophos, OPNsense, Synology, QNAP …). Abgefragt wird mit denselben SNMP-Zugängen und im selben Takt wie Switches und NAS.
- **Rechner mit dem Rechner-Skript** (Windows und Linux): Das Skript schickt Zustand, Geschwindigkeit, Fehler und Datenmenge der Netzwerkkarten mit, ab Skript-Version **0.58**. Ein älteres Skript einmal neu verteilen; bis dahin zeigt die Geräteseite einen Hinweis. Gespeichert werden die Werte nur, wenn die Ports des Rechners überwacht werden.
- **Nicht verwaltete Switches** (ohne Weboberfläche und ohne SNMP) zählen nichts und geben nichts heraus - die kann kein Programm überwachen.

Die Geräteseite zeigt die Ports als Kacheln; ein Klick zeigt Geschwindigkeit, Fehler seit dem Start, **neue Fehler seit der letzten Abfrage** und die Auslastung. **Warnungen** richtest du mit **Sensor anlegen** ein:

- **Port verbunden** - meldet, wenn der Port die Verbindung verliert.
- **Geschwindigkeit** - meldet, wenn der Port weniger aushandelt als beim Anlegen, etwa 100 statt 1000 Mbit/s: meist Kabel, Stecker oder Port.
- **Neue Fehler** - meldet, sobald zwischen zwei Abfragen Fehler dazukommen. Eine defekte Netzwerkkarte oder ein schlechtes Kabel zeigt sich hier meist früher als am Datenverkehr.
- **Auslastung** - optional, ab der zweiten Abfrage, in Prozent der Port-Geschwindigkeit.

Wer die Überwachung wieder ausschaltet, verliert die gelesenen Port-Werte des Geräts; Sensoren darauf melden dann „nicht gefunden“.

### USV (unterbrechungsfreie Stromversorgung)

WhatsOnMyNet liest USV-Werte mit, ohne dass du etwas einrichten musst. Die Werte sind immer dieselben: **Netzbetrieb oder Akku**, **Akkustand**, **wie lange der Akku noch reicht** und **Last**. Mit **Sensor anlegen** wählst du daraus z. B. „USV: Netz oder Akku“ (Alarm, sobald sie auf Akku läuft) oder „USV-Restlaufzeit (min)“.

- **USV an einer Synology** (USB oder Netzwerk): Ist der USV-Dienst der Synology an, erscheint im NAS-Bereich der Abschnitt *USV*. Abgefragt wird über dasselbe SNMP wie beim NAS. Du musst WhatsOnMyNet dafür nicht als vertrauenswürdiges Gerät im USV-Server eintragen.
- **USV mit eigener Netzwerkkarte:** APC oder jede Karte mit dem Standard UPS-MIB, z. B. Eaton, CyberPower oder Riello. Das Gerät im Inventar auf den Typ *USV* stellen, dann wird es wie Switches und NAS per SNMP abgefragt. Seriennummer, Modell und Firmware landen dabei im Inventar.
- **USV an einem Linux-Rechner:** Läuft dort schon NUT (`upsc`) oder apcupsd (`apcaccess`), liest das Rechner-Skript die Werte lokal mit.
- **USV per USB an einem Windows-Rechner:** Windows sieht sie wie einen Akku, das Rechner-Skript schickt die Werte mit. Bei Laptops ist das der eingebaute Akku, deshalb heißt der Abschnitt dort *USV oder Akku*.

Eine USV an einem **QNAP** gibt ihre Werte nicht per SNMP heraus, dort zeigt WhatsOnMyNet keine USV. Herunterfahren und Steuern bleibt bei der USV-Software, WhatsOnMyNet liest nur.

### Netzplan

Der *Netzplan* zeigt aus den MAC-Tabellen und LLDP, welches Gerät an welchem Port hängt und wie die Switches verbunden sind. Einfache Switches ohne SNMP erscheinen als Zweig hinter dem Port, an dem sie stecken. Hinter Routern liest der Scan die ARP-Tabelle der Router per SNMP, damit die MAC-Adresse auch dort die Identität bleibt.

![Netzplan](img/topology-de.png)

## Sensoren

![Sensor mit Grenzwert](img/sensor-de.png)

Jeder Wert, den ein Gerät liefert, kann ein eigener Monitor werden - mit Verlauf, Alarm und Wartungsfenstern. Alle Sensoren stehen unter *Überwachung* - der Filter *Messwerte* zeigt nur sie, nach Gerät. „Sensor anlegen“ gibt es auf der Geräteseite, bei einer Anbindung (im *Inventar* unter ihrer Kachel oder Reiter *Anbindungen* des Geräts) und unter *Überwachung*. Es ist immer derselbe Dialog: Gerät oder Host wählen, dann Wert und Bedingung. Werte, die schon ein anderer Sensor überwacht, bietet der Dialog nicht noch einmal an (auch nicht über den Hypervisor, wenn das Linux-Skript denselben Wert liefert). Beispiele:

- „Toner Cyan kleiner oder gleich 10 %“
- „Belegung /volume1 größer oder gleich 85 %“
- „Temperatur Drive 2 größer als 50 °C“
- „Port 10 (Uplink) verbunden“

**Proxmox-Knoten:** Ein Knoten, der auch im Inventar steht (gleicher Name, z. B. `pve2` bzw. `pve2.firma.local`), hat eine gemeinsame Liste - egal ob über das Gerät oder über den Host unter Virtualisierung geöffnet: „Knoten pve2 online“ von Proxmox und, wenn dort das Linux-Skript läuft, jede Temperatur, CPU, RAM, Laufwerke und Dienste aus dem Skript. Was beide liefern (CPU, RAM, die höchste Temperatur), steht nur einmal drin. Unter Virtualisierung ist die Liste nach Knoten gruppiert. Ebenso zeigt ein Server mit Verwaltungschip (Redfish) dessen Hardware-Werte und ein Proxmox Backup Server seine Datenspeicher und Sicherungen am Gerät.

Ein bestehender Sensor lässt sich beim Bearbeiten auf jeden anderen Wert dieser Liste umstellen, zum Beispiel von „Temperatur pve2“ auf „Temperatur: NVMe nvme0 Sensor 2“. Der Name zieht dabei mit („pve2: Temperatur: NVMe nvme0 Sensor 2“) - außer er wird im selben Dialog von Hand geändert.

Der Typ **SNMP-Wert (OID)** fragt jeden beliebigen SNMP-Wert ab (z. B. Restlaufzeit einer USV) und vergleicht mit kleiner, größer, gleich oder „enthält Text“.

In der Monitorliste zeigt die Spalte **Aktuell** den Wert gleich mit: Zahl und Einheit, einen kleinen Balken bei Prozentwerten, bei Speicher und RAM „belegt von gesamt“ und die Alarmgrenze („Alarm ab 90 %“). Nahe an der Grenze wird der Wert gelb, beim Alarm rot. **Entwarnung mit Abstand:** Ein Sensor, der wegen einer Grenze Alarm gibt, meldet sich erst wieder „in Ordnung“, wenn der Wert die Grenze deutlich verlassen hat - bei Temperaturen um 2 °C, bei Prozentwerten um 2 Punkte (Alarm ab 86 °C → Entwarnung unter 84 °C). So schickt ein Fühler, der um seine Grenze pendelt, nicht alle 5 Minuten Alarm und Entwarnung. Liefert ein NAS eine Tabelle nur halb (beschäftigt, zu späte Antwort), bleiben die fehlenden Platten und Volumes für bis zu zwei Abfragen mit ihren letzten Werten stehen - ein „nicht gefunden“-Alarm kommt erst, wenn sie wirklich weg sind. Knoten und VMs zeigen ihren Zustand mit CPU und RAM, Netzlaufwerke den freien Platz.

## Netzlaufwerke (SMB)

![Netzlaufwerk](img/smb-de.png)

Der Typ **Netzlaufwerk (SMB)** meldet sich wirklich an einer Freigabe an - nicht nur am offenen Port. So fällt auch auf, wenn das Passwort abgelaufen ist, die Rechte nicht mehr stimmen oder ein Ordner fehlt.

1. Ein eigenes Konto nur mit **Leserecht** auf die Freigabe anlegen (im AD z. B. `FIRMA\monitor`, auf dem NAS ein lokaler Benutzer).
2. *Monitor anlegen* → Art **Netzlaufwerk (SMB)**. Einfach den Pfad einfügen, z. B. `\\fs01\Abteilung\Projekte` - Server, Freigabe und Ordner werden daraus übernommen.
3. Benutzer, Domäne (bei NAS-Konten leer) und Passwort eintragen. Optional: warnen unter … % oder … GB frei.

Geprüft wird über SMB 2/3: anmelden, die Freigabe (oder den Ordner bzw. die Datei) lesen, den freien Platz abfragen. WhatsOnMyNet schreibt nichts auf die Freigabe. Die Detailseite zeigt den freien Platz; im Bericht gibt es dafür den Abschnitt *Netzlaufwerke*.

## Proxmox VE und Backup Server

![Proxmox](img/proxmox-de.png)

WhatsOnMyNet liest Proxmox VE und den Proxmox Backup Server über deren eingebaute Schnittstelle (API). Auf Proxmox wird nichts installiert. WhatsOnMyNet bekommt dort einen eigenen Benutzer, der **nur lesen** darf, und einen Schlüssel dafür (API-Token). Der Dialog *Anbinden → Proxmox VE* (Reiter *Anbindungen* des Knotens oder *Inventar → Virtualisierung und Sicherung*) zeigt dieselben Schritte, mit Knopf zum Kopieren.

**Cluster:** Einen Knoten einzutragen genügt. WhatsOnMyNet fragt den Cluster, welche Knoten es gibt, unter welcher Adresse sie erreichbar sind und welches Zertifikat sie haben (alle 6 Stunden neu). Antwortet der eingetragene Knoten nicht, wird der nächste Knoten gefragt - mit demselben Token (er gilt im ganzen Cluster) und erst nachdem dessen Zertifikat geprüft ist. Die Seite Virtualisierung zeigt dann „über Knoten pve2 gelesen“. Der Proxmox Backup Server kennt keinen Cluster: jeder wird einzeln eingetragen.

**Was das Skript meldet, steht auch unter Virtualisierung:** Läuft auf einem Knoten oder in einer VM bzw. einem Container das Linux- oder Windows-Skript, führt WhatsOnMyNet beides zusammen - die Schnittstelle des Hypervisors und das Skript des Systems. Zugeordnet wird wie bei den Temperaturen über den Namen (Knoten bzw. Gast `fileserver` ↔ Rechner `fileserver` bzw. `fileserver.firma.local`).

- **Am Knoten** steht neben „online“ und CPU/RAM, was einen Blick braucht: offene Updates (rot mit Sicherheits-Updates), *Neustart nötig*, ausgefallene Dienste, ein Speicherpool nicht in Ordnung, ein Laufwerk ab 90 % voll, eine Festplatte mit Warnung, eigene Prüfungen nicht OK - oder *Skript: alles in Ordnung*. **Alles aus dem Skript** klappt die ganze Systemansicht auf, wie im Inventar; der Name des Knotens führt zum Gerät.
- **VMs und Container** mit Skript haben ein kleines Rechner-Symbol und führen per Klick ins Inventar; ein Punkt heißt „braucht einen Blick“. Darunter stehen nur die Gäste, deren Skript etwas meldet - die übrigen bleiben ruhig.
- **In der Übersicht** zeigt die Zeile des Hosts das Wichtigste mit Namen: *Dienst ausgefallen: fileserver*, *Speicher/Festplatte: …*, *Sicherheits-Updates: pve01*, *Neustart nötig: …*, *Skript schweigt: …*. Damit findet auch der Filter *Probleme* solche Hosts.
- Ein Skript, das sich seit 15 Minuten nicht meldet, steht als „meldet sich nicht“ da; nach einem Tag ohne Meldung fällt es aus der Ansicht.

**Temperaturen der Knoten:** Die Proxmox-Schnittstelle kennt keine Temperaturen. Läuft auf einem Knoten zusätzlich das Linux-Skript (siehe *Windows- und Linux-Rechner per Skript*), steht seine höchste Temperatur auf der Seite Virtualisierung am Knoten. Ein Sensor dafür: am Proxmox-Host oder am Gerät **Sensor anlegen** → *Temperatur: die höchste aller Fühler* (Alarm ab 85 °C, änderbar; einzelne Fühler mit der Warnschwelle des Chips); einzelne Fühler (CPU, NVMe …) stehen in derselben Liste unter „Knoten pve1“. Zugeordnet wird über den Namen: Knoten `pve1` ↔ Rechner `pve1` bzw. `pve1.firma.local`.

### Schritt 1: Proxmox vorbereiten (einmalig)

**Mit Befehlen (empfohlen) - Proxmox VE**

1. In Proxmox links auf einen Knoten klicken und oben **>_ Shell** öffnen. Ein Knoten genügt - im Cluster gilt es für alle.
2. Diese drei Zeilen kopieren, in die Shell einfügen und Enter drücken:

```
pveum user add whatsonmynet@pve --comment "WhatsOnMyNet (read only)"
pveum acl modify / --users whatsonmynet@pve --roles PVEAuditor
pveum user token add whatsonmynet@pve womn --privsep 0
```

3. Die Ausgabe zeigt eine Tabelle. In der Zeile `value` steht das **Geheimnis** (eine lange Zeichenkette mit Bindestrichen). Kopieren und aufheben - Proxmox zeigt es nur dieses eine Mal.

**Mit Befehlen - Proxmox Backup Server**

1. Im Backup Server links *Administration → Shell* öffnen.
2. Diese vier Zeilen einfügen und Enter drücken:

```
proxmox-backup-manager user create whatsonmynet@pbs --comment "WhatsOnMyNet (read only)"
proxmox-backup-manager acl update / Audit --auth-id whatsonmynet@pbs
proxmox-backup-manager user generate-token whatsonmynet@pbs womn
proxmox-backup-manager acl update / Audit --auth-id 'whatsonmynet@pbs!womn'
```

3. Nach dem dritten Befehl steht bei `"value"` das **Geheimnis**. Kopieren - es wird nur einmal angezeigt.

**Per Mausklick - Proxmox VE**

1. *Rechenzentrum → Berechtigungen → Benutzer* → *Hinzufügen*: Benutzername `whatsonmynet`, Realm *Proxmox VE authentication server*, irgendein Passwort → *Hinzufügen*.
2. *Rechenzentrum → Berechtigungen* → *Hinzufügen* → *Benutzer-Berechtigung*: Pfad `/`, Benutzer `whatsonmynet@pve`, Rolle `PVEAuditor` → *Hinzufügen*.
3. *Rechenzentrum → Berechtigungen → API Tokens* → *Hinzufügen*: Benutzer `whatsonmynet@pve`, Token ID **nur** `womn` (ohne @ und !), den Haken bei *Privilege Separation* **entfernen** → *Hinzufügen*.
4. Proxmox zeigt jetzt das *Secret* - nur dieses eine Mal. Kopieren und aufheben.

Beim Backup Server geht es genauso unter *Konfiguration → Zugriffskontrolle*: Benutzer `whatsonmynet` (Realm *Proxmox Backup authentication server*), Reiter *API Token* mit Token Name `womn`, dann unter *Berechtigungen* zweimal die Rolle `Audit` auf den Pfad `/` - einmal für den Benutzer `whatsonmynet@pbs`, einmal für den Token `whatsonmynet@pbs!womn`.

### Schritt 2: In WhatsOnMyNet eintragen

1. Auf der Seite des Proxmox-Knotens im Inventar Reiter *Anbindungen* → **Anbinden** (oder **Hinzufügen** → *Virtualisierung und Sicherung*) → *Proxmox VE* bzw. *Proxmox Backup Server*.
2. Einen Namen vergeben.
3. **Adresse** so eintragen, wie du Proxmox im Browser öffnest, z. B. `https://192.168.1.10:8006` (Backup Server: Port `8007`).
4. **Zertifikat abrufen** klicken. WhatsOnMyNet zeigt den Fingerabdruck des Proxmox-Zertifikats. Vergleiche ihn - Proxmox VE: Knoten anklicken → *System → Zertifikate* → Zeile `pve-ssl.pem`; Backup Server: *Dashboard* → *Fingerabdruck anzeigen*. Stimmt er, **Fingerabdruck stimmt - vertrauen**.
5. Die **Token-ID** ist schon ausgefüllt (`whatsonmynet@pve!womn` bzw. `whatsonmynet@pbs!womn`). Bei **Token-Geheimnis** das kopierte Geheimnis einfügen.
6. **Speichern und verbinden.** Nach wenigen Sekunden erscheinen Knoten, Speicher, VMs und Container sowie die Sicherungen.

### Sensoren anlegen

In der Detailansicht **Sensor anlegen** - z. B. „VM 101 läuft“, „Speicher local-lvm unter 85 %“ oder „letzte Sicherung älter als 26 Stunden“. Jeder Sensor ist ein Monitor mit Verlauf und Benachrichtigung.

### Fehlgeschlagene Aufgaben

Fehlgeschlagene Aufgaben (Sicherung, Prüfung, Aufräumen, Paketlisten …) stehen mit verständlichem Namen da und darunter mit den Fehlerzeilen aus dem Aufgabenprotokoll von Proxmox - man sieht also, *warum* etwas schiefging. Sicherungen, Prüfungen und Synchronisierungen zählen als Störung (rot), Wartungsaufgaben wie Aufräumen oder Paketlisten als Hinweis (gelb). Scheitert das Aktualisieren der Paketlisten nur an einer fremden Paketquelle (z. B. Webmin), ist das nur ein Hinweis und wird nicht als Fehler gezählt; scheitert eine offizielle Quelle von Proxmox oder Debian, gibt es weiter einen Alarm.

### Wenn etwas nicht klappt

- **„tokenid: value does not match the regex pattern“ in Proxmox**: Beim Anlegen des Tokens nur `womn` eintragen - ohne Benutzer, @ und !.
- **„sign-in refused (401)“**: Token-ID oder Geheimnis stimmen nicht. Token in Proxmox löschen, neu anlegen und das neue Geheimnis eintragen.
- **Hinweis „Dem Token fehlen Leserechte“**: Meist blieb beim Token *Privilege Separation* angehakt. Der Hinweis zeigt zwei Befehle - in der Proxmox-Shell einfügen, Enter, dann **Jetzt abfragen**.
- **„certificate changed“**: Proxmox hat ein neues Zertifikat bekommen. *Bearbeiten* → **Zertifikat abrufen** → bestätigen. Ab Proxmox VE 9.3 erneuert der Cluster seine eigene Zertifizierungsstelle selbst (und `pvecm ca rotate` tauscht sie aus) - wer sie hinterlegt hat, ruft sie danach einmal neu ab.

### Viele Hosts im Blick

Ab zwei Anbindungen zeigt die Liste einer Kachel im *Inventar* (etwa *Virtualisierung und Sicherung*) oben die Lage in Zahlen: Hosts mit Problemen, Knoten online, laufende VMs, volle Speicher, Sicherungsprobleme. Darunter steht **eine Zeile je Host** mit den wichtigsten Werten und dem, was nicht stimmt. Hosts mit Problemen stehen oben. Ein Klick auf die Zeile klappt die Details auf (das merkt sich der Browser bis zum Schließen des Tabs).

Die **Suche** findet Hosts, Knoten, VMs (Name oder ID), Datastores und Sicherungsgruppen. Die Knöpfe filtern nach *Probleme* oder nach Art (Proxmox VE, Backup Server …).

## Weitere Hypervisoren: VMware, XCP-ng, Hyper-V, Nutanix, oVirt, KVM

Unter **Hinzufügen** → *Virtualisierung und Sicherung* (oder auf der Seite des Hosts, Reiter *Anbindungen* → **Anbinden**) stehen neben Proxmox weitere Hypervisoren zur Wahl. Alle erscheinen gleich: Hosts mit CPU und RAM, Speicher, VMs - und aus allem lassen sich Sensoren anlegen („Host online“, „CPU esx01“, „Speicher vsan“, „VM dc01 läuft“). Gelesen wird nur.

**Über die Schnittstelle abgefragt** - ein Konto, das nur lesen darf, genügt; Adresse eintragen, **Zertifikat abrufen**, Fingerabdruck vergleichen, Konto eintragen:

| Hypervisor | Konto mit Leserechten | Adresse |
|---|---|---|
| **VMware ESXi / vCenter** | Benutzer mit Rolle *Nur Lesen* (Read-only), oben in der Bestandsliste vergeben, „an untergeordnete Objekte weitergeben“ | vCenter oder ESXi, z. B. `https://vcenter.firma.local` |
| **XCP-ng / XenServer** | mit AD: Rolle *read-only*; ohne AD gibt es nur `root` | Pool-Master, z. B. `https://xcp01.firma.local` |
| **Nutanix AHV** | Prism-Benutzer mit Rolle *Viewer* | Prism mit Port, z. B. `https://prism.firma.local:9440` |
| **oVirt / RHV / OLVM** | `whatsonmynet@internal` mit Rolle *ReadOnlyAdmin* (Befehle stehen im Dialog) | Engine, z. B. `https://engine.firma.local` |

**Hyper-V und KVM/libvirt melden sich selbst.** Beide haben keine Schnittstelle zum Abfragen. Stattdessen schickt ein kleines Skript auf dem Host alle 5 Minuten Auslastung, Laufwerke bzw. Speicherpools und VMs. Es liest nur und braucht keinen offenen Port auf dem Host.

1. *Host hinzufügen* → **Microsoft Hyper-V** bzw. **KVM / libvirt**, Namen vergeben, speichern.
2. Der Dialog zeigt das Skript mit einem eigenen Schlüssel (nur dieses eine Mal) - **Skript herunterladen**.
3. Einmal ausführen, es richtet sich selbst ein. **Hyper-V** als Administrator: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\womn-hyperv.ps1` (geplante Aufgabe *WhatsOnMyNet-HyperV*, alle 5 Minuten als SYSTEM). Im Cluster auf jedem Knoten - alle Knoten landen im selben Eintrag.
   **KVM:** `sh womn-libvirt.sh` als root oder als Benutzer der Gruppe `libvirt` (cron-Eintrag, alle 5 Minuten) - sonst darf `virsh` die VMs des Systems nicht sehen. Nötig sind `virsh`, `awk` und `curl`; gelesen wird mit `virsh -r`.
   Wieder entfernen: das **Deinstallationsskript** aus dem Dialog bzw. *Einstellungen → Rechner-Skripte* - es entfernt auch die Einrichtung von Version 0.6.0.
4. Nach ein paar Sekunden erscheint der Host. Meldet er sich länger als 15 Minuten nicht, gilt er als offline - ein Sensor „Host online“ schlägt dann Alarm.

Ist der Schlüssel weg oder soll er erneuert werden: **Neues Skript** - das alte hört dann auf zu funktionieren.

Das Skript vertraut dem Schlüssel des Zertifikats von WhatsOnMyNet (fest hinterlegt) und den Schlüsseln, die WhatsOnMyNet in seiner letzten Antwort genannt hat (siehe oben: Zertifikat wechseln). Auf den Rechnern muss deshalb auch bei einem eigenen Zertifikat keine Zertifizierungsstelle installiert sein. Ein Windows-Skript, das mit einem hochgeladenen Zertifikat erzeugt wurde, vertraut zusätzlich allem, was Windows vertraut (z. B. der Firmen-CA per Gruppenrichtlinie). Skripte vor 0.63, die mit einem hochgeladenen Zertifikat erzeugt wurden, prüften nur über die Zertifizierungsstellen des Rechners. Erneuert WhatsOnMyNet sein Zertifikat (30 Tage vor Ablauf, nach einer neuen IP-Adresse oder `WOMN_BASE_URL`), bleibt der Schlüssel gleich und die Skripte melden weiter. Ausnahme: Windows-Skripte aus Versionen bis 0.10.1 kennen nur das Zertifikat selbst - sie einmal neu erzeugen. Scan-Agenten mit `WOMN_AGENT_CA` übernehmen eine Erneuerung mit demselben Schlüssel ab 0.63 selbst (vorher brauchten sie den neuen Wert aus *Einstellungen → Scan-Agenten*).

## Netzwerk-Controller: UniFi, Omada, MikroTik

Unter **Hinzufügen** → *Netzwerk und Firewall* liest WhatsOnMyNet die verbreiteten Netzwerk-Systeme - mit einem Konto, das **nur lesen** darf; Adresse eintragen, **Zertifikat abrufen**, Fingerabdruck vergleichen, Konto eintragen. Der Dialog zeigt die Schritte für das jeweilige System.

| System | Konto | Adresse |
|---|---|---|
| **UniFi Network** - UniFi-OS-Konsolen (UDM, UCG, Cloud Key Gen2+) oder die installierte Network-App | lokales Konto (ohne Zwei-Faktor) mit Rolle *Nur anzeigen*/*Site Viewer* | Konsole, bzw. `https://server:8443` |
| **TP-Link Omada** - Software-Controller, OC200/OC300 | Konto mit Rolle *Viewer* | meist `https://server:8043` |
| **MikroTik RouterOS 7** - jeder Router/Switch einzeln | Benutzer in einer Gruppe mit `read,api,rest-api` | Router mit Dienst *www-ssl* |

Die Seite zeigt je Controller alle Access Points, Switches und Gateways mit Modell, IP, Firmware (samt „Update“, wenn eine neue bereitsteht), Clients und Zustand.

**Abgleich mit dem Inventar:** Jedes Gerät, das per MAC-Adresse im Inventar steht, bekommt Modell, Seriennummer, Firmware, Hersteller und den richtigen **Typ** vom Controller - nach denselben Regeln wie bei SNMP (leere oder noch vom Gerät stammende Angaben werden gefüllt bzw. aktuell gehalten, eigene abweichende Eingaben bleiben, ein Tausch wird erkannt). Geräte, die noch nicht im Inventar sind, tragen den Hinweis *nicht im Inventar* - per Scan übernehmen.

**Sensoren:** „AP Flur online“, „Clients an AP Flur“, „CPU …“, „RAM …“, „Clients gesamt“ und „Geräte mit Firmware-Update“.

Auch der **Scan** erkennt diese Geräte jetzt besser an ihren Modellnamen: UniFi (USW = Switch, UAP/U6/U7 = Access Point, UDM/UCG/USG = Gateway, Network-App = Server), Omada (EAP = Access Point, ER = Gateway, OC200/OC300 = Controller), MikroTik (CRS = Switch, cAP/wAP = Access Point) und Aruba Instant On.

## FRITZ!Box: Internetleitung

WhatsOnMyNet liest von einer FRITZ!Box, ob die Internetverbindung steht und seit wann, wie schnell die Leitung ist, wie viel gerade darüber läuft und welche öffentliche IP-Adresse sie hat. Das geht über UPnP, ohne Passwort und nur lesend.

1. In der FRITZ!Box unter *Heimnetz → Netzwerk → Netzwerkeinstellungen* **Statusinformationen über UPnP übertragen** einschalten (falls nicht zu sehen: erweiterte Ansicht oder „weitere Einstellungen“). Die Erlaubnis, dass Programme selbst Ports freigeben, ist dafür nicht nötig.
2. In WhatsOnMyNet das Gerät öffnen, im Feld *Internetleitung* **Internetleitung überwachen** anhaken. Antwortet die Box nicht, steht dort, woran es liegen kann.

Gelesen wird jede Minute über Port 49000. Zwei Sensoren entstehen gleich mit (wenn neue Geräte von selbst überwacht werden):

- **Internetverbindung**: Alarm nach drei Fehlversuchen, also etwa drei Minuten. Die kurze nächtliche Trennung mancher Anbieter löst nichts aus.
- **Tempo Download**: Alarm, wenn die Leitung langsamer ausgehandelt wird als 80 % des Wertes beim Einschalten.

Über *Sensor anlegen* gibt es dazu Tempo Upload, Auslastung in beide Richtungen und *Öffentliche IP-Adresse bleibt …* für Anschlüsse mit fester Adresse.

- **Ist das Internet weg, kommen Mails oder Telegram-Nachrichten über das Internet erst an, wenn es wieder da ist.** Willst du sofort Bescheid wissen, nimm zusätzlich einen Kanal im eigenen Netz (eigener Mailserver, Gotify, Home Assistant).
- Das Tempo ist das, was die Box mit der Gegenstelle ausgehandelt hat, kein Geschwindigkeitstest. Hängt die Box hinter einem anderen Modem oder Router, kann es das Tempo des Netzwerkanschlusses sein.
- Bei DS-Lite gibt es keine eigene öffentliche IPv4-Adresse.
- Repeater und eine FRITZ!Box, die nur als WLAN-Zugangspunkt dient, haben keine eigene Internetverbindung.
- *Internetleitung überwachen* abwählen löscht die zugehörigen Sensoren mit ihrem Verlauf, einen hinterlegten Benutzer ebenso.

### Mehr Werte mit einem FRITZ!Box-Benutzer

Freiwillig. Mit einem Benutzer der FRITZ!Box kommen über deren Schnittstelle TR-064 dazu:

- **DSL**: Störabstand und Dämpfung in beide Richtungen und was die Leitung könnte. Ein kleiner Störabstand (unter etwa 5 dB) heißt: Die Verbindung bricht leichter ab. Bei Kabel und Glasfaser entfallen diese Werte.
- **FRITZ!OS**: ob ein Update bereitliegt.
- **Portfreigaben**: welche Ports aus dem Internet zu welchem Gerät führen, auch von Geräten selbst geöffnete. Kommt eine neue dazu oder führt ein Port plötzlich woandershin, geht innerhalb von etwa 15 Minuten eine Meldung an die Standardkanäle - auch wenn du sie selbst eingerichtet hast. Beim ersten Auslesen gelten alle vorhandenen als bekannt. Eine Freigabe, die in den letzten 30 Tagen schon offen war, wird nicht noch einmal gemeldet (eine Spielkonsole öffnet ihren Port oft täglich neu). Abschalten lässt sich die Meldung am Gerät unter *Portfreigaben aus dem Internet*. **Grenzen:** Freigaben nur für IPv6 nennt die FRITZ!Box auf diesem Weg nicht; „Exposed Host“ und VPN können fehlen. Verbindlich ist immer *Internet → Freigaben* in der FRITZ!Box.
- **Zugriff auf die Box aus dem Internet**: ob die Oberfläche der FRITZ!Box selbst von außen erreichbar ist (*Internet → Freigaben → FRITZ!Box-Dienste*), und auf welchem Port. Ist sie es, kommt eine Meldung - hier auch schon beim ersten Auslesen, falls jemand vergessen hat, sie auszuschalten. Ein MyFRITZ!-Konto allein öffnet nichts.
- **Ereignisse**: Neue Einträge aus *System → Ereignisse* landen alle 15 Minuten in den *Meldungen*, wie Syslog, mit der Uhrzeit der Box am Anfang. Was beim Einrichten schon im Protokoll steht, wird nicht übernommen. Abgelehnte Anmeldungen an der Box sind Warnungen, dafür gibt es die fertige Ereignisregel *FRITZ!Box: abgelehnte Anmeldung*. Die eigenen Anmeldungen von WhatsOnMyNet bleiben weg; meldet sich derselbe Benutzer von einer anderen Adresse an, erscheint das. Das Protokoll zeigt auch, wann sich welches Gerät im WLAN an- und abmeldet - wer das nicht will, schaltet die Übernahme im selben Dialog aus oder nimmt vom Absender erst ab *Hinweis* an.
- **Angemeldete Geräte**: Name, Adresse, LAN oder WLAN, Gastzugang und ob das Gerät im Inventar steht. Geräte im Inventar ohne Hostnamen bekommen den aus der FRITZ!Box; vorhandene bleiben unverändert. Verglichen wird nach MAC-Adresse. Ein Repeater hat mehrere: Passt die IP-Adresse und sehen beide MAC-Adressen nach demselben Gerät aus, steht „andere Schnittstelle“ dabei, und das Gerät merkt sich die zweite als weitere MAC-Adresse. „Gleiche IP, andere MAC“ ist nur ein Hinweis - die Adresse kann inzwischen ein anderes Gerät haben.

1. In der FRITZ!Box unter *System → FRITZ!Box-Benutzer* einen eigenen Benutzer anlegen, z. B. `whatsonmynet`, mit der Berechtigung **FRITZ!Box Einstellungen** und sonst keiner, auch ohne Zugang aus dem Internet.
2. Unter *Heimnetz → Netzwerk → Netzwerkeinstellungen* **Zugriff für Apps erlauben** einschalten (in älteren Versionen „Zugriff für Anwendungen zulassen“).
3. In WhatsOnMyNet am Gerät auf **Bearbeiten → Zugangsdaten → FRITZ!Box-Benutzer** (nur Administratoren). Beim Speichern wird die Anmeldung geprüft.

Gelesen wird alle 15 Minuten. Sensoren für *DSL: Störabstand Download* und *FRITZ!OS-Update* entstehen gleich mit, weitere über *Sensor anlegen*.

**Sicherheit:** Die Berechtigung „FRITZ!Box Einstellungen“ erlaubt in der FRITZ!Box auch Änderungen, eine reine Leseberechtigung gibt es dort nicht. WhatsOnMyNet fragt nur Werte ab. Das Kennwort liegt verschlüsselt in der Datenbank und wird bei der Anmeldung nicht selbst übertragen (Digest). Die Verbindung läuft über TLS (Port 49443), und WhatsOnMyNet merkt sich das Zertifikat der Box: Zeigt sie ein anderes, wird nichts mehr geschickt, bis ein Administrator den Zugang neu speichert. Lehnt die Box die Anmeldung ab, fragt WhatsOnMyNet erst nach sechs Stunden wieder, damit sie sich nicht sperrt.

## Firewall: OPNsense und pfSense

Die Firewall ist in kleinen Netzen der Punkt, an dem alles hängt: Internetleitung und VPN zu Filialen, Rechenzentrum und Außendienst. Unter **Hinzufügen** → *Netzwerk und Firewall* → *OPNsense* bzw. *pfSense* liest WhatsOnMyNet ihre eigene Schnittstelle - **nur mit GET**, es wird nichts geändert, keine Prüfung und kein Update gestartet.

- **Internetleitungen (Gateways):** Zustand (online, gestört, Paketverlust, hohe Latenz, von Hand abgeschaltet), Latenz und Verlust, wie die Firewall sie selbst misst. Die Grenzen für „Paketverlust“ und „hohe Latenz“ stellst du in der Firewall ein (bei OPNsense *System → Gateways*).
- **VPN-Tunnel:** IPsec (verbunden oder nicht), WireGuard (verbunden, solange der letzte Handshake höchstens 5 Minuten alt ist) und OpenVPN (Client verbunden; Server läuft, mit Zahl der Einwahlen).
- **Firmware:** die Version; bei OPNsense auch, ob Updates oder eine neue Version warten (und ob sie einen Neustart brauchen). Das ist das Ergebnis der letzten Prüfung der Firewall selbst - hat sie noch nie nach Updates gesucht, sagt der Sensor genau das, statt „aktuell“ zu melden.

| System | Was es braucht | Konto |
|---|---|---|
| **OPNsense** (aktuelle Versionen) | nichts, die REST-API ist eingebaut | eigener Benutzer mit API-Schlüssel; Rechte *Status: IPsec*, *Status: OpenVPN*, *VPN: WireGuard: Status*, *System: Gateways*, für die Updates *System: Firmware*, für die Portfreigaben (ab 26.1) *Firewall: NAT: Destination NAT*. Schlüssel als Benutzer, Secret als Passwort eintragen |
| **pfSense** (die Versionen, die das Paket unterstützt - Stand 12/2026 CE 2.8.1 bis 2.9.2, Plus 25.11.1 bis 26.07.2) | das Paket **pfSense-pkg-RESTAPI** v2 von pfrest.org | eigener Benutzer mit nur diesen Rechten: `api-v2-status-gateways-get`, `api-v2-status-ipsec-sas-get`, `api-v2-status-wireguard-peers-get`, `api-v2-status-openvpn-servers-get`, `api-v2-status-openvpn-clients-get`, `api-v2-system-version-get`, `api-v2-firewall-nat-port-forwards-get` |

**Portfreigaben:** Die Anbindung der Firewall zeigt auch ihre Portfreigaben (NAT) mit Schnittstelle, Port, Ziel und Quelle. Eine neue oder geänderte meldet WhatsOnMyNet an die Standardkanäle, abschaltbar direkt unter der Liste. Beim ersten Auslesen gelten alle vorhandenen als bekannt, und was in den letzten 30 Tagen schon aktiv war, wird nicht noch einmal gemeldet. Eigene Regeln ohne NAT (z. B. für IPv6) und Änderungen am Inhalt eines Alias sind nicht dabei. OPNsense vor 26.1 bietet dafür keine Schnittstelle.

**Wichtig zu OPNsense:** OPNsense vergibt Rechte je Seite, reine Leserechte gibt es nicht. Mit *System: Gateways* könnte der Schlüssel auch Gateways ändern, mit *System: Firmware* auch Updates und einen Neustart auslösen, mit *Firewall: NAT: Destination NAT* Portfreigaben ändern, die Status-Rechte erlauben z. B. das Trennen eines Tunnels. WhatsOnMyNet schickt nur GET-Abfragen (ein Test stellt das sicher), der Schlüssel liegt verschlüsselt und geht nur an die eingetragene Adresse mit bestätigtem Zertifikat. Wer ein Recht nicht vergeben will, lässt es weg: Der Rest wird trotzdem gelesen, und die Seite sagt, welche Rechte fehlen.

**pfSense:** Ohne das REST-API-Paket hat pfSense keine Schnittstelle zum Lesen. Es zeigt keine anstehenden Updates; IPsec-Tunnel erscheinen nur, solange sie aufgebaut sind (ein Sensor auf einen Tunnel meldet „nicht gefunden“, wenn er weg ist). Die Konfiguration der Tunnel wird bewusst nicht gelesen, denn sie enthält die Pre-Shared Keys; auch den Pre-Shared Key eines WireGuard-Peers, den die Statusabfrage mitliefert, verwirft WhatsOnMyNet sofort.

**Sensoren:** „Leitung WAN“ (Zustand), „Latenz WAN“ (Alarm ab 150 ms), „Paketverlust WAN“ (ab 10 %), „VPN Filiale Nord“ und „Firmware-Updates“. Wird die Firewall automatisch überwacht, bekommen alle Leitungen, die Updates und die Tunnel, die gerade verbunden sind, einen Sensor - ein Tunnel, der absichtlich getrennt ist (z. B. ein WireGuard-Peer eines Laptops), also nicht.

## Server-Hardware: iDRAC, iLO, XClarity, Supermicro (Redfish)

Lüfter, Netzteile, Temperaturen, RAID-Controller und die Laufwerke dahinter kennt das Betriebssystem meist nicht. Der Management-Chip des Servers kennt sie, und zwar auch, wenn der Server ausgeschaltet ist. Alle aktuellen Chips sprechen den Standard **Redfish**: Dell iDRAC, HPE iLO, Lenovo XClarity Controller, Supermicro, Fujitsu iRMC, Cisco CIMC.

1. Im Management-Chip ein eigenes Konto anlegen, das **nur lesen** darf: iDRAC Rolle *Read Only*, iLO nur das Recht *Login*, XClarity Rolle *ReadOnly*, Supermicro Rolle *User*.
2. Auf der Seite des Servers Reiter *Anbindungen* → **Anbinden** → *Server-Hardware* (oder **Hinzufügen** → *Server-Hardware*): die Adresse des Chips (nicht die des Servers), **Zertifikat abrufen** und den Fingerabdruck bestätigen, Benutzer und Passwort.

Angezeigt werden:
- Gesamtzustand und Stromzustand, Verbrauch
- Modell, Seriennummer (bei Dell die Service-Tag-Nummer), BIOS, Prozessoren, Arbeitsspeicher, Firmware des Chips
- Lüfter, Temperaturen mit Warnschwelle, Netzteile
- RAID-Controller, Volumes und Laufwerke, mit Restlebensdauer und vorhergesagtem Ausfall

Was nicht in Ordnung ist, steht oben. WhatsOnMyNet ordnet den Server über die MAC-Adressen seiner Netzwerkkarten oder die Seriennummer **seinem Gerät im Inventar** zu. Auf dessen Seite erscheint dann der Bereich *Server-Hardware*, und Hersteller, Modell und Seriennummer werden übernommen.

Sensoren (*Sensor anlegen*): Gesamtzustand, Server eingeschaltet, jeder Lüfter, jede Temperatur, jedes Netzteil, jedes Laufwerk (auch Restlebensdauer), jedes Volume, Stromverbrauch. Abgefragt wird wie bei Proxmox alle 5 Minuten, nur lesend.

## Cloud: AWS, Azure, Google Cloud

Was in der Cloud läuft, überwacht WhatsOnMyNet über die Schnittstelle des Anbieters - mit einem Konto, das **nur lesen** darf, alle 5 Minuten. Nichts wird dort installiert oder verändert. **Hinzufügen** → *Cloud und Dienste*; der Dialog zeigt die Schritte für den jeweiligen Anbieter.

![Cloud](img/cloud-de.png)

**Was gelesen wird:**

| | AWS | Azure | Google Cloud |
|---|---|---|---|
| VMs: läuft, CPU | EC2 | Virtuelle Computer | Compute Engine |
| Prüfung des Anbieters | Status-Checks (System und Instanz), geplante Wartungen | Resource Health | Reparatur nach Hostausfall |
| Datenbanken: erreichbar, CPU, Speicher | RDS (Aurora ohne Speicher - wächst selbst) | Azure SQL, PostgreSQL und MySQL Flexible Server | Cloud SQL |
| Load Balancer | Zielgruppen: gesunde und gestörte Ziele | über Resource Health | – |
| Alarme | CloudWatch-Alarme im Zustand ALARM | ausgelöste Azure-Monitor-Warnungen | – |
| Kosten (auf Wunsch) | Cost Explorer (0,01 USD je Abfrage, 2× täglich) | Cost Management (kostenlos) | – (nur über BigQuery-Export) |

**Rechte:**
- **AWS:** ein IAM-Benutzer mit einer Inline-Richtlinie, die nur die nötigen Lese-Aktionen erlaubt (der Dialog zeigt sie zum Kopieren), und ein Zugriffsschlüssel.
- **Azure:** eine App-Registrierung mit geheimem Clientschlüssel und der Rolle **Leser** auf dem Abonnement. Der Schlüssel läuft ab - WhatsOnMyNet meldet es deutlich, wenn er abgelaufen ist.
- **Google Cloud:** ein Dienstkonto mit den Rollen *Compute Viewer*, *Monitoring Viewer* und *Cloud SQL Viewer* und ein JSON-Schlüssel.

Fehlt dem Konto ein Recht, liest WhatsOnMyNet den Rest und sagt genau, welches Recht fehlt. Dienste, die im Konto nicht eingeschaltet sind (z. B. Cloud SQL), erscheinen nur als Hinweis.

**Sicherheit:** Das Geheimnis wird verschlüsselt gespeichert und geht nie an den Browser. WhatsOnMyNet schickt es nur an die festen Adressen des Anbieters (z. B. `*.amazonaws.com`, `management.azure.com`, `*.googleapis.com`) und prüft dabei das Zertifikat - auch Weiterleitungen auf andere Adressen werden abgelehnt. Ohne eingetragenes Cloud-Konto geht nichts davon ins Internet.

**Sensoren:** „VM … läuft“, „Prüfung des Anbieters: …“, „CPU …“, „Datenbank … erreichbar“, CPU und Speicher der Datenbank, „Load Balancer …: Ziele gestört“, „Alarme des Anbieters“, „Gestörte Ressourcen“ und „Kosten diesen Monat“ (Grenze anfangs: Vormonat + 20 %). Eine VM oder Datenbank, die nicht läuft, hat keine Werte - das ist kein Alarm; ob sie laufen soll, sagt ihr eigener Sensor. Mit *Neue Geräte selbst überwachen* bekommt ein neues Konto gleich Sensoren für die Alarme, die Prüfungen der VMs, die Datenbanken und die Load Balancer.

## Veeam Backup & Replication

Ab Version 12 liest WhatsOnMyNet über die REST-API (Port 9419) - bei Veeam 13 in deren aktueller Fassung 1.3, bei Veeam 12 in Fassung 1.1, ganz von selbst - die **Jobs** mit letztem Ergebnis, letztem und nächstem Lauf sowie die **Repositories** mit ihrem Platz - unter **Hinzufügen** → *Virtualisierung und Sicherung* → *Veeam Backup & Replication* (oder auf der Seite des Veeam-Servers, Reiter *Anbindungen*).

1. In Veeam unter *Benutzer und Rollen* ein eigenes Konto mit der Rolle **Veeam Backup Viewer** anlegen - es darf nur lesen.
2. Adresse mit Port eintragen (z. B. `https://vbr01.firma.local:9419`), **Zertifikat abrufen** und den Fingerabdruck bestätigen, Benutzer und Passwort.

Sensoren: *Veeam-Job …* (Alarm bei **Fehler oder Warnung** im letzten Lauf; abgeschaltete Jobs schweigen), *Letzter Lauf …* (Alarm, wenn ein geplanter Job über 26 Stunden nicht gelaufen ist), *Repository …* (ab 85 % voll) und *Veeam-Jobs mit Fehler oder Warnung* (alle zusammen).

## Speicherpools: ZFS, Ceph, Software-RAID, Storage Spaces, TrueNAS

Was mehr ist als eine Platte, zeigt WhatsOnMyNet überall gleich: **Zustand** (ONLINE, DEGRADED, HEALTH_WARN …) mit dem Grund, **Belegung**, **ausgefallene Mitglieder** (Platten, OSDs) und bei ZFS der **letzte Scrub** samt gefundener Fehler. Alles nur lesend.

- **Proxmox VE:** die ZFS-Pools jedes Knotens und - falls vorhanden - der Ceph-Cluster, über dieselbe Anbindung und dasselbe Token (Recht `Sys.Audit`). Neu angebundene Hosts bekommen gleich Sensoren für den Zustand.
- **Linux-Rechner mit Skript:** ZFS-Pools (`zpool`, auch ohne root) und Software-RAID (`/proc/mdstat`: degraded, ausgefallene Platte, Resync).
- **Windows-Rechner mit Skript:** Storage Spaces - Pools, ihre virtuellen Datenträger und Platten, die nicht gesund sind.
- **TrueNAS** (ab 25.04): **Hinzufügen** → *Virtualisierung und Sicherung* → *TrueNAS*. Einen eigenen Benutzer mit der Rolle **Read-Only Administrator** anlegen, für ihn einen **API-Schlüssel** erzeugen, Adresse eintragen und das Zertifikat bestätigen. WhatsOnMyNet liest Pools, die offenen **Warnungen** von TrueNAS und die **Replikationen** - über die WebSocket-API (die alte REST-API gibt es ab TrueNAS 26 nicht mehr).
- **Ceph ohne Proxmox:** *Host hinzufügen* → *Ceph*, über das Ceph-Dashboard (meist Port 8443) mit einem Dashboard-Benutzer der Rolle **read-only**: Zustand mit den Meldungen von Ceph, OSDs, Belegung, PGs.

Sensoren: *Zustand …* (Alarm, sobald ein Pool nicht in Ordnung ist - auch wenn der letzte Scrub Fehler fand), *Belegung …* (ZFS ab 80 %, weil ZFS darüber langsam wird; Ceph ab 75 %), *Tage seit dem letzten Scrub …* (ab 35 Tagen) und *Ausgefallene Platten/OSDs …*. Bei TrueNAS dazu *Offene/Kritische Warnungen* und *Replikation …* (Alarm bei Fehler).

## Microsoft 365

Unter **Hinzufügen** → *Cloud und Dienste* → *Microsoft 365* liest WhatsOnMyNet über Microsoft Graph den **Zustand der Dienste** (Exchange Online, Teams, SharePoint …), die **offenen Störungen und Hinweise** und die **Abonnements** mit vergebenen und freien Lizenzen.

1. Im Entra-Admin-Center eine **App-Registrierung** anlegen; Anwendungs-ID und Verzeichnis-ID abschreiben.
2. Unter *API-Berechtigungen* die **Anwendungsberechtigungen** `ServiceHealth.Read.All` und `Organization.Read.All` hinzufügen und **Administratorzustimmung erteilen** - beide dürfen nur lesen.
3. Einen geheimen Clientschlüssel anlegen und seinen **Wert** eintragen. Er läuft ab; WhatsOnMyNet meldet deutlich, wenn er abgelaufen ist.

Sensoren: *Microsoft 365: Dienst* (Alarm bei Einschränkung oder Unterbrechung), *offene Störungen* (nur Störungen, keine Hinweise), *Abonnement …* (Alarm, wenn es ausläuft oder gesperrt ist) und *Freie Lizenzen …*. Neu angebundene Konten bekommen gleich Sensoren für Störungen und Abonnements.

## Windows- und Linux-Rechner per Skript (ohne Agent)

**Wofür das Skript?** Viele Werte eines Rechners kennt nur das Betriebssystem selbst: Temperaturen von CPU und NVMe, der Zustand der Festplatten (SMART), Dienste, ausstehende Updates. Große Server liefern einiges davon über ihren Management-Chip (iDRAC, iLO, XClarity - siehe *Server-Hardware*). Ein Mini-PC, ein Selbstbau-Server oder ein Proxmox-Knoten im Homelab hat so etwas nicht - hier holt das Skript diese Infos. Für Proxmox gilt: Die Schnittstelle liefert Knoten, VMs, Speicher und Sicherungen; Temperaturen, Festplatten, Dienste und Updates der Knoten kommen nur mit dem Skript dazu.

**Der Tipp im Programm:** Rechner, Server, VMs und Hypervisoren mit Windows oder Linux, die noch keine Systemwerte haben, zeigen auf der Geräteseite den Tipp „Per Skript überwachen“; bei einer Proxmox-Anbindung steht er an Knoten ohne Skript. Er verschwindet von selbst, sobald das Gerät Werte liefert - über das Skript oder über die Server-Hardware (iDRAC, iLO …). Brauchst du das Skript für ein Gerät bewusst nicht, blendet **Nicht mehr anzeigen** den Tipp dort dauerhaft aus; über *Mehr → Per Skript überwachen* geht es trotzdem jederzeit.

Server und PCs lassen sich ohne Agent überwachen: Ein kleines Skript auf dem Rechner meldet alle 5 Minuten **CPU, RAM, Laufwerke, Laufzeit und Dienste**, dazu eine angeschlossene **USV** (siehe oben).

Dazu kommt, was ein Administrator von einem Server wissen will. Alles steht auf der Geräteseite im Bereich *System*, aus allem lassen sich Sensoren mit Alarm anlegen:

- **Updates und Schutz:** ausstehende Updates (davon wichtige/Sicherheit), ob ein Neustart ansteht, Virenschutz (Defender oder ein anderes im Sicherheitscenter eingetragenes Produkt: aktiv, Signaturen aktuell) und Firewall (Windows: Domäne/Privat/Öffentlich, Linux: ufw oder firewalld). Die Update-Suche läuft nur alle 6 Stunden und nach der Meldung, damit die 5-Minuten-Meldung schnell bleibt. Sie sucht nur und installiert nie etwas.
- **Festplatten:** Modell, Seriennummer, Zustand, Temperatur, Verschleiß und Betriebsstunden. Unter Linux braucht das `smartctl` und root, sonst gibt es nur Modell, Seriennummer und Größe.
- **Ereignisse:** kritische Einträge und Fehler der letzten 24 Stunden (Windows: System-Protokoll, Linux: Journal), die neuesten zehn mit Text.
- **Zertifikate** des Rechners (Windows, Speicher „Eigene Zertifikate“ des Computers), mit Tagen bis zum Ablauf.
- **Hardware:** Hersteller, Modell, Seriennummer, BIOS, Prozessoren, Speichermodule und Netzwerkkarten. Hersteller, Modell und Seriennummer kommen dabei auch ins Inventar. Unter Linux gibt es Seriennummer und Speichermodule nur als root (`dmidecode`).
- **Temperaturen (Linux):** CPU, NVMe, Chipsatz und - je nach Hauptplatine - weitere Fühler, direkt aus dem Kernel (`/sys/class/hwmon`, dieselbe Quelle wie `sensors`). Installiert werden muss nichts, auch nicht lm-sensors, und root ist nicht nötig. Als Warnschwelle gilt, was der Chip selbst angibt, sonst 80 °C. Sensoren: *Temperatur* (ein Fühler) oder *Temperatur: die höchste* (alle zusammen, Alarm ab 85 °C). Fehlt ein Fühler der Hauptplatine, lädt der Kernel dessen Treiber nicht von selbst - `sensors-detect` aus lm-sensors findet ihn und trägt ihn in `/etc/modules` ein.

Lüfter, Netzteile, weitere Temperaturen und RAID-Controller kennt das Betriebssystem meist nicht. Die liefert der Management-Chip des Servers (siehe *Server-Hardware* oben).

Kein Agent-Paket, nichts wird heruntergeladen, kein offener Port, kein Konto: Das Skript richtet nur sich selbst und eine geplante Aufgabe (cron) ein und sendet nur an WhatsOnMyNet. (Unter Windows fragt die Update-Suche, wie Windows selbst, den WSUS-Server bzw. Windows Update.) Unter Windows ist es ein PowerShell-Skript (läuft als SYSTEM), unter Linux ein POSIX-sh-Skript (braucht `sh`, `awk` und `curl`, root ist nicht nötig).

**Ein Skript für alle Rechner:** Es gibt ein gemeinsames Skript je Betriebssystem - dieselbe Datei auf jedem Windows- bzw. Linux-Rechner. Angelegt wird es unter *Einstellungen → Rechner-Skripte* → **Gemeinsames Skript** oder direkt am Gerät: *Monitoring* → **Monitor anlegen** → **Rechner per Skript (Windows/Linux)**, auf der Geräteseite über **Überwachen** (Art *Rechner per Skript*) oder *Mehr* → **Per Skript überwachen**. Gibt es für das Betriebssystem schon ein gemeinsames Skript, sagt das Fenster das: dann einfach die vorhandene Datei auf dem Rechner ausführen. Ist die Datei nicht mehr da, erzeugt **Weiteres gemeinsames Skript erzeugen** ein neues - die bisherigen laufen weiter (der Schlüssel wird nur als Fingerabdruck gespeichert und kann nicht noch einmal angezeigt werden).

1. **Skript herunterladen** (es enthält Adresse und Schlüssel - nur dieses eine Mal angezeigt).
2. Einmal ausführen bzw. verteilen (Softwareverteilung, Startskript per Gruppenrichtlinie, Ansible) - es richtet sich selbst ein:
   - **Windows** als Administrator: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\womn-host.ps1` - es legt sich nach `C:\ProgramData\WhatsOnMyNet` (nur für SYSTEM und Administratoren lesbar) und legt die geplante Aufgabe *WhatsOnMyNet-Host* an.
   - **Linux**: `sh womn-host.sh` - als root nach `/usr/local/sbin` mit `/etc/cron.d/whatsonmynet-host`, sonst nach `~/.local/bin` mit einem Eintrag in der eigenen crontab.
3. Nach ein paar Sekunden zeigt die Geräteseite den Bereich **System**. Mit **Sensor anlegen** werden daraus Monitore mit Alarm: „Rechner meldet sich“, „CPU-Auslastung“, „Arbeitsspeicher“, „Laufwerk C:“, „Gestörte Dienste“ oder „Dienst … läuft“.

Jede Meldung wird dem passenden Gerät im Inventar zugeordnet (MAC-Adresse, Rechnername, IP). Weil alle Rechner denselben Schlüssel haben, erreicht eine Meldung ein Gerät mit bekannter MAC nur, wenn sie diese MAC nennt, und sie ändert nie Seriennummer, Modell oder MAC von selbst - sonst könnte jeder Rechner mit dem gemeinsamen Schlüssel ein anderes Gerät übernehmen, indem er dessen Namen schickt. Rechner, die noch nicht im Inventar stehen, erscheinen unter *Einstellungen → Rechner-Skripte* bei *Unbekannte Rechner* - es wird nichts von allein angelegt.

**Hardware getauscht:** Bekommt ein Rechner neue Hardware unter seinem alten Namen, passt die MAC-Adresse nicht mehr, und er landet bei *Unbekannte Rechner*. Gibt es ein Gerät mit demselben Namen, steht dort der Knopf **Hardware getauscht - zu <Gerät>**. Die Liste zeigt dazu Modell, Seriennummer und MAC-Adresse, die der Rechner meldet. Ein Klick (mit Rückfrage) ersetzt MAC-Adresse und Seriennummer der alten Hardware am Gerät durch die gemeldeten (die alten stehen im Verlauf); ab dann erreicht nur eine Meldung mit dieser MAC das Gerät. Sensoren, Verlauf und Einstellungen bleiben, und auf dem Rechner ist nichts zu tun. Vorgeschlagen wird ein Gerät nicht, solange sein Skript noch meldet - dann läuft der alte Rechner noch (ein geklonter oder ein zweiter Rechner mit demselben Namen).

**Ausnahme - eigenes Skript für ein Gerät:** Ein Notebook, das an wechselnden Dockingstationen deren MAC-Adresse meldet, erkennt das gemeinsame Skript nicht sicher. Dafür gibt es im selben Fenster unter *Ausnahme: eigenes Skript nur für diesen Rechner* einen eigenen Schlüssel. Ein solches Skript darf auch Seriennummer, Modell und MAC-Adresse seines Geräts ändern. Eigene Skripte von früher laufen weiter.

**Gestörte Dienste:** Windows - automatisch startende Dienste, die mit einem Fehlercode beendet wurden (normal beendete Dienste mit Auslösestart zählen nicht); Linux - systemd-Dienste im Zustand *failed*.

**Neue Version des Skripts - es aktualisiert sich selbst:** Bringt ein Update von WhatsOnMyNet eine neue Version des Skripts mit, nennt WhatsOnMyNet sie in der Antwort auf die nächste Meldung. Das Skript holt sie dann selbst - von derselben Adresse, mit seinem Schlüssel und derselben Zertifikatsprüfung wie seine Meldungen. Nur über HTTPS (über reines HTTP könnte jeder auf dem Weg einen eigenen Fingerabdruck nennen). Es prüft den Fingerabdruck (SHA-256) und die Versionsnummer, setzt Adresse, Schlüssel und Zertifikat seiner eigenen Kopie ein (die heruntergeladene Vorlage enthält keinen Schlüssel) und ersetzt sich. Ab dem nächsten Lauf läuft die neue Version; geplante Aufgabe bzw. cron-Eintrag, Schlüssel und Einstellungen bleiben. Geht etwas schief, bleibt die alte Kopie und es wird beim nächsten Lauf erneut versucht; das Ergebnis geht mit der nächsten Meldung mit (`womn-host-update.json` neben dem Windows-Skript, `update.json` im Cache-Ordner des Linux-Skripts).

- Eingeschaltet ab Werk; ausschalten unter *Einstellungen → Rechner-Skripte* → *Skripte aktualisieren sich selbst*. Dann verteilst du neue Versionen wie früher selbst.
- **Einmal nötig:** Skripte vor 0.59 kennen das noch nicht. Sie müssen ein letztes Mal verteilt werden; danach nie wieder. Die Übersicht meldet *Rechner mit älterem Skript*, und *Einstellungen → Rechner-Skripte* listet sie unter *Ältere Skripte* - mit dem Grund (einmal neu verteilen, Aktualisierung fehlgeschlagen, aktualisiert sich gleich).
- Hyper-V- und KVM-Skripte aktualisieren sich nicht selbst.
- Startskript per Gruppenrichtlinie: Es kopiert bei jedem Start die verteilte Datei zurück, die sich danach wieder selbst aktualisiert. Besser die geplante Aufgabe einmal einrichten (Softwareverteilung mit Erkennungsregel auf den Registry-Wert, siehe unten) oder die Datei im Startskript aktuell halten.
- Ersetzt wird nur die eingerichtete Kopie (`C:\ProgramData\WhatsOnMyNet`, `/usr/local/sbin` bzw. `~/.local/bin`). Läuft eine andere, meldet die Liste *seit über einer Stunde nicht aktualisiert*.
- Die Prüfung ist dieselbe wie bei den Plugins: angeheftetes Zertifikat plus Fingerabdruck. Eine kryptografische Signatur ist es nicht - wer WhatsOnMyNet selbst kontrolliert, könnte auch ein anderes Skript ausgeben.

**Skriptblockprotokoll (Ereignis 4104):** Das Windows-Skript liest Netzwerkkarten, Festplatten, Defender und Firewall direkt aus WMI und lädt dafür keine PowerShell-Module. Ist das Skriptblockprotokoll eingeschaltet, hinterlässt ein Lauf deshalb nur wenige Einträge der Stufe *Ausführlich* mit dem Pfad `C:\ProgramData\WhatsOnMyNet\womn-host.ps1` - keine Warnungen. Das Skript enthält auch keines der Wörter, die PowerShell als verdächtig einstuft (etwa eingebetteten C#-Code mit `Add-Type` oder `Bypass`): Das angeheftete Zertifikat prüft es in PowerShell selbst, die geplante Aufgabe läuft unter *RemoteSigned* und ohne Fortschrittsanzeige. Auch „Systemfehler“ (Ereignis 4100) entstehen keine: Das Skript nimmt die ersten Einträge einer Liste per Index statt mit `Select-Object -First`, das Windows PowerShell beim Abbrechen der Abfrage als Systemfehler protokolliert. Ältere Skripte erzeugten pro Lauf Warnungen 4104 - vor 0.33 rund 70 ohne Pfad, bis 0.33.2 eine mit dem Pfad des Skripts; mit einem neu verteilten Skript sind sie weg.

**Für Softwareverteilung und Inventar:** Welche Skriptversion auf einem Rechner läuft, steht in der Registry - so findet sie jedes Inventar- oder Verteilungswerkzeug (PDQ Inventory, Intune, SCCM/MECM, eigene Lösungen):

| | Windows-Skript | Hyper-V-Skript |
|---|---|---|
| Schlüssel | `HKEY_LOCAL_MACHINE\SOFTWARE\WhatsOnMyNet` | `HKEY_LOCAL_MACHINE\SOFTWARE\WhatsOnMyNet` |
| Wert | `HostScript` | `HyperVScript` |
| Typ | Zeichenfolge (REG_SZ) | Zeichenfolge (REG_SZ) |
| Inhalt | Version, z. B. `0.42.0` | Version, z. B. `0.42.0` |

Geschrieben wird der Wert bei der Einrichtung (dem ersten Aufruf als Administrator), das Deinstallationsskript entfernt ihn wieder - den Schlüssel nur, wenn danach nichts mehr darin steht. Fehlt der Wert oder ist die Version kleiner als die, die WhatsOnMyNet gerade ausgibt (steht im Fenster beim Herunterladen des Skripts), läuft dort ein älteres Skript: vor 0.59 einmal neu verteilen, ab 0.59 holt es sich die neue Version selbst (der Wert folgt beim nächsten Lauf). Rechner mit einem Skript vor 0.42 haben den Wert noch nicht. Abfragen von Hand:

```
reg query "HKLM\SOFTWARE\WhatsOnMyNet" /v HostScript
(Get-ItemProperty 'HKLM:\SOFTWARE\WhatsOnMyNet' -ErrorAction SilentlyContinue).HostScript
```

Als Erkennungsregel (Intune, SCCM): Registry, Schlüssel und Wert wie oben, Vergleich *Version größer oder gleich* der aktuellen Skriptversion.

**Version und abgewiesene Berichte:** Jedes Windows-Skript trägt eine Versionsnummer: in der ersten Zeile, in der Registry unter `HKLM\SOFTWARE\WhatsOnMyNet` (Wert `HostScript`, beim Hyper-V-Skript `HyperVScript`) und im Bericht. Die Geräteseite zeigt sie unter *System* und markiert ein älteres Skript als *veraltet*; in der Softwareverteilung filtert man auf den Registry-Wert. Die Nummer ändert sich nur, wenn sich das Skript selbst ändert - nicht bei jedem Update von WhatsOnMyNet. Weist WhatsOnMyNet einen Bericht ab (Schlüssel nicht mehr gültig, Gerät gelöscht) oder ist nicht erreichbar, steht die Antwort in `C:\ProgramData\WhatsOnMyNet\womn-host-send.json` (Zeit, Status, Meldung), und die geplante Aufgabe endet mit Ergebnis 2 - ohne Eintrag im PowerShell-Protokoll. Skripte vor 0.42 schrieben dafür bei jedem Lauf eine Warnung 4100.

**Wieder entfernen:** Zu jedem Skript gibt es ein **Deinstallationsskript** (im Skript-Dialog unter *Wieder entfernen* und unter *Einstellungen → Rechner-Skripte*). Es entfernt die geplante Aufgabe bzw. den cron-Eintrag und das Skript - genauso ausführen oder verteilen. Danach ist der Rechner wie vorher. Ein Skript unter *Einstellungen → Rechner-Skripte* zu löschen oder neu zu erzeugen, sperrt den alten Schlüssel; beim Skript eines einzelnen Rechners geht dabei auch seine letzte Meldung.

**Meldet sich nicht mehr:** Hat das Skript eines Rechners einen Tag lang nichts gemeldet (entfernt oder Rechner weg), wird der Rechner für neue Sensoren nicht mehr angeboten. Seine Geräteseite zeigt *Das Skript meldet sich nicht mehr* mit **Per Skript überwachen** und **Skript-Daten entfernen**. Letzteres löscht die letzte Meldung und den Schlüssel des Rechners - danach steht dort wieder der Tipp *Per Skript überwachen*. Bestehende Sensoren auf diesen Werten bleiben und melden dann „Skript-Daten entfernt“, bis du sie löschst.

Meldet sich ein Rechner 15 Minuten nicht, gilt er als offline - der Sensor „Rechner meldet sich“ schlägt dann Alarm.

### Eigene Prüfungen

Was WhatsOnMyNet nicht von sich aus kennt - ein Lizenzserver, eine Warteschlange, ein Sicherungsprotokoll, eine Fachanwendung -, prüft ein **eigenes kleines Skript** auf dem Rechner. Das Rechner-Skript führt bei jeder Meldung alle Skripte im Ordner *checks* aus und schickt ihr Ergebnis mit. Jedes gibt eine oder mehrere Zeilen im bekannten Format von Checkmk („Local Checks“) aus:

```
<Status> <Name> <Wert oder -> <Text>
0 Backup_NAS count=12 letzte Sicherung vor 2 Stunden
2 Lizenzserver - lic01 nicht erreichbar
```

Status `0` = OK, `1` = Warnung, `2` = kritisch, `3` = unbekannt. Der Name hat keine Leerzeichen; der Wert ist `-` oder z. B. `count=12` (er erscheint im Verlauf).

- **Linux:** `/etc/whatsonmynet/checks/` (Skript läuft als root) bzw. `~/.config/whatsonmynet/checks/` (anderer Benutzer). Jede ausführbare Datei wird gestartet.
- **Windows:** `C:\ProgramData\WhatsOnMyNet\checks\` - `.ps1`, `.cmd` und `.bat`.

**Sicherheit:** Die Prüfskripte laufen mit den Rechten des Rechner-Skripts (unter Windows als SYSTEM). Deshalb startet es nur Dateien, die **niemand sonst ändern kann**: Ordner und Dateien gehören root bzw. dem Benutzer (Windows: SYSTEM, Administratoren oder TrustedInstaller), sind für Gruppe und andere nicht beschreibbar und keine Verknüpfung. Unsichere Dateien laufen nicht und erscheinen als *unbekannt* mit dem Grund. Jede Prüfung hat höchstens 30 Sekunden, es laufen höchstens 50.

Auf der Geräteseite stehen die Prüfungen unter *Eigene Prüfungen*; als Sensor *Eigene Prüfung …* alarmiert alles außer OK (auch Warnung und unbekannt). Neue Rechner bekommen die Sensoren gleich mit. Dafür das Rechner-Skript ab dieser Version einmal neu ausrollen.

### Plugins für das Rechner-Skript

Ein **Plugin** ist ein kleines Skript, das du in WhatsOnMyNet schreibst und das das Rechner-Skript bei jeder Meldung mit ausführt - wie die eigenen Prüfungen, aber an einer Stelle gepflegt, mit Version und mit der Angabe, für welche Rechner es ist. So hinterlegt jeder Administrator seine eigenen Prüfungen: für alle Rechner gemeinsam oder gezielt für einzelne Systeme.

1. *Einstellungen → Plugins → Neues Plugin*: Name, Beschreibung, System (**Windows** = PowerShell, **Linux** = sh), dazu der Code. „Beispiel einfügen“ gibt ein fertiges Beispiel (Alter der neuesten Sicherung).
2. **Für wen?** *Alle Rechner dieses Systems* - oder nur bestimmte: **Schlagwörter** aus dem Inventar (z. B. `dateiserver` - gilt auch für Rechner, die später das Schlagwort bekommen), **Standorte** oder einzelne **Geräte**.
3. **Speichern** und **Herunterladen**. Die Datei (z. B. `womn-plugin-3-backup-alter.ps1`) kommt in den Plugin-Ordner - per Softwareverteilung, GPO, Ansible oder von Hand:
   - Windows: `C:\ProgramData\WhatsOnMyNet\plugins\`
   - Linux: `/etc/whatsonmynet/plugins/` (Skript als root) bzw. `~/.config/whatsonmynet/plugins/`
4. Ab der übernächsten Meldung (spätestens nach 10 Minuten) laufen die Werte ein.

![Plugins](img/plugins-de.png)

**Was ein Plugin ausgibt:** Zeilen `Name: Wert Einheit` - z. B. `Backup-Alter: 26 h`, `Offene Tickets: 12`, `Freier Speicher: 1,5 GB` (Punkt oder Komma) - oder Zeilen im Prüf-Format wie bei den eigenen Prüfungen (`0 Backup count=12 Text`, Status 0 bis 3). Andere Zeilen werden übergangen. Auf der Geräteseite stehen die Werte unter *Eigene Prüfungen*; als Sensor *Wert …* bekommt jeder eine eigene Alarmgrenze (z. B. „größer oder gleich 30 h“), Zeilen im Prüf-Format alarmieren wie gewohnt als *Eigene Prüfung …*.

**Nur genau diese Datei läuft.** WhatsOnMyNet nennt dem Rechner-Skript in der Antwort auf jede Meldung, welche Plugins dieser Rechner ausführen darf - mit Version und Fingerabdruck (SHA-256) der Datei. Die Antwort kommt über die Verbindung, der das Skript vertraut (festgelegtes Zertifikat). Das Skript führt ein Plugin nur aus, wenn die Datei genau diese ist:

- eine **veränderte** Datei läuft nicht („verändert“ - die Datei neu herunterladen),
- eine **alte Version** läuft nicht („veraltet“ - nach dem Speichern einer neuen Version die Datei ersetzen),
- ein Plugin **für andere Rechner** oder ein **ausgeschaltetes** läuft nicht („nicht für hier“),
- eine Datei ohne den Kopf von WhatsOnMyNet läuft nicht („kein Plugin“).
- liegt nach dem Umbenennen eines Plugins die Datei der früheren Version noch im Ordner, zählt die aktuelle; die alte steht als „alte Datei“ da und kann gelöscht werden.

Eine neue Version entsteht nur, wenn sich die Datei ändert (Code, Name, System). Wer das Plugin bekommt, die Beschreibung, wie oft es läuft oder das Zeitlimit lassen sich ändern, ohne neu zu verteilen.

**Wie oft es läuft:** Standard ist bei jeder Meldung (alle 5 Minuten). Für langsame Abfragen (Backup-Kataloge, Lizenzserver, große Ordner) unter **Läuft** seltener wählen - alle 10 Minuten bis einmal am Tag. Dazwischen meldet der Rechner das letzte Ergebnis weiter (auf der Geräteseite steht „läuft alle 60 min - zuletzt vor 12 min“), Sensoren und Verlauf bleiben also lückenlos. Das gemerkte Ergebnis gilt nur für genau diese Datei; eine geänderte Datei läuft wie immer gar nicht.

**Ein Lauf bleibt kurz:** Alle Plugins eines Laufs zusammen haben höchstens 3 Minuten. Was danach noch an der Reihe wäre, läuft beim nächsten Mal („verschoben“) - die Meldung selbst geht trotzdem pünktlich raus. Unter Linux startet ein neuer Lauf nicht, solange der vorige noch arbeitet (Windows macht das über die geplante Aufgabe ohnehin so). Gelöscht oder ausgeschaltet läuft es sofort nirgends mehr - auch wo die Datei noch liegt.

**Überblick:** Die Liste zeigt je Plugin, auf wie vielen der gemeinten Rechner es läuft („läuft auf 3 von 4“); im Plugin steht unter *Wo es noch nicht läuft*, welcher Rechner es noch nicht hat, eine alte Version, eine veränderte Datei oder ein zu altes Rechner-Skript. Auf der Geräteseite stehen unter *Plugins* alle Plugins für diesen Rechner mit ihrem Zustand und was zu tun ist.

**Sicherheit:** Plugins laufen mit den Rechten des Rechner-Skripts (Windows: SYSTEM). Deshalb gelten zusätzlich dieselben Regeln wie für die eigenen Prüfungen: Ordner und Datei dürfen nur Administratoren bzw. root ändern, keine Verknüpfung; je Plugin ein Zeitlimit (5 bis 120 Sekunden), höchstens 50. Plugins anlegen, ändern und herunterladen dürfen nur Administratoren; jede Änderung und jeder Download steht im Protokoll. Das Rechner-Skript lädt weiterhin nichts selbst - die Datei bringst du. Für Plugins braucht es das Rechner-Skript ab Version 0.56.0 (Windows und Linux) - einmal neu ausrollen; ein älteres zeigt auf der Geräteseite „Skript zu alt“. Ab 0.56.0 meldet auch das Linux-Skript seine Version (erste Zeile und Bericht), die Geräteseite markiert ein älteres als *veraltet*.

## Prometheus und Grafana

Wer schon Prometheus und Grafana betreibt, kann den Zustand aller Monitore und Sensoren dorthin holen: *Einstellungen → Prometheus & Grafana*.

1. **Schlüssel erzeugen.** Er wird nur einmal angezeigt; gespeichert wird nur sein Fingerabdruck. Ohne Schlüssel gibt es `/metrics` gar nicht. Ein Schlüssel darf nur die Werte lesen, sonst nichts.
2. Die gezeigte **prometheus.yml** übernehmen und das **Zertifikat des Servers** herunterladen und als `ca_file` angeben - so bleibt die Prüfung des Zertifikats an (kein `insecure_skip_verify`).
3. In Grafana unter *Dashboards → Neu → Importieren* das **Grafana-Dashboard** hochladen und die Prometheus-Datenquelle wählen: gestörte Monitore, Verfügbarkeit, Antwortzeiten, Sensorwerte, Zertifikate.

| Wert | Bedeutung |
|---|---|
| `womn_monitor_up` | 1 in Ordnung, 0 gestört (pausierte und neue fehlen) |
| `womn_monitor_state` | Zustand als Label: up, down, pending, paused |
| `womn_monitor_down_seconds` | Sekunden seit der Störung |
| `womn_monitor_response_seconds` | Antwortzeit (Web, Port, Ping, Datenbanken …) |
| `womn_sensor_value` | Messwert eines Sensors, mit Einheit und Grenze als Label |
| `womn_cert_expiry_timestamp_seconds` | Ablauf des Zertifikats; Tage: `(womn_cert_expiry_timestamp_seconds - time()) / 86400` |
| `womn_devices`, `womn_events_stored`, `womn_info` | Geräte, gespeicherte Meldungen, Version und Rolle |

Jeder Wert trägt `id`, `name`, `type`, `target` und - wenn vorhanden - `device`. Bei der Ausfallsicherung kann Prometheus beide fragen; `womn_info` sagt, wer gerade Master ist.

## Berichte

![Bericht](img/report-de.png)

Unter *Berichte* gehen Berichte zu festen Zeiten per E-Mail raus - z. B. jeden Montag um 8 Uhr die Tonerstände ans Büro.

- Inhalt: Drucker, NAS, Switches, Netzlaufwerke; auf Standorte beschränkbar; wahlweise nur Geräte mit Handlungsbedarf.
- **Geräte**: alle Geräte der gewählten Inhalte - oder nur ausgewählte, z. B. ein eigener Bericht für den Drucker im Sekretariat.
- Drucker zeigen die **gedruckten Seiten** (gesamt und im Berichtszeitraum, z. B. „in den letzten 7 Tagen“) und - wenn der Drucker es meldet - wie viele Seiten der Toner noch reicht.
- Die Mail ist **neutral**: kein Link, kein Programmname - nur dein Absendername, Betreff (`{kw}`, `{datum}`), Einleitung, die Geräte und dein Gruß.
- „Vorschau“, „Test an mich“ und „Jetzt senden“ direkt in der Liste; mit dem Schalter in der Spalte *Aktiv* schaltest du einen Bericht ein oder aus, ohne ihn zu öffnen.

## Benutzer und Rechte

- **Rollen**: *Administrator* (alles), *Bearbeiter* (scannen, übernehmen, pflegen, Monitore), *Nur lesen*. Bearbeiter scannen nur private Netze (10.x, 172.16-31.x, 192.168.x, 100.64-127.x) und die Subnetze der Standorte; öffentliche Adressen nur Administratoren. Monitor-Ziele von Nicht-Administratoren: nie der WhatsOnMyNet-Rechner selbst (127.x, ::1) oder 169.254.x; sonst alles, auch Internet-Adressen - mit Standort-Beschränkung private Adressen nur in den Subnetzen der eigenen Standorte. SNMP-Monitore (sie schicken die gespeicherten SNMP-Zugänge) nur an private Netze und Standort-Subnetze. Geräte-Adressen von Nicht-Administratoren folgen der SNMP-Regel (Drucker, Switches und NAS werden mit den hinterlegten Zugängen abgefragt). Hostnamen in solchen Monitoren werden bei jeder Prüfung neu aufgelöst und geprüft; zeigt ein Name später auf eine verbotene Adresse (DNS-Rebinding), meldet der Monitor „Zieladresse nicht erlaubt“.
- **Standorte**: Bearbeiter und Leser lassen sich auf Standorte beschränken - sie sehen und ändern dann nur deren Geräte, Scans und Monitore.
- **Active Directory**: Anmeldung mit dem Windows-Konto, siehe nächster Abschnitt.
- **Zwei-Faktor-Anmeldung** (*Mein Konto*): QR-Code mit einer Authenticator-App scannen, Code zusammen mit dem aktuellen Passwort bestätigen (andere Anmeldungen des Kontos werden dabei abgemeldet), Wiederherstellungscodes aufbewahren. Für Administratoren lässt sie sich unter *Einstellungen → Benutzer* (Abschnitt *Anmeldung*) verpflichtend machen.

## Anmeldung mit Active Directory

Mitarbeitende melden sich mit ihrem Windows-Konto an. Welche Rolle sie bekommen, steuern AD-Gruppen. Lokale Konten funktionieren weiter; bei gleichem Namen hat das lokale Konto Vorrang, so bleibt der lokale Admin der Notfallzugang.

### Schritt 1: Im AD vorbereiten (einmalig)

1. Ein **Dienstkonto** anlegen, z. B. `svc-womn`. Es braucht keine besonderen Rechte, ein normales Domänenkonto mit Passwort genügt.
2. Bis zu drei **Gruppen** anlegen, z. B. `WOMN-Admins`, `WOMN-Bearbeiter` und `WOMN-Lesen`, und die Mitarbeitenden hineinlegen. Gruppen in Gruppen werden berücksichtigt.

### Schritt 2: In WhatsOnMyNet eintragen

1. *Einstellungen → Active Directory*.
2. **Server**: Name des Domänencontrollers so, wie er im Zertifikat steht, z. B. `dc01.firma.local`. Verschlüsselung **LDAPS** (Port 636) oder **StartTLS** (Port 389). Ohne Verschlüsselung geht es nicht.
3. **Zertifikat**: Vertrauen auf *Abgerufenes Zertifikat* lassen und **Zertifikat vom DC abrufen** klicken. Den Fingerabdruck mit dem Zertifikat auf dem DC vergleichen (`certlm.msc` → *Eigene Zertifikate* → Zertifikat öffnen → *Details* → *Fingerabdruck*) und bestätigen. Fehlt die Stamm-CA, holt WhatsOnMyNet sie selbst (über die AIA-Adresse im Zertifikat oder nach dem Bestätigen aus dem AD).
4. **Verzeichnis**: Basis-DN leer lassen, der Test findet ihn. Dienstkonto eintragen, z. B. `svc-womn@firma.local`, dazu sein Passwort.
5. **Gruppen**: einfach die Gruppennamen eintragen, z. B. `WOMN-Admins`. Wer in mehreren Gruppen ist, bekommt die höchste Rolle; wer in keiner ist, kommt nicht herein.
6. **Verbindung testen**, am besten mit dem eigenen Benutzernamen. Jeder Schritt bekommt ✓ oder ✗ mit dem Grund: Verbindung, Dienstkonto, Basis-DN, Gruppen, Benutzer, Rolle und auf Wunsch das Passwort.
7. Wenn alles ✓ ist: *Anmeldung über Active Directory erlauben* anhaken und **Speichern**.

### Wenn etwas nicht klappt

- **„Das Zertifikat des DC ist nicht vertrauenswürdig“**: *Zertifikat vom DC abrufen* und bestätigen.
- **„Der Name im Zertifikat passt nicht“**: Beim Domänencontroller den Namen aus dem Zertifikat eintragen (der Abruf zeigt ihn an). Nur wenn du den DC über die IP-Adresse ansprichst: *Servernamen im Zertifikat prüfen* abschalten.
- **„Dienstkonto: Anmeldung abgelehnt“**: Name oder Passwort des Dienstkontos falsch, oder das Konto ist gesperrt.
- **„Gruppe nicht gefunden“**: Schreibweise der Gruppe im AD prüfen.
- **„Keine Rolle“**: Der Benutzer ist in keiner der eingetragenen Gruppen.

## Scan-Agent für Außenstellen

Für eine Außenstelle läuft dort ein zweiter Container als Scan-Agent. Unter *Einstellungen → Scan-Agenten* einen Agenten für den Standort anlegen; die angezeigte `.env` neben die `docker-compose.agent.yml` aus dem Release legen und `docker compose -f docker-compose.agent.yml up -d` starten. Der Agent öffnet keinen Port, holt sich Aufträge über HTTPS und meldet nur Adressen seines Standorts.

**SNMP-Zugangsdaten des Agenten:** Beim Anlegen oder Bearbeiten wählen, was der Agent zum Abfragen per SNMP bekommt: *Keine (nur „public“)* – so startet ein neuer Agent –, *Eigene für diesen Agenten* (Communities und SNMPv3-Benutzer nur für seinen Standort, verschlüsselt gespeichert und nur an ihn gegeben) oder *Alle dieses Servers*. Agenten aus Versionen vor 0.57 stehen auf *Alle dieses Servers*, damit ihre Scans weiterlaufen; die Liste markiert sie. Besser auf *Eigene* umstellen: Wer an den Rechner der Außenstelle kommt, hat sonst die SNMP-Zugänge aller Standorte.

## Ausfallsicherung: Master und Standby

![Ausfallsicherung: Standby](img/failover-de.png)

Ein zweites WhatsOnMyNet (anderer Rechner, am besten anderer Host oder anderer Raum) steht bereit und übernimmt, wenn das erste ausfällt.

**Einrichten (einmalig):**

1. Am ersten System (**Master**): *Einstellungen → Ausfallsicherung → Zum Master machen*. Es erscheint ein **Kopplungscode** (`WOMN1-…`). Er wird nur jetzt angezeigt und gibt vollen Zugriff - wie ein Passwort behandeln.
2. Am zweiten System (frisch installiert oder vorhandenes): *Einstellungen → Ausfallsicherung → Dieses System als Standby*. Adresse des Masters (z. B. `10.0.10.5` oder `womn1.firma.local:8743`) und den Code eintragen, auf Wunsch die Zeit bis zur Übernahme (Standard 10 Minuten, 3 bis 240) - **Koppeln**.

Beim Koppeln übernimmt der Standby **alle Daten des Masters** (Geräte, Monitore, Benutzer, Kanäle, Einstellungen) und auch dessen Schlüssel (`data/secret.key`), damit er gespeicherte Passwörter lesen kann. Sein bisheriger Schlüssel bleibt als `secret.key.before-standby` liegen. Ist am Standby `WOMN_SECRET` gesetzt, muss es denselben Wert haben wie am Master. Beide Systeme brauchen dieselbe Version.

**Im Betrieb:**

- Der **Master** arbeitet wie immer und muss nichts tun.
- Der **Standby** fragt jede Minute beim Master nach und holt alle 5 Minuten dessen Daten. Er prüft nichts, scannt nichts und alarmiert nicht.
- **Der Standby weiß alles, was der Master weiß** - auch die Empfangs-Einstellungen (Syslog, TCP, TLS, Traps, welche Ereignis-IDs genommen werden, gespeicherte Suchen, Ereignisregeln) und die **Meldungen der Geräte**: Neue Meldungen holt er jede Minute nach - schonend, höchstens 8 Sekunden Arbeit pro Minute; ab dem Koppeln auch die älteren, bei einem großen Bestand dauert das eine Weile (die Seite zeigt, wie viel noch offen ist). Ändert sich am Master eine Empfangs-Einstellung, öffnet oder schließt der Standby seine Ports gleich mit, nicht erst nach einem Neustart. Wird er Master, läuft der Empfang also genau so weiter. Schicken Geräte ihre Meldungen an beide (empfohlen, sonst fehlt während einer Übernahme, was nur an den Master geht), steht jede Meldung trotzdem nur einmal da. Die Ports (`WOMN_SYSLOG_PORT` usw.) stehen in der `docker-compose.yml` jedes Systems - beim Standby gleich wie beim Master setzen. Oben steht ein Hinweis; ändern lässt sich dort nichts (bitte am Master).
- Die Verbindung läuft über HTTPS, der Standby prüft dabei den Fingerabdruck des Master-Zertifikats aus dem Code. Bleibt der Schlüssel des Zertifikats bei einer Erneuerung gleich (beim selbstsignierten immer), muss man nichts tun. Ein neues Zertifikat mit neuem Schlüssel wird am Master erst vorbereitet; der Standby lernt den Schlüssel bei seiner nächsten Frage und übernimmt ihn beim Wechsel. Wurde ohne Vorbereitung gewechselt: am Master einen neuen Code erzeugen und neu koppeln.

**Auf dem Standby lässt sich nichts verstellen** - weder Kanäle, E-Mail-Adressen und Webhooks noch Einstellungen, Benutzer, Monitore oder Geräte, auch nicht, während er für den Master überwacht: Seine Daten kommen ja vom Master und würden beim nächsten Abgleich überschrieben. Die Seiten zeigen nur an. Erlaubt sind nur die Steuerung unter *Ausfallsicherung* (entkoppeln, zum Master machen, Wartezeit), Hell/Dunkel und Sprache im eigenen Konto sowie das **eigene HTTPS-Zertifikat** unter *Einstellungen → HTTPS*: Jeder Server hat ein eigenes für seinen Namen, es liegt in seinem Datenordner und wird nie vom Master übernommen. Die Kopplung bleibt dabei bestehen - der Standby prüft den Schlüssel des Masters, nicht umgekehrt.

**Wenn der Master ausfällt:** Antwortet er länger als die eingestellte Zeit nicht, **übernimmt der Standby**. Er prüft und alarmiert dann selbst und meldet an alle Standard-Kanäle: „Ausfallsicherung: Der Master … ist seit 10 Min. nicht erreichbar - dieses System hat die Überwachung übernommen.“ Für eine längere Wartung am Master stellst du die Zeit vorher am Standby hoch.

**Rechner-Skripte und Scan-Agenten bei einem Ausfall:** Der Master nennt ihnen in jeder Antwort auch Adresse und Schlüssel des Standbys; sie merken sich beides (Windows: `womn-host-servers.txt` neben dem Skript, Linux: `servers` im Cache-Ordner, Scan-Agent: in seiner Zustandsdatei). Erreichen sie den Master nicht, senden sie an den Standby - der nimmt ihre Meldungen an, sobald er übernommen hat (vorher antwortet er „nicht zuständig“, dann wird der Master weiter versucht). Wer gerade zuständig ist, nennt sich in seiner Antwort zuerst; kommt der Master wieder, schickt der Standby sie zurück. Unter welcher Adresse die Skripte den Standby erreichen, steht am Master unter *Ausfallsicherung*: Es ist `WOMN_BASE_URL` des Standbys oder - ohne - die Adresse, unter der er den Master fragt, mit seinem HTTPS-Port. Stimmt sie nicht (z. B. hinter NAT), am Standby `WOMN_BASE_URL` setzen. Das gilt ab Skriptversion 0.64 (Rechner-Skripte holen sie sich per Selbst-Update; Hyper-V-/libvirt-Skripte einmal neu erzeugen). Syslog-Meldungen und SNMP-Traps schicken die Geräte selbst nur an die Adresse, die dort eingetragen ist.

**Kein Fehlalarm nach Start oder Übernahme:** Das Schweigen von Rechner-Skripten (15 Minuten) und Hyper-V-/libvirt-Skripten (30 Minuten) zählt frühestens ab dem Moment, in dem dieser Server zu überwachen begonnen hat - so meldet ein Master, der eine Weile aus war, oder ein Standby, der gerade übernommen hat, nicht sofort alle Rechner als „keine Meldung“.

**Wenn der Master wiederkommt:** Sobald er antwortet, ist der Standby wieder still („… ist wieder da“). Vorher **gibt er dem Master zurück, was er in der Zeit gemessen hat**: die Prüfungen, die Stundenwerte (Verfügbarkeit, Antwortzeiten, Sensorwerte) und die Alarme. So hat der Verlauf des Masters keine Lücke, und man sieht dort, an welchem Tag was war. Danach holt sich der Standby wie gewohnt die Daten des Masters. **Einstellungen gehen nie zurück** - nur Messwerte und Alarme, Einstellungen immer nur vom Master zum Standby. Hat der Master einen Monitor in der Zeit selbst geprüft (er war gar nicht weg, nur der Standby war abgeschnitten), behält er dafür seine eigenen Werte; ebenso, wenn er einen Monitor inzwischen geändert oder gelöscht hat. Jeder Teil wird nur einmal übernommen, auch wenn die Verbindung zwischendurch abreißt. Am Standby steht unter *Übernahmen*, was zurückgegeben wurde, am Master unter *Vom Standby zurückgegeben*. Übernahmen aus älteren Versionen geben ihre Alarme nach dem Update ebenfalls zurück (die Messwerte hatte der Standby damals schon durch die Daten des Masters ersetzt). Auch die **Meldungen der Geräte** (Syslog, Traps), die in der Zeit am Standby ankamen, gehen an den Master - doppelte nicht.

**Beide immer auf derselben Version:** Master und Standby gleich aktualisieren - nur dann arbeitet der Standby im Notfall genauso, und nur bei gleicher Datenbankversion kann er die Daten des Masters übernehmen. Der Standby passt darauf auf: Laufen die beiden eine halbe Stunde lang mit unterschiedlichen Versionen (eins nach dem anderen zu aktualisieren ist also kein Problem), schickt er eine Erinnerung an die Standard-Kanäle - z. B. „Der Master … läuft mit Version 0.39.0, dieses System (Standby) mit 0.38.0. Bitte diesen Standby auf 0.39.0 aktualisieren.“ Bleibt es so, kommt sie alle 7 Tage wieder; kann der Standby die Daten wegen der Datenbankversion nicht mehr übernehmen, sofort und dann täglich, als dringende Meldung. Sind beide wieder gleich, meldet er das einmal. Unter *Ausfallsicherung* steht der Unterschied auf beiden Seiten, auf dem Standby auch in der Leiste oben.

**Wenn der Master nicht wiederkommt:** Am Standby **Zum Master machen**. Er ist dann dauerhaft Master und zeigt einen neuen Kopplungscode. Rechner-Skripte und Scan-Agenten senden ab dann an ihn - neu verteilen muss man sie nicht. Kommt der alte Master doch wieder hoch, erfährt er das beim ersten Kontakt und hört auf zu alarmieren. Dort dann am besten als Standby an den neuen Master koppeln.

**Auflösen:** *Kopplung lösen* auf der jeweiligen Seite. Am Master: Der Standby übernimmt nicht mehr und bleibt still, bis dort entschieden wird. Am Standby: Er arbeitet danach allein (läuft der Master noch, kommen Alarme doppelt). Ein neuer Kopplungscode am Master trennt den bisherigen Standby ebenfalls.

## Sicherung und Updates

- Einmal am Tag sichert WhatsOnMyNet die Datenbank komprimiert nach `data/backups/` (`whatsonmynet-….sqlite.gz`, das erste Mal eine Stunde nach dem Start); vor jedem Update der Datenbank zusätzlich. Aufbewahrt werden standardmäßig die 10 neuesten (Sicherungen mit *Jetzt sichern* zählen mit), von den Kopien vor Updates und vor dem Einspielen ebenso je die 10 neuesten. Die Anzahl stellst du unter *Einstellungen → Sicherung → Aufbewahrung* ein (1 - 90); beim Speichern werden überzählige gleich gelöscht, die ältesten zuerst. Ältere unkomprimierte Sicherungen werden einmal komprimiert.
- *Einstellungen → Sicherung*: Sicherung herunterladen, jetzt sichern, einzelne Sicherungen löschen (Papierkorb in der Liste, mit Rückfrage), Sicherung einspielen - `.sqlite` oder `.sqlite.gz` (der aktuelle Stand wird vorher gesichert, dann startet das Programm neu). Schlüssel (Agenten, Rechner-Skripte, Hyper-V/KVM, /metrics), die geheimen Links der Statusseiten, Kennwörter, Zwei-Faktor-Anmeldung, Rollen und Standort-Beschränkungen der Benutzer sowie Standort und SNMP-Auswahl der Agenten bleiben dabei auf dem heutigen Stand (ein seither herabgestufter Benutzer bekommt seine alten Rechte nicht zurück; wer nur auf Standorte beschränkt ist, die es in der Sicherung nicht gibt, wird deaktiviert); seither gelöschte Schlüssel kommen nicht zurück, seither gelöschte Konten nur deaktiviert. Zum Öffnen von Hand: `gunzip -k whatsonmynet-….sqlite.gz`.
- **Bewahre `data/secret.key` (bzw. `WOMN_SECRET`) mit auf** - ohne ihn sind gespeicherte Passwörter in einer Sicherung unlesbar, und in eine neue Installation lässt sie sich nicht einspielen. Er ist in den Sicherungen nicht enthalten: Sichere den ganzen Ordner `data` mit (z. B. über die Sicherung des Servers) oder lege den Schlüssel einmal getrennt ab, etwa im Passwortmanager.
- Updates: in Dockhand/Watchtower oder `docker compose pull && docker compose up -d`. Einmal im Monat erscheint ein Sicherheits-Update mit neuen Paketen.

**Was ist neu?** Ein Klick auf die Versionsnummer unten links im Menü zeigt *Über WhatsOnMyNet*: die Änderungen der letzten Versionen, den Link zum Quellcode, die Website und einen Kaffee-Link. Den Kaffee-Link gibt es auch direkt unten im Menü. Das geht für alle Benutzer, nicht nur für Administratoren.

**Gibt es eine neue Version?** Wer seinen Container nicht von selbst aktualisieren lässt, sieht unter *Einstellungen → Über → Updates* nach: **Jetzt nach Updates sehen** fragt GitHub nach der Nummer der neuesten Version. Gibt es eine neuere, steht dort, was sie bringt, ein Link zu allen Neuigkeiten und der Befehl zum Aktualisieren (`docker compose pull && docker compose up -d`, im Ordner mit der `docker-compose.yml`). Daten und Einstellungen bleiben dabei erhalten.

![Nach Updates sehen](img/update-de.png)

- Von sich aus fragt WhatsOnMyNet **nicht** - erst mit dem Knopf oder mit *Einmal am Tag nachsehen*. Dann steht eine neue Version unten links im Menü („0.52.0 ist da“, nur für Administratoren); ein Klick führt zu den Einzelheiten.
- *Neue Version melden* schickt einmal je Version eine Nachricht an die gewählten Kanäle (ohne Auswahl an die Standard-Kanäle).
- Gefragt wird nur `api.github.com` (Port 443), und es wird nichts mitgeschickt - keine Kennung, keine Statistik. Installiert wird nichts von selbst.
- Klappt das Nachsehen nicht, steht dort warum (kein Internet, ein Proxy bricht TLS auf …); die zuletzt gefundene Version bleibt stehen. Die monatlichen Sicherheits-Updates (`…-s1`) zählen nicht als neue Version - die holen Dockhand, Watchtower oder derselbe Befehl.
- Auf einem Standby der Ausfallsicherung steht, was der Master gefunden hat; nachgesehen wird nur auf dem aktiven System. Master und Standby sollten immer dieselbe Version haben.
- Nennt eine veränderte Fassung über `WOMN_SOURCE_URL` keine GitHub-Seite als Quellcode, sieht sie nicht nach Updates.

## Verschlüsselung: was wie gespeichert wird

Für alle, die es genau wissen wollen.

| Was | Verfahren |
|---|---|
| Zugangsdaten für andere Systeme (SMTP, AD-Dienstkonto, SNMP-Communities und SNMPv3-Passwörter, Proxmox, Controller, Cloud, Datenbanken, Netzlaufwerke, FRITZ!Box-Benutzer, Benachrichtigungskanäle) | **AES-256-GCM**, je Wert ein eigener zufälliger 96-Bit-Startwert (IV). GCM erkennt jede Veränderung: Ein manipulierter Wert lässt sich nicht mehr entschlüsseln. |
| Geheimnis der Zwei-Faktor-Anmeldung | ebenfalls AES-256-GCM |
| Passwörter lokaler Benutzer | nicht verschlüsselt, sondern gehasht: **scrypt** (N = 16384, r = 8, p = 1, 128 Bit zufälliges Salt je Passwort, 512 Bit Ergebnis). Sie lassen sich nicht zurückrechnen. |
| Passwörter von Active-Directory-Benutzern | werden nicht gespeichert |
| Sitzungen, Wiederherstellungscodes und die Schlüssel von Rechner-Skripten, Scan-Agenten, Hyper-V/KVM und der API | lange Zufallswerte, gespeichert nur als SHA-256-Hash |
| Verbindungen (HTTPS der Oberfläche, Syslog über TLS, SMTP, LDAP über TLS) | mindestens **TLS 1.2** |

**Der Schlüssel:** 256 Bit, beim ersten Start zufällig erzeugt, in `data/secret.key` (nur für den Dienst lesbar). Alternativ `WOMN_SECRET` als Umgebungsvariable: Daraus wird der Schlüssel per SHA-256 abgeleitet - nimm dafür einen langen Zufallswert, z. B. aus `openssl rand -base64 32`, kein ausgedachtes Passwort.

**Was das schützt - und was nicht:** Wer nur die Datenbank oder eine Sicherung aus `data/backups/` in die Hand bekommt, kann die Zugangsdaten nicht lesen; der Schlüssel ist in den Sicherungen absichtlich nicht enthalten. Wer den ganzen Ordner `data` kopieren kann oder root auf dem Server ist, kann sie entschlüsseln - das gilt für jeden Dienst, der ohne Passworteingabe startet. Nicht verschlüsselt sind das Inventar, die Messwerte, die Meldungen und die geheimen Links der Statusseiten; auch der private Schlüssel des HTTPS-Zertifikats liegt als Datei im Ordner `data/tls`. Wer auch das schützen will, verschlüsselt den Datenträger des Servers (z. B. LUKS) und die Server-Sicherung.

## Datenschutz und Freigabe

WhatsOnMyNet speichert auch Daten, die zu Personen gehören. In einer Firma, Behörde oder einem Verein gehört dafür ein Eintrag ins Verzeichnis von Verarbeitungstätigkeiten (Art. 30 DSGVO). Das Blatt dazu liegt fertig unter *Einstellungen → Datenschutz* (nur Administratoren): Fristen, Empfänger und Schutzmaßnahmen trägt das Programm nach deinen Einstellungen ein, du ergänzt den Rest und druckst es aus. **Das ist keine Rechtsberatung.** Die Hinweise beziehen sich auf die DSGVO und Deutschland.

**Was gespeichert wird und wie lange:**

| Daten | Dauer |
|---|---|
| Konten in WhatsOnMyNet: Benutzername, Name, E-Mail, Rolle, letzte Anmeldung | bis das Konto gelöscht wird; Sitzungen (mit IP-Adresse) höchstens 7 Tage |
| Protokoll der Änderungen und der Anmeldungen über Active Directory | keine automatische Löschung |
| Geräte: Name, IP- und MAC-Adresse, Standort, verantwortliche Person, Verlauf | bis das Gerät gelöscht wird; nur im Scan gesehene Geräte 365 Tage |
| Meldungen der Geräte und Windows-Ereignisse, je nach Meldung mit Kontonamen | einstellbar, voreingestellt 30 Tage und höchstens 2 GB |
| Messwerte der Überwachung | einzelne Prüfungen 7 Tage, Stundenwerte und Störungen 400 Tage |
| Programmprotokoll | 30 Tage |
| Tägliche Sicherungen (ohne die Meldungen) | einstellbar, voreingestellt die 10 neuesten |

**Vor dem Einsatz beteiligen:** die Leitung (schriftliche Freigabe), den Datenschutzbeauftragten und, wenn es ihn gibt, den Betriebsrat oder Personalrat. Der Betriebsrat bestimmt mit, sobald Technik Verhalten oder Leistung überwachen kann (§ 87 Abs. 1 Nr. 6 BetrVG), auch wenn das niemand vorhat. Die Beschäftigten müssen wissen, was gespeichert wird (Art. 13 DSGVO).

**Weniger speichern:** Von den Windows-Anmeldungen reichen meist die fehlgeschlagenen (4625). Erfolgreiche (4624) zeigen, wer wann gearbeitet hat. Auswahl und Dauer stehen unter *Meldungen → Empfang einstellen*. Danach das Blatt neu ausdrucken.

## Fehlerbehebung

- **Oberfläche nicht erreichbar**: Firewall des Hosts für den HTTPS-Port öffnen. Mit Host-Netzwerk zeigt Docker/Dockhand keine Port-Zuordnung - das ist richtig so.
- **Keine Drucker-/Switch-Daten**: SNMP am Gerät einschalten, Community unter *Einstellungen → Scan* prüfen, auf der Geräteseite „Jetzt abfragen“.
- **Ausgesperrt**: `docker compose exec whatsonmynet womn-admin reset <benutzer>` setzt ein neues Passwort, macht das Konto wieder zum Administrator und schaltet die Zwei-Faktor-Anmeldung aus. `womn-admin create <benutzer>` legt einen neuen Administrator an.
- **Netzlaufwerk meldet „protocol not supported“**: Das Gerät kann nur das alte SMB1 - das wird aus Sicherheitsgründen nicht verwendet. SMB2/3 am Gerät einschalten (bei Synology: *Dateidienste → SMB → Erweitert*).
- **Diagnosepaket**: *Einstellungen → Diagnose* erstellt ein ZIP mit Protokoll (wird 30 Tage aufbewahrt), Warnungen und Fehlern, Monitoren und Sensoren samt Prüfungen, Geräten mit den Werten, die ihre Sensoren sehen, Hypervisoren, Cloud, Veeam und Microsoft 365, den Meldungen der Geräte (Empfänger, Platz, Formate von NXLog, Ereignisregeln mit Versand), Scans, Einstellungen und den Änderungen seit der ältesten Version im Zeitraum - für die letzten 1 bis 30 Tage oder seit dem letzten Update. Das Paket wird in kleinen Schritten gebaut, der Server antwortet in der Zeit weiter; es dauert gleich lang, egal wie viele Meldungen gespeichert sind (Zahlen aus den Stundenzählern, Formate und Quellen aus den neuesten 50 000 Meldungen). Standardmäßig anonymisiert: Namen und Adressen werden zu Platzhaltern (GERAET-001, 10.99.0.7 …), die in jedem Paket gleich bleiben und sich dort nachschlagen lassen. Kennwörter, Schlüssel und Communities sind nie enthalten; verschickt wird nichts.
- **Rechner-Skript lässt sich nicht neu einrichten („Zugriff verweigert“ auf `C:\ProgramData\WhatsOnMyNet\womn-host.ps1`)**: Einrichtungen vor Version 0.33.2 haben beim erneuten Einrichten der alten Kopie alle Rechte genommen. Ein Skript ab 0.33.2 repariert das selbst. Klappt es trotzdem nicht, einmal als SYSTEM oder Administrator `icacls C:\ProgramData\WhatsOnMyNet\* /reset` ausführen und das Skript erneut verteilen.
- **Protokoll**: *Einstellungen → Protokoll* zeigt, wer was geändert hat; technische Meldungen stehen im Container-Log.
