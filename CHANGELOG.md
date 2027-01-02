# Neuigkeiten

Was sich in WhatsOnMyNet geändert hat - dieselben Texte wie im Programm unter *Über WhatsOnMyNet* (Klick auf die Versionsnummer unten links). English: [CHANGELOG.en.md](CHANGELOG.en.md)

<!-- generated from public/js/changelog.js by tools/changelog.mjs - do not edit here -->

## Nächste Version (noch nicht veröffentlicht)

- Ereignisregeln: Die Regel „FRITZ!Box: abgelehnte Anmeldung“ meldete Windows-Ereignisse, in denen die Quelle fehlt und das Wort „Logon“ steht. Regeln, die eine Quelle oder ein Protokoll, aber keine Ereignisnummer verlangen, treffen solche Meldungen nicht mehr
- Webseiten: Die Regel „viele abgelehnte Zugriffe“ meldet nur noch, wenn eine Adresse immer wieder dieselbe Seite aufruft, also jemand Passwörter probiert. Scanner, die viele verschiedene Adressen je einmal abfragen, lösen sie nicht mehr aus. Vorhandene Regeln werden umgestellt, wenn ihr Ausdruck unverändert ist
- Webseiten: neue fertige Regel „geheime Datei ausgeliefert“ - meldet, wenn eine .env oder ein .git-Ordner wirklich herausgegeben wurde. Im Handbuch steht, wie der Proxy solche Aufrufe von vornherein abweist
- Ereignisregeln: „Gesammelt“ gilt jetzt auch für Regeln, die erst ab mehreren Treffern melden. „Suche nach Lücken“ ist neu auf eine Nachricht am Tag voreingestellt

## 0.74.0 - 2027-01-01

- Ereignisregeln: Die Liste zeigt bei jeder Regel, ab wie vielen Treffern sie meldet - so, wie es gerade eingestellt ist. Die Zahlen stehen deshalb nicht mehr im Namen der fertigen Regeln; vorhandene Regeln mit unverändertem Namen werden umbenannt, auch im Betreff ihrer Nachrichten
- Ereignisregeln: Fertige Regeln sind nach System geordnet, in der Auswahl und in der Liste - Windows, Linux und NAS, Webseiten und Reverse Proxy, FRITZ!Box, Switches und USV

## 0.73.0 - 2026-12-31

- FRITZ!Box mit Benutzer: Portfreigaben aus dem Internet stehen am Gerät, und eine neue oder geänderte wird gemeldet - auch eine, die ein Gerät selbst geöffnet hat. Vorhandene gelten beim ersten Auslesen als bekannt. Reine IPv6-Freigaben nennt die FRITZ!Box dabei nicht
- FRITZ!Box mit Benutzer: WhatsOnMyNet warnt, wenn die Oberfläche der Box aus dem Internet erreichbar ist, und übernimmt ihr Ereignisprotokoll in die Meldungen, z. B. abgelehnte Anmeldungen
- Geräte: SNMP-Zugang und FRITZ!Box-Benutzer stehen jetzt gemeinsam unter „Bearbeiten“ im Bereich Zugangsdaten
- OPNsense (ab 26.1) und pfSense: Portfreigaben mit Schnittstelle, Ziel und Quelle, neue und geänderte werden gemeldet. Dafür braucht der Benutzer ein Recht mehr, es steht in der Anleitung der Verbindung
- Meldungen: fertige Regeln für Webseiten hinter einem Reverse Proxy (Nginx Proxy Manager, nginx, Traefik, Caddy, Apache, HAProxy) - viele Anmeldeversuche (Nextcloud, WordPress, Vaultwarden, Proxmox und andere), viele abgelehnte Zugriffe, Suche nach Lücken wie .env oder wp-login.php, viele Serverfehler. Regeln können dafür je Schlüssel zählen, z. B. je Besucheradresse. Einrichtung im Handbuch
- Meldungen: fertige Regel für fehlgeschlagene Anmeldungen am NAS (Synology, QNAP, TrueNAS, Unraid, openmediavault), gezählt je Adresse
- Ereignisregeln: Fertige Regeln lassen sich in der Liste nicht mehr versehentlich löschen und mit einem Klick auf die ursprünglichen Bedingungen zurücksetzen

## 0.72.0 - 2026-12-31

- Benachrichtigungen: neuer Kanal „Synology Chat“ - Alarme auf der eigenen Synology und per Chat-App auf dem Handy, ohne fremden Chat-Dienst. Webhook-Adresse einfügen genügt; ein selbst ausgestelltes Zertifikat oder eins der eigenen CA wird beim Speichern gemerkt

## 0.71.0 - 2026-12-31

- Meldungen: Warnung, wenn ein Rechner läuft, aber keine Meldungen mehr schickt - etwa weil NXLog abgestürzt ist oder jemand die Protokollierung ausgeschaltet hat. Beachtet werden nur Absender, die sonst regelmäßig melden; mehrere kommen in einer Nachricht. Abschaltbar unter Meldungen → Empfang einstellen und je Absender

## 0.70.0 - 2026-12-26

- FRITZ!Box, Liste der angemeldeten Geräte: Repeater und andere Geräte mit mehreren MAC-Adressen werden jetzt im Inventar erkannt. Die zweite Adresse steht am Gerät unter „Weitere MAC-Adressen“. Stimmt nur die IP-Adresse überein, steht das als Hinweis dabei

## 0.69.0 - 2026-12-26

- FRITZ!Box mit eigenem Benutzer (freiwillig): Auf der Geräteseite hinterlegst du unter Internetleitung einen Benutzer der FRITZ!Box. Dann kommen Störabstand und Dämpfung der DSL-Leitung, FRITZ!OS-Updates und die Liste der angemeldeten Geräte dazu, mit Verweis ins Inventar. Geräte ohne Hostnamen bekommen den aus der FRITZ!Box. Nur lesend, das Kennwort liegt verschlüsselt, die Verbindung ist verschlüsselt und an diese Box gebunden

## 0.68.0 - 2026-12-26

- FRITZ!Box: Auf der Geräteseite lässt sich die Internetleitung überwachen. WhatsOnMyNet liest jede Minute über UPnP, ob die Verbindung steht und seit wann, das Tempo der Leitung, den Verkehr und die öffentliche IP-Adresse - ohne Passwort und nur lesend. Sensoren für „Internetverbindung“ und „Tempo Download“ entstehen gleich mit, weitere (Upload, Auslastung, öffentliche IP bleibt gleich) legst du nach Bedarf an
- Handbuch: Der Abschnitt „Datenschutz und Freigabe“ ist kürzer und zeigt in einer Tabelle, welche Daten gespeichert werden und wie lange

## 0.67.0 - 2026-12-23

- Eigener SNMP-Zugang für ein einzelnes Gerät: Im Inventar unter Mehr → SNMP-Zugang trägst du eine Community oder einen SNMPv3-Benutzer ein, die nur für dieses Gerät gelten - für Netze, in denen jedes Gerät eigene Zugangsdaten hat. Mit Test vor dem Speichern, verschlüsselt gespeichert; ohne Eintrag gelten wie bisher die Zugänge aus Einstellungen → Scan
- Neu unter Einstellungen → Datenschutz: ein fertiges Blatt für das Verzeichnis von Verarbeitungstätigkeiten (DSGVO). Gespeicherte Daten, Fristen, Empfänger und Schutzmaßnahmen trägt WhatsOnMyNet aus den Einstellungen selbst ein, den Rest ergänzt du und druckst es aus, mit Zeilen für die Unterschriften. Im Handbuch steht dazu, wer vor dem Einsatz zu beteiligen ist (keine Rechtsberatung)
- Handbuch: Empfehlungen, wie SNMP mit wenig Aufwand sicher wird - etwa nur die Adressen von WhatsOnMyNet zulassen (Master und Standby). Neuer Abschnitt Verschlüsselung: welche Daten mit welchem Verfahren gespeichert werden
- Wartung: neueste Pakete des Basis-Images (Alpine) - jede Version baut jetzt auf dem neuesten Basis-Image ihrer Node-Linie, wie die Sicherheitsupdates

## 0.66.1 - 2026-12-17

- Wartung: Bibliotheken aktualisiert, darunter helmet 9 (setzt die Sicherheits-Header der Oberfläche - sie bleiben gleich)

## 0.66.0 - 2026-12-15

- Windows-Ereignisse, die ein Rechner noch einmal schickt (NXLog nach einem Absturz oder Ausschalten des Rechners), werden erkannt: Sie stehen unter Meldungen mit dem Hinweis „nachgeschickt“ und ihrer eigenen Zeit und lösen keine Regel und keine Überwachung mehr aus. Bisher sahen tagealte Fehlanmeldungen wie neue aus und konnten eine Regel wie „10 in 10 Minuten“ auslösen
- Anmeldefehler: Kontonamen mit Leerzeichen (etwa ein am Anmeldebildschirm eingetippter voller Name) werden ganz gezeigt, nicht nur das erste Wort; der Unterstatus aus dem deutschen Windows („Unterstatus::“) wird gelesen - statt „Anmeldung fehlgeschlagen“ steht wieder „falsches Kennwort“ oder „Benutzer unbekannt“ da

## 0.65.0 - 2026-12-13

- Meldungen bei großen Mengen (Lasttest mit 3,6, 20 und 50 Millionen Meldungen): Der Suchindex ist jetzt in Teile geteilt, einen je Tag. Alte Meldungen nehmen ihre Wörter nicht mehr einzeln aus dem Index, ihr Teil verschwindet als Ganzes, sobald seine Meldungen weg sind. Bisher musste der Index danach seine Reste zusammenführen und hielt den Server dabei an: bei 20 Millionen bis zu 3,5 Sekunden, jetzt höchstens 0,15. Der Index von vor dem Update bleibt der erste Teil, bis seine Meldungen weg sind - nichts wird neu aufgebaut
- Auch die Liste der Treffer und die Zahlen im Kopf der Meldungsseite werden in einem Hintergrund-Thread ermittelt - bei 20 Millionen hielt ein häufiges Suchwort den Server bisher fast eine halbe Sekunde an. Eine neue Suche bricht die noch laufende Zeitleiste der alten ab
- Aufräumen alter Meldungen: Das Übertragen in die Datenbankdatei (Checkpoint) übernimmt ein eigener Thread, Platz und leere Zählungen werden in kleinen Stücken freigegeben. Ein Aufräumschritt hielt den Server bei 20 Millionen bisher bis zu 3,7 Sekunden an, jetzt bis zu 0,22 (50 Millionen: 0,48 statt 4,5)
- Handbuch und README: Systemanforderungen (Prozessor, RAM, Platz) je Menge gespeicherter Meldungen, mit Messwerten
- Diagnosepaket: Teile des Suchindex und ob die Threads für Suche und Checkpoints laufen

## 0.64.2 - 2026-12-13

- Meldungen: Die Suche nach einem häufigen Wort oder einer häufigen Ereignis-ID (z. B. netlogon, 4624) hielt den ganzen Server an, bis die Zeitleiste über der Liste gezählt war - bei vielen Meldungen mehrere Sekunden, in denen keine Seite antwortete („Der Server antwortet nicht“). Die Zeitleiste wird jetzt in einem eigenen Hintergrund-Thread gezählt; der Server bleibt ansprechbar, die Liste erscheint sofort, die Zeitleiste folgt

## 0.64.1 - 2026-12-10

- Sicherheitsupdates ohne Wartezeit: Findet der tägliche Scan im veröffentlichten Image eine schwere Lücke, für die es eine Korrektur gibt, erscheint das Sicherheitsupdate jetzt am selben Tag - nicht erst am Patchday
- Das Sicherheitsupdate am Patchday lief seit 0.64.0 nicht durch: Zwei Tests scheiterten am veröffentlichten Stand (ein Linux-Test suchte auf dem Build-Rechner echte Paket-Updates und brauchte zu lange). Behoben - ab dieser Version laufen die Sicherheitsupdates wieder

## 0.64.0 - 2026-12-08

- Ausfallsicherung: Rechner-Skripte, Hyper-V-/libvirt-Skripte und Scan-Agenten kennen jetzt auch den Standby (Adresse und Schlüssel nennt ihnen der Master). Ist der Master nicht erreichbar, senden sie an den Standby, sobald er übernommen hat - bisher meldete er nach 15 Minuten jeden Rechner als „keine Meldung“. Wird der Standby zum Master gemacht, muss nichts neu verteilt werden. Am Master zeigt Einstellungen → Ausfallsicherung, unter welcher Adresse sie den Standby erreichen
- Nach dem Start oder einer Übernahme zählt das Schweigen von Rechner-Skripten und Hyper-V-/libvirt-Skripten erst ab dann - bisher meldete ein Server, der länger aus war, sofort alle Rechner als „keine Meldung“

## 0.63.0 - 2026-12-08

- HTTPS-Zertifikat wechseln, ohne Skripte neu zu verteilen: Hat das neue Zertifikat einen anderen Schlüssel, wird es erst vorbereitet. WhatsOnMyNet teilt den neuen Schlüssel vorab allen mit, die dem jetzigen vertrauen - Rechner-Skripte, Hyper-V-/libvirt-Skripte, Scan-Agenten und dem Standby. Einstellungen → HTTPS zeigt, wer ihn schon kennt; dann wechselst du per Klick. Bisher hörten sie nach einem Wechsel ohne Hinweis auf zu senden
- Neue Rechner-Skripte vertrauen immer dem Schlüssel des Zertifikats, auch bei einem hochgeladenen - auf Linux muss keine eigene Zertifizierungsstelle mehr installiert werden. Windows-Skripte vertrauen bei einem hochgeladenen Zertifikat zusätzlich wie bisher allem, was Windows vertraut (z. B. die Firmen-CA per Gruppenrichtlinie). Ältere Skripte bekommen das mit ihrem Selbst-Update
- Scan-Agenten und Hyper-V-Skripte arbeiten weiter, wenn sich das selbstsignierte Zertifikat mit demselben Schlüssel erneuert (z. B. nach einer neuen IP-Adresse des Servers) - bisher brachen sie dann ab. Hyper-V-Skripte: gilt für neu erzeugte
- Beim Wechsel des Zertifikats wird jetzt auch ein selbstsigniertes aufgehoben (*.bak im Ordner tls), nicht nur ein hochgeladenes

## 0.62.3 - 2026-12-07

- Ausfallsicherung: Auf dem Standby lässt sich jetzt sein eigenes HTTPS-Zertifikat setzen (Einstellungen → HTTPS) - bisher war die Seite dort gesperrt. Jeder Server braucht eines für seinen eigenen Namen; es wird nie vom Master übernommen, die Kopplung bleibt bestehen

## 0.62.2 - 2026-12-05

- Sicherheit: Eine Prüfung „Telefonanlage (SIP)“ über UDP an eine Broadcast-Adresse oder ein nicht erreichbares Netz beendete das ganze Programm (und nach jedem Neustart wieder) - jetzt ist sie einfach gestört, mit dem Grund
- Sicherheit: Die Datenbank-Prüfung MariaDB/MySQL prüft mit eingeschalteter Zertifikatsprüfung jetzt auch den Namen im Zertifikat, bevor sie sich anmeldet - bisher reichte ein gültiges Zertifikat für einen anderen Namen
- Sicherheit: Eine Sicherung einspielen bringt erneuerte Schlüssel von Hyper-V/KVM-Hosts, erneuerte Links von Statusseiten und den früheren Standort eines Scan-Agenten nicht mehr zurück (gibt es seinen heutigen Standort in der Sicherung nicht, bleibt er ausgeschaltet)
- Konten: Kennwort und Zwei-Faktor-Anmeldung des eigenen Kontos ändert ein Administrator nur noch unter „Mein Konto“ (mit seinem Kennwort), wie alle anderen auch - nicht mehr über die Benutzerliste
- Ein Absturz genau beim Schreiben des Zertifikats konnte eine leere Schlüsseldatei hinterlassen, mit der HTTPS danach nicht mehr ging - solche Reste werden jetzt nicht mehr übernommen
- Geräte zusammenführen löscht keine Prüfung eines anderen Geräts mehr, die zufällig dieselbe Adresse prüft, und nimmt die Anbindungen (Hypervisor, Firewall …) des zusammengeführten Eintrags mit
- Ein versehentlich gelöschtes Gerät lässt sich aus dem letzten Scan gleich wieder übernehmen; ein gelöschter Server zeigt seine Hardware nicht mehr bei einem neuen Gerät
- Port-Auslastung: Nach einer einzelnen ausgefallenen Abfrage zeigte der NAS-Port einmal die doppelte Last (Fehlalarm „Auslastung ≥ 80 %“) - jetzt gibt es dann einmal keinen Wert
- Bedienung: Auf Standorte beschränkte Konten bekommen beim Gerät keinen Standort „Keiner“ mehr angeboten und auf der Scan-Seite einen klaren Hinweis, wenn ihre Standorte noch keine Subnetze haben; neue Konten sehen die Einführung „Was ist wo“ nicht mehr; Einzahl („1 Monitor gestört“), Texte und Übersetzungen verbessert

## 0.62.1 - 2026-12-03

- Protokoll: Das Entfernen alter Meldungen steht höchstens einmal pro Stunde im Protokoll, mit der Zahl seit dem letzten Eintrag - bisher alle 10 Minuten, und während der Speicherplatz an die Festplatte zurückging sogar jede Sekunde. Ein großes Aufräumen (kürzere Aufbewahrung, kleinere Grenze) steht weiter sofort drin

## 0.62.0 - 2026-12-03

- Neue Prüfung „Telefonanlage (SIP)“: fragt Anlage, Trunk oder Telefon mit SIP OPTIONS über UDP, TCP oder TLS - ohne Anmeldung, es klingelt nichts. Zeigt, dass der SIP-Dienst wirklich antwortet, nicht nur dass Port 5060 offen ist; über UDP wird bei Verlust wiederholt, mit TLS auch das Zertifikat überwacht
- Neue Prüfung „Bildgebung (DICOM)“: Verbindung und C-ECHO („DICOM-Ping“) zu PACS, Röntgen- und Ultraschallgeräten, mit AE-Titel des Geräts und eigenem AE-Titel. Lehnt das Gerät ab, steht der Grund in der Meldung (z. B. eigener AE-Titel dort unbekannt); es werden keine Bilder oder Patientendaten abgefragt
- Neu: Firewalls OPNsense und pfSense anbinden (Hinzufügen → Netzwerk und Firewall). Gelesen wird nur mit GET: Internetleitungen mit Zustand, Latenz und Verlust, VPN-Tunnel (IPsec, WireGuard, OpenVPN) und bei OPNsense anstehende Firmware-Updates - je als Sensor mit Alarm. pfSense braucht das Paket pfSense-pkg-RESTAPI v2; Pre-Shared Keys werden nie gelesen oder gespeichert
- Inventar: Die Kachel „Netzwerk-Controller“ heißt jetzt „Netzwerk und Firewall“
- Veeam Backup & Replication 13: WhatsOnMyNet fragt die REST-API jetzt in ihrer aktuellen Fassung 1.3 ab (die bisher genutzte 1.1 ist in Veeam 13 abgekündigt); Veeam 12 wird weiter in Fassung 1.1 gelesen - das erkennt WhatsOnMyNet von selbst und versucht nach einem Update von Veeam einmal am Tag die neue Fassung. Die Seite des Veeam-Servers zeigt die Fassung und, bei Veeam 13, ob Windows oder Linux

## 0.61.1 - 2026-12-03

- Server-Hardware: HPE iLO 7 (ab Firmware 1.18) zeigt wieder Netzteile, Lüfter und Verbrauch - iLO 7 meldet die Netzteile nur noch unter „PowerSubsystem“, WhatsOnMyNet las dort bisher nur, wenn der ältere Teil „Power“ ganz fehlte. Jetzt wird je Angabe auf den neueren Teil zurückgegriffen, auch für die Leistung des Netzteils und den Verbrauch des ganzen Servers. Ältere Firmware wird gelesen wie bisher
- Microsoft Teams: Workflow-Adressen auf logic.azure.com hat Microsoft am 30.11.2025 abgeschaltet. Eine solche Adresse wird beim Einrichten mit einem klaren Hinweis abgelehnt, und schlägt das Senden über einen bestehenden Kanal mit alter Adresse fehl, sagt die Meldung, was zu tun ist (neue Adresse des Workflows kopieren, sie enthält powerplatform.com)
- Neue fertige Ereignisregel: App Control for Business (Nachfolger von AppLocker) hat ein Programm blockiert (3077, CodeIntegrity)
- Azure: Ausgelöste Warnungen von Azure Monitor werden mit der neueren Schnittstelle gelesen; wo sie noch fehlt, mit der bisherigen

## 0.61.0 - 2026-11-30

- Neu: Knopf „Hinzufügen“ oben im Menü - er fragt „Was möchtest du hinzufügen?“ und bietet alles auf einer Karte an: Netzwerk scannen, Gerät von Hand, Prüfung, Messwert, die vier Arten von Anbindungen, Rechner melden lassen und Meldungen empfangen. Jede Wahl öffnet den passenden Dialog an seiner Stelle; angeboten wird nur, was das eigene Konto darf
- Inventar: oben große Kacheln für Geräte, Virtualisierung und Sicherung, Netzwerk-Controller, Server-Hardware sowie Cloud und Dienste - jede mit ihrer Anzahl und rot, wie viele davon Probleme haben (wie die Filter „Mit Problemen“ und „Probleme“ der Listen). Ein Klick zeigt die Liste dazu
- Kurze Einführung: Nach dem Update zeigt WhatsOnMyNet einmal in vier Schritten, wo nach dem Umbau was steht (Weiter, Zurück, Überspringen). Wer sie gesehen oder übersprungen hat, bekommt sie nicht wieder; unter Hilfe lässt sie sich erneut zeigen

## 0.60.1 - 2026-11-29

- Überwachung: Die Liste passt wieder ins Fenster - lange Namen und Adressen brechen um, die Leiste der letzten Prüfungen zeigt in schmaleren Fenstern nur die neuesten, darunter tritt die Spalte „Zertifikat“ zurück. Vorher wurde rechts abgeschnitten und es gab einen Rollbalken
- Überwachung: Wer „Nach Gruppe“ gewählt hatte, behält die Ansicht auch nach dem Update auf 0.60; ohne eigene Wahl startet die Liste nach Gruppe, sobald es Gruppen gibt, sonst nach Gerät

## 0.60.0 - 2026-11-29

- Aufgeräumt: alles geht jetzt vom Gerät aus. Das Menü hat statt 13 nur noch 8 Einträge, weil zusammensteht, was zusammengehört. Keine Daten gehen verloren - Geräte, Monitore, Sensoren und Anbindungen bleiben, wie sie sind; nur ihr Platz hat sich geändert
- Neue Seite „Überwachung“: Monitore und Sensoren in einer Liste, nach Gerät - was gestört ist, steht oben. Die Filter „Erreichbarkeit“ und „Messwerte“ zeigen das eine oder das andere („Messwerte“ ist die frühere Seite „Sensoren“). Was zu keinem Gerät gehört (eine Webseite draußen), steht unter „Ohne Gerät“; „Nach Zustand“ und „Nach Gruppe“ gibt es weiter
- Inventar → Anbindungen: Virtualisierung, Netzwerk-Controller, Server-Hardware und Cloud sind jetzt eine Liste im Inventar. Jede Anbindung gehört zu dem Gerät, das sie liest - beim Update ordnet WhatsOnMyNet sie über ihre Adresse zu (der Management-Chip dem Server über MAC oder Seriennummer). Passt keins, bleibt sie ohne Gerät in der Liste; „Gerät zuordnen“ wählt es von Hand. Cloud-Konten und Microsoft 365 sind Dienste ohne Gerät
- Geräteseite: neuer Reiter „Anbindungen“ mit dem Hypervisor (Knoten, VMs, Speicher), dem Management-Chip oder dem Controller des Geräts, und „Anbinden“ direkt am Gerät. Der Reiter „Überwachung“ zeigt jetzt auch die Werte, die über die Anbindung kommen (CPU und Speicher eines Proxmox-Knotens). Ein Access Point oder Switch zeigt „Verwaltet von …“ mit seinem Controller
- Alte Adressen und Lesezeichen (/monitoring/sensors, /virtualization, /controllers, /hardware, /cloud) führen von selbst an die neue Stelle; die Suche (Strg K) führt eine Anbindung zur Seite ihres Geräts. Das Handbuch erklärt den neuen Aufbau im Kapitel „So ist WhatsOnMyNet aufgebaut“

## 0.59.5 - 2026-11-28

- Windows-Ereignisse: Das Feld „Konto“ ist jetzt auch bei Fluent Bit und bei NXLog in der lesbaren Form aus dem Handbuch gefüllt – bei Anmeldefehlern, Kontosperrungen und Änderungen an Konten (4625, 4740, 4767, 4771, 4776, 4720–4726, 4738) mit dem betroffenen Konto aus dem Meldungstext. Vorher stand es dort nur, wenn der Agent das Konto als eigenes Feld schickte (NXLog mit JSON). Gilt für neue Meldungen

## 0.59.4 - 2026-11-28

- Diagnosepaket: Fehlermeldungen behalten die Namen der Programmteile („at EventEmitter.emit …“) – die Anonymisierung machte sie zu Platzhaltern (HOST-028), der Fehler war so nicht nachzuvollziehen. Rechnernamen werden weiter ersetzt
- Ausfallsicherung: Bricht der Standby das Holen der Daten ab (etwa weil er gerade für ein Update neu startet), steht das als Hinweis im Protokoll statt als Fehler mit Stacktrace – er holt sie einfach in der nächsten Runde
- Protokoll im Diagnosepaket: Die erste Zeile eines Starts („WhatsOnMyNet … starting“) steht bei der neuen Version, nicht mehr bei der vorigen

## 0.59.3 - 2026-11-28

- Diagnosepaket hielt den Server an: Bei Millionen Meldungen brauchte es Minuten am Stück, die Oberfläche meldete „Server nicht erreichbar“ (nachgestellt mit 3,9 Mio. Meldungen: 532 s). Jetzt in kleinen Schritten, der Server antwortet weiter, und gleich schnell egal wie viele Meldungen gespeichert sind (gemessen: 4,7 s, längste Pause 0,4 s – auch mit 6,4 Mio.). Die Anonymisierung ist 50-mal schneller bei gleichem Ergebnis; Zahlen zu Meldungen kommen aus den Stundenzählern, Formate und Quellen aus den neuesten 50 000 (im Paket als „sample“ vermerkt)
- Aufräumen der Meldungen (alle 10 Minuten, wenn die Datei voll ist) in kleinen Stücken mit Pausen – vorher bis zu 17 s Stillstand bei einer großen Datei, jetzt höchstens etwa 0,25 s. Freier Platz geht in Stücken an die Platte zurück; im Protokoll eine Zeile je Aufräumen statt einer je Stück
- Suchindex der Meldungen fügt seine Teile in kleinen eigenen Schritten zusammen statt mitten im Schreiben (bei Millionen Meldungen bis über 1 s Stillstand)
- „Was belegt den Platz?“ (Rauschen) und die Zahlen der Meldungen: schnell auch direkt nach einem Update, wenn noch Millionen Meldungen nicht gezählt sind (gemessen mit 4 Mio. ungezählten: 0,2 s statt 5,8 s). Die Liste mit einem Filter, den keine neue Meldung trifft, sucht in Abschnitten und bietet „Ältere laden“ an, statt die ganze Datei am Stück zu lesen

## 0.59.2 - 2026-11-27

- Erster Klick nach einem Update oder Neustart so schnell wie jeder andere: WhatsOnMyNet liest einige Sekunden nach dem Start im Hintergrund vor, was Übersicht, Monitoring, Sensoren, Inventar und Meldungen zuerst brauchen – nur lesend und in kleinen Schritten, ohne den Server aufzuhalten (gemessen: erste Monitor-Liste 217 → 66 ms, Übersicht 157 → 46 ms, Meldungen 134 → 10 ms; auf langsamen Platten mehr)

## 0.59.1 - 2026-11-27

- Schneller mit vielen Geräten: Übersicht, Geräteseite, Monitoring und Sensoren lesen nicht mehr bei jedem Aufruf alle Rechner-Meldungen ganz (gemessen mit 1 500 Geräten, 1 000 Rechnern, 400 Monitoren: Übersicht 320 → 46 ms, Geräteseite 460 → 19 ms, Sensoren 370 → 16 ms, Monitor-Liste 380 → 60 ms). Was die Seiten davon brauchen, steht in einer kleinen Tabelle für sich
- Keine Denkpausen mehr im Hintergrund: Die Abfrage der Virtualisierung, das tägliche Aufräumen alter Prüfungen und der Aufbau des Suchindex für Meldungen halten den Server nicht mehr spürbar an (vorher bis zu einer Sekunde, in der keine Seite antwortete)
- Monitoring-Seite: Das Zeichnen der Prüf-Balken hielt den Browser bei vielen Monitoren bei jeder Aktualisierung bis zu zwei Sekunden an – jetzt ein Zehntel davon

## 0.59.0 - 2026-11-27

- Rechner-Skripte aktualisieren sich selbst (ab Werk an, abschaltbar unter Einstellungen → Rechner-Skripte): Gibt es eine neue Version, holt jeder Windows- und Linux-Rechner sie mit seiner nächsten Meldung – von derselben Adresse, mit seinem Schlüssel und derselben Zertifikatsprüfung, nur über HTTPS und mit passendem Fingerabdruck (SHA-256). Einmal nötig: Skripte vor 0.59 ein letztes Mal verteilen. Die Übersicht meldet Rechner mit älterem Skript, die Einstellungen listen sie mit dem Grund. Hyper-V- und KVM-Skripte aktualisieren sich nicht selbst
- Ein Skript je Betriebssystem: „Per Skript überwachen“ auf der Geräteseite bietet das gemeinsame Skript an – dieselbe Datei für alle Rechner. Ein eigenes Skript für ein einzelnes Gerät gibt es nur noch als Ausnahme (z. B. Notebook an wechselnden Dockingstationen); vorhandene laufen weiter
- Hardware getauscht: Meldet sich ein Rechner mit neuer Hardware unter altem Namen, bietet „Unbekannte Rechner“ einen Knopf, der ihn dem Gerät zuordnet – MAC-Adresse und Seriennummer werden durch die gemeldeten ersetzt (die alten stehen im Verlauf). Auf dem Rechner ist nichts zu tun

## 0.58.0 - 2026-11-27

- Netzwerk-Ports überwachen – je Gerät einschaltbar, standardmäßig aus: NAS, Router und Firewall per SNMP (IF-MIB, jeder Hersteller), Rechner über das Rechner-Skript (ab Skript-Version 0.58, einmal neu verteilen). Neue Sensoren für alle Ports, auch an Switches: Geschwindigkeit gesunken (z. B. 100 statt 1000 Mbit/s) und neue Fehler seit der letzten Abfrage

## 0.57.2 - 2026-11-25

- Sicherung: Die Texte sagen jetzt, was passiert – gesichert wird alle 24 Stunden (das erste Mal eine Stunde nach dem Start), nicht „jede Nacht“; Sicherungen mit „Jetzt sichern“ zählen bei der Aufbewahrung mit
- Mehrfachauswahl in Inventar und Monitoring: Ist etwas angekreuzt, wählt ein Klick in die Zeile sie aus, statt das Gerät oder den Monitor zu öffnen – geöffnet wird dann über den Namen. Auch die Zelle um das Kästchen herum wählt aus, und die Auswahl bleibt beim Öffnen und Zurückgehen erhalten

## 0.57.1 - 2026-11-25

- Monitoring nach Gruppe: Gruppenzeilen sind dezent eingefärbt und haben links einen Balken (rot, wenn etwas gestört ist); ihre Monitore stehen deutlich eingerückt darunter

## 0.57.0 - 2026-11-24

- Scan-Agenten: Je Agent wählbar, welche SNMP-Zugangsdaten er bekommt – keine (nur „public“), eigene nur für seinen Standort (verschlüsselt gespeichert) oder alle dieses Servers. Neue Agenten starten ohne; bestehende behalten vorerst alle und sind in der Liste markiert – am besten auf eigene umstellen
- Monitore von Nicht-Administratoren: Hostnamen werden bei jeder Prüfung neu aufgelöst und geprüft, und die Prüfung geht genau an die geprüfte Adresse – zeigt ein Name später auf den WhatsOnMyNet-Rechner oder ein fremdes Netz (DNS-Rebinding), meldet der Monitor „Zieladresse nicht erlaubt“. Auch die Web-Adresse eines Geräts folgt dieser Regel, und automatisch angelegte Monitore gehen nie an den WhatsOnMyNet-Rechner selbst
- Wiederherstellen einer Sicherung: Auch Rollen und Standort-Beschränkungen der Benutzer und die SNMP-Auswahl der Agenten bleiben auf dem heutigen Stand – ein seither herabgestufter Benutzer bekommt seine alten Rechte nicht zurück
- Ereignis-Regeln: Reguläre Ausdrücke laufen in einem eigenen Thread mit festem Zeitlimit – auch ein Ausdruck, der sich trotz aller Prüfungen verrennt, kann den Server nicht mehr anhalten; die Regel wird ausgeschaltet und zeigt den Grund

## 0.56.2 - 2026-11-24

- Code-Audit – Sicherheit: Benutzer mit Standort-Einschränkung sehen und ändern über Scan-Zuordnung, Monitore, Wartungsfenster, Übersicht und Suche nichts mehr aus anderen Standorten; Monitore und Geräte-Adressen von Nicht-Administratoren zeigen nie auf den WhatsOnMyNet-Rechner selbst oder 169.254.x, bei Standort-Einschränkung private Adressen nur in den eigenen Subnetzen; SNMP-Monitore und Geräte-Adressen von Nicht-Administratoren nur an private Netze und Standort-Subnetze, denn dorthin gehen die hinterlegten SNMP-Zugänge
- Code-Audit – Anmeldung: Zwei-Faktor einschalten fragt nach dem Kennwort und meldet andere Sitzungen ab; „Administratoren brauchen Zwei-Faktor“ gilt auch für die Ausfallsicherung; nach einer Kennwort-Änderung am Master endet die Sitzung auch auf dem Standby; eine Wiederherstellung bringt widerrufene Agent-, Rechner- und /metrics-Schlüssel, alte Kennwörter und gelöschte Benutzer nicht zurück
- Code-Audit – Rechner-Skript mit gemeinsamem Schlüssel: Meldungen landen nur noch bei einem Gerät, dessen MAC sie nennen, und ändern nie Seriennummer, Modell oder MAC (ein Notebook an der Dockingstation braucht ein eigenes Skript)
- Code-Audit – Meldungen: Ereignis-Regeln mit „Von“ treffen Adressen genau (10.0.0.1 nicht mehr 10.0.0.10), auch die gemeldete Adresse eines Weiterleiters, und Bereiche wie 10.0.0.0/24; gefährliche reguläre Ausdrücke werden beim Speichern abgelehnt; Monitore auf Meldungen erkennen Groß/Klein auch bei Umlauten; TLS-Syslog lässt sich nicht mehr durch offene Verbindungen blockieren; IPv6 in WOMN_BIND funktioniert auch für UDP; Zeitraum-Suche auf dem Standby findet alle Meldungen
- Code-Audit – Daten: Gelöschte Monitore verschwinden von Statusseiten (vorher konnte ein neuer Monitor ihren Platz auf der öffentlichen Seite bekommen), die Seite lässt sich wieder speichern; von Hand eingegebene Hostnamen bleiben auch bei früher per Formular angelegten und zusammengeführten Geräten erhalten; „Neue Geräte überwachen“ legt für einen ZFS-Pool nur noch einen Sensor an; umbenannte Plugins gelten nicht mehr als veraltet; das Diagnosepaket blendet auch Tokens in Adressen aus
- Code-Audit – HTTPS: Ein hochgeladenes Zertifikat wird nie mehr ohne Sicherung ersetzt (auch wenn der Schlüssel fehlt oder ein Hochladen unterbrochen wurde); HSTS nur für Namen, die das Zertifikat enthält
- Code-Audit – Oberfläche: Übersicht zählt noch nicht geprüfte Monitore nicht als „in Ordnung“, Rückfragen vor dem Löschen gespeicherter Suchen und unbekannter Rechner, Handbuch-Links aus der Suche führen zum richtigen Abschnitt, Dialoge und Zertifikatsseite passen aufs Handy

## 0.56.1 - 2026-11-23

- Englische Oberfläche: Die Beispielwerte unter Einstellungen → Active Directory (Gruppen, Testkonto), in der Fehlersuche und bei Plugins sind jetzt auch englisch

## 0.56.0 - 2026-11-22

- Plugins für das Rechner-Skript: Unter Einstellungen → Plugins schreibst du eigene kleine Skripte (PowerShell oder sh) – für alle Rechner, für Schlagwörter, Standorte oder einzelne Geräte –, lädst sie herunter und legst sie in den Plugin-Ordner. Zeilen wie „Backup-Alter: 26 h“ werden Werte mit eigener Alarmgrenze. Ein Rechner führt nur genau die freigegebene Datei aus (Version und Fingerabdruck kommen über die gesicherte Verbindung): veränderte, veraltete oder fremde Plugins laufen nicht. Liste und Geräteseite zeigen, wo ein Plugin läuft, fehlt oder veraltet ist. Dafür das Rechner-Skript einmal neu ausrollen (Windows 0.56.0)
- Rechner-Skript 0.56.0 (Windows und Linux) – einmal neu ausrollen: Plugins laufen auf Wunsch seltener (alle 10 Minuten bis einmal am Tag, dazwischen bleibt das letzte Ergebnis), alle Plugins eines Laufs haben zusammen höchstens 3 Minuten, unter Linux startet kein zweiter Lauf, solange der vorige arbeitet, und auch das Linux-Skript meldet jetzt seine Version – die Geräteseite markiert ein älteres als „veraltet“
- SNMP: Fehlt einem Gerät eine Tabelle (z. B. ein NAS ohne Synology- oder QNAP-Werte), endet die Abfrage sofort – vorher wartete WhatsOnMyNet bis zum Zeitlimit und fragte manche Geräte dabei immer wieder dasselbe

## 0.55.0 - 2026-11-22

- SNMPv3: Unter Einstellungen → Scan lassen sich bis zu fünf SNMPv3-Benutzer hinterlegen – mit Authentifizierung (SHA, MD5) und Verschlüsselung (AES, DES), Passwörter verschlüsselt und nie im Browser. WhatsOnMyNet probiert erst die Communities, dann die Benutzer, und merkt sich je Gerät, was passt. Gilt für Scan, Drucker, Switches, NAS, USV, Router und SNMP-Sensoren; „Zugang testen“ zeigt, welcher Zugang an einem Gerät antwortet

## 0.54.0 - 2026-11-21

- Suche über alles: Strg K (⌘K), „/“ oder „Suchen …“ oben im Menü findet von jeder Seite Geräte (auch per IP, MAC oder Seriennummer), Monitore und Sensoren mit Zustand, Standorte, Hypervisoren, Benutzer, die Seiten, die Bereiche der Einstellungen und Kapitel im Handbuch – jeder nur, was er sehen darf
- Erste Schritte: Auf einer neuen Installation zeigt die Übersicht Administratoren eine Liste – Standort anlegen, scannen, Geräte übernehmen, Kanal einrichten, ersten Monitor anlegen, Zwei-Faktor-Anmeldung. Was erledigt ist, hakt WhatsOnMyNet selbst ab; danach verschwindet die Liste
- Kleinigkeiten an der Oberfläche: Wartungsfenster und Statusseiten tragen ihren eigenen Titel, „Mehr“-Menüs zeigen einen Pfeil, Reiter brechen auf dem Handy um statt abgeschnitten zu werden, Kapitel im Handbuch werden beim Öffnen kurz hervorgehoben

## 0.53.1 - 2026-11-21

- Virtualisierung, Server-Hardware, Netzwerk-Controller und Cloud: Fehlermeldungen der Verbindungen stehen jetzt auf Deutsch (z. B. „seit über 15 Minuten keine Daten vom Host-Skript - läuft die geplante Aufgabe?“ statt englischem Text)

## 0.53.0 - 2026-11-21

- Virtualisierung und Skript zusammen: Läuft auf einem Proxmox-Knoten oder in einer VM bzw. einem Container das Skript, steht unter Virtualisierung gleich dabei, was einen Blick braucht – offene Updates, Neustart nötig, ausgefallene Dienste, volle Laufwerke, Festplatten und Speicherpools. „Alles aus dem Skript“ klappt die ganze Systemansicht auf, VMs mit Skript führen per Klick ins Inventar, und die Übersicht zeigt das Wichtigste mit Namen (auch im Filter „Probleme“)

## 0.52.0 - 2026-11-20

- Nach Updates sehen: Unter Einstellungen → Über zeigt „Jetzt nach Updates sehen“, ob es eine neuere Version gibt – mit dem, was sie bringt, und dem Befehl zum Aktualisieren. Auf Wunsch einmal am Tag, dann mit Hinweis unten links im Menü und einer Nachricht an einen Kanal. Aus, bis du es einschaltest; gefragt wird nur GitHub nach der Versionsnummer, ohne etwas mitzuschicken, und installiert wird nichts von selbst

## 0.51.0 - 2026-11-19

- Wartungsfenster sichtbar: Ein Monitor im Wartungsfenster zeigt „Wartung bis morgen 10:00 · Backup-Nacht“, die Geräteseite oben einen Hinweis, das Inventar dasselbe statt „Monitor gestört“ oder „fehlt“. Solche Geräte zählen nicht als Problem und auf der Übersicht nicht als fehlend; dort stehen sie still unter Monitoring. Unter Wartungsfenster ist das gerade laufende markiert

## 0.50.1 - 2026-11-18

- Ausfallsicherung: Das Nachholen der Meldungen am Standby belastete die CPU stark (jede Meldung wurde einzeln auf Doppelte geprüft). Jetzt geht die Prüfung je Zeitabschnitt in einem Durchgang - in einem Netz mit vielen Meldungen pro Sekunde etwa fünfmal schneller - und das Nachholen nimmt sich höchstens 8 Sekunden pro Minute. Ein großer Bestand braucht so etwas länger, die Seite zeigt, wie viel noch offen ist

## 0.50.0 - 2026-11-18

- Ausfallsicherung: Der Standby weiß jetzt alles, was der Master weiß - auch die Meldungen der Geräte (Syslog, Traps, Windows-Ereignisse) holt er jede Minute nach, doppelte (Geräte schicken an beide) stehen nur einmal da. Ändert sich am Master eine Empfangs-Einstellung (Syslog an/aus, Ereignis-IDs), folgt der Standby sofort statt erst nach einem Neustart. Meldungen, die während einer Übernahme nur am Standby ankamen, gehen danach an den Master

## 0.49.0 - 2026-11-18

- Ausfallsicherung: Kommt der Master wieder, gibt ihm der Standby zurück, was er in der Zwischenzeit gemessen hat - Prüfungen, Stundenwerte (Verfügbarkeit, Antwortzeiten, Sensorwerte) und Alarme. Der Verlauf des Masters hat so keine Lücke. Einstellungen gehen weiter nur vom Master zum Standby. Hat der Master einen Monitor selbst geprüft (nur der Standby war abgeschnitten), behält er seine Werte. Alarme früherer Übernahmen gehen nach dem Update ebenfalls zurück
- Einstellungen: Jeder Bereich beginnt mit einem kurzen Hinweis in einfachen Worten, wozu er da ist, mit Link ins Handbuch

## 0.48.0 - 2026-11-18

- Meldungen suchen: Unter dem Suchfeld stehen Beispiele zum Anklicken. „Ereignis 1002“ (auch „Event 1002“, „ID 1002“, „id:1002“) findet nur dieses Windows-Ereignis statt nichts. Findet die Suche nach einer Ereignis-ID nichts, steht da warum: nicht gespeichert, zuletzt am … (mit „Ganzen Zeitraum zeigen“) oder nie angekommen

## 0.47.0 - 2026-11-18

- Monitoring nach Gruppe wie in Uptime Kuma: Jede Gruppe ist eine eigene Zeile mit Zustand, einem Balken für alle Mitglieder (rot, wo eines gestört war), Verfügbarkeit und „2 von 6 gestört“, die Mitglieder stehen eingerückt darunter. Ein Gruppen-Monitor ist diese Zeile selbst statt eines weiteren Eintrags. Sobald es eine eigene Gruppe gibt, öffnet die Liste nach Gruppe - die Wahl über der Liste bleibt

## 0.46.0 - 2026-11-18

- Statusseiten ohne Anmeldung (wie in Uptime Kuma): Monitoring → Statusseiten. Du wählst Gruppen und Monitore und unter welchem Namen sie erscheinen; die Seite zeigt Zustand, die letzten 90 Tage und die Verfügbarkeit, dazu auf Wunsch einen Hinweis - nie Adressen oder Fehlertexte. Zugang über einen geheimen Link oder eine eigene Adresse, auf Wunsch nur aus bestimmten Netzen. Ohne Statusseite ist ohne Anmeldung nichts zu sehen

## 0.45.1 - 2026-11-18

- Drucker: Toner ohne Füllstand („vorhanden“) sieht nicht mehr voll aus - auf der Geräteseite ein gestreifter Balken in seiner Farbe, im Bericht ein heller. Meldet der Drucker selbst „wenig“ oder „leer“ (z. B. Lexmark bei Cyan und Magenta), steht das dort samt „bitte nachbestellen“, es kommt eine Meldung und ein Sensor schlägt an
- Drucker-Bericht: Fixiereinheit, Transfereinheit und Trommel in Blau wie auf der Geräteseite statt in Grau, das wie leer aussah

## 0.45.0 - 2026-11-18

- Gruppen für Monitore und Sensoren (wie in Uptime Kuma): eigene Gruppe im Formular oder für mehrere auf einmal, sonst gilt der Standort des Geräts. Neue Ansicht „Nach Gruppe“ mit Zusammenfassung je Gruppe; Gruppen mit einer Störung stehen oben und bleiben aufgeklappt
- Gruppen-Alarm: neue Monitor-Art „Gruppe“ – gestört, wenn ein Mitglied gestört ist oder erst, wenn alle gestört sind; mit eigenen Kanälen, Eskalation und Wartungsfenstern. So kommt für eine Gruppe ein Alarm statt einer pro Monitor
- Wartungsfenster: Monitore einer Gruppe lassen sich mit einem Haken zusammen wählen
- Rechner-Skript entfernt: Meldet sich das Skript eines Rechners einen Tag lang nicht, wird der Rechner für neue Sensoren nicht mehr angeboten. Seine Seite fragt, ob es entfernt wurde - mit „Skript neu erzeugen“ und „Skript-Daten entfernen“; danach steht dort wieder „Per Skript überwachen“. Bestehende Sensoren bleiben und melden danach „Skript-Daten entfernt“, bis du sie löschst. Wird das Skript eines einzelnen Rechners unter Einstellungen gelöscht, geht seine letzte Meldung gleich mit

## 0.44.0 - 2026-11-17

- Nach Absender: Jeder Absender zeigt, wie er schickt - UDP, TCP, TLS oder Trap; „auch UDP“, wenn er heute noch über UDP geschickt hat. Der Schnellfilter „Noch per UDP“ zeigt die Geräte, die man auf TCP umstellen kann (dort geht bei einer Flut nichts verloren). Bestehende Absender bekommen das Kennzeichen mit ihrer nächsten Meldung

## 0.43.1 - 2026-11-17

- Was belegt den Platz?: Schon ausgeschlossene Ereignisse stehen nicht mehr oben, sondern zugeklappt am Ende - mit dem Tag, an dem ihre älteren Meldungen weg sind. Oben steht, wie viel der Menge pro Tag nur noch solche Altlast ist; die Liste zeigt dafür die 30 größten, bei denen man noch etwas tun kann
- Was belegt den Platz?: Der Knopf „Nicht speichern“ war bei schmalerem Fenster rechts abgeschnitten - das Fenster ist breiter, die Spalten passen
- Lasttest: zeigt nur noch seine Tabelle, ohne Protokollzeilen dazwischen

## 0.43.0 - 2026-11-17

- Meldungen für große Netze: Neue Meldungen werden gesammelt geschrieben - ein Vielfaches schneller (auf einem kleinen Server mit SSD über 10.000 pro Sekunde). Der Schutz vor Flut nimmt jetzt 100 statt 20 pro Sekunde je Absender und 3.000 statt 300 insgesamt (änderbar mit WOMN_MESSAGES_PER_SECOND); über TCP und TLS geht dabei nichts mehr verloren - der Absender wartet kurz, statt dass Meldungen verworfen werden. Verworfene (UDP) stehen oben auf der Seite
- Nach Absender: seitenweise (100, dann „Weitere 100 anzeigen“), mit Schnellfiltern samt Anzahl - Fehler, Warnungen, still seit 24 Stunden, mit eigenem Filter -, Gerätetyp aus dem Inventar und Reihenfolge (neueste Meldung, meiste Meldungen, Name)
- Was belegt den Platz?: „von … Rechnern“ ist genau gezählt, auch bei Tausenden (vorher aus den neuesten 500 Meldungen geschätzt); unter den 15 größten Absendern steht, was alle übrigen zusammen belegen, und mit Geräten im Inventar die Verteilung nach Gerätetyp
- Lasttest: docker compose exec whatsonmynet womn-admin loadtest misst auf der eigenen Hardware, wie viele Meldungen pro Sekunde der Server schafft, und sagt, was das in Rechnern und Platz heißt (eigene Testdatei, wird danach gelöscht)

## 0.42.1 - 2026-11-17

- Handbuch: vollständige NXLog-Konfiguration als Beispiel, die Quelle und Protokoll mitschickt (damit greifen Ausschlüsse wie 1@Ntfs); Fluent Bit als zweiter kostenloser Agent mit fertiger Konfiguration, geprüft auf echtem Windows Server; Hinweise zu Winlogbeat und zur Windows-Ereignisweiterleitung
- Meldungen: Windows-Ereignisse von Fluent Bit (JSON) werden mit Schwere erkannt - die Stufe als Zahl und „Überwachung fehlgeschlagen“ aus den Schlüsselwörtern
- Windows-Skripte: Das Fenster zum Herunterladen nennt den Registry-Eintrag für Softwareverteilung und Inventar (HKLM\SOFTWARE\WhatsOnMyNet, Wert HostScript bzw. HyperVScript, aktuelle Version); das Handbuch zeigt ihn als Tabelle mit Abfrage und Erkennungsregel für Intune/SCCM
- Windows-Ereignisse aus NXLog (lesbare Form): Quellen mit mehr als 48 Zeichen (z. B. Microsoft-Windows-TerminalServices-LocalSessionManager) und Quellen mit Leerzeichen und Prozessnummer (Microsoft-Windows-Windows Defender[3120]) wurden nicht erkannt - Nummer, Quelle und Protokoll fehlten, und die Ausschlussliste griff nicht. Behoben

## 0.42.0 - 2026-11-17

- Windows-Skript: Weist WhatsOnMyNet einen Bericht ab (z. B. Schlüssel nicht mehr gültig) oder ist nicht erreichbar, schrieb das Skript bei jedem Lauf eine Warnung 4100 ins PowerShell-Protokoll - behoben. Die Antwort steht jetzt in womn-host-send.json neben dem Skript, die geplante Aufgabe endet mit Ergebnis 2. Getestet auf echtem Windows (Server 2022 und 2025). Das gilt auch für das Hyper-V-Skript
- Windows-Skripte mit Versionsnummer: in der ersten Zeile, in der Registry unter HKLM\SOFTWARE\WhatsOnMyNet (HostScript bzw. HyperVScript) zum Filtern in der Softwareverteilung, und im Bericht - die Geräteseite markiert Rechner mit einem älteren Skript als „veraltet“. Die Nummer ändert sich nur, wenn sich das Skript ändert. Dafür das Skript einmal neu verteilen
- Speicherpools: ZFS und Ceph aus Proxmox (Zustand, ausgefallene Platten/OSDs, Belegung, letzter Scrub), ZFS und Software-RAID (mdadm) im Linux-Skript, Storage Spaces im Windows-Skript - mit Sensoren für Zustand, Belegung, Tage seit dem Scrub und ausgefallene Mitglieder
- Neu: TrueNAS (ab 25.04, WebSocket-API, API-Schlüssel eines Benutzers mit „Read-Only Administrator“) - Pools, Warnungen von TrueNAS, Replikationen; und Ceph ohne Proxmox über das Ceph-Dashboard (Benutzer mit Rolle „read-only“)
- Diagnosepaket: Speicherpools, TrueNAS-Warnungen und Replikationen sowie die Version des Windows-Skripts je Rechner (anonymisiert)
- Scan nur auf Wunsch: Bei einer neuen Installation ist der nächtliche Scan aus - WhatsOnMyNet scannt nichts von sich aus. Die Seite „Netzwerk scannen“ sagt das und bietet Administratoren „Nächtlichen Scan einschalten“ an; Ein- und Ausschalten steht im Protokoll. Bestehende Installationen behalten ihre Einstellung
- Meldungen: Ausschließen je Quelle - „1@Ntfs“ nimmt die 1 von NTFS nicht mehr an, die 1 von Sysmon schon. „Was belegt den Platz?“ zeigt eine Nummer mehrerer Quellen in eigenen Zeilen, „Nicht speichern“ nimmt die Quelle mit
- Für KI kopieren: schon ausgeschlossene Ereignisse werden nicht noch einmal gefragt; die Quelle steht je Ereignis dabei, und die KI nennt Nummern für eine Quelle als ID@Quelle

## 0.41.0 - 2026-11-17

- Meldungen: Zeitleiste ohne Suchbegriff, Übersicht „Nach Absender“ und Seite „Platz“ sind auch bei Millionen Meldungen sofort da - sie lesen eine Zählung je Minute und Stunde statt aller Meldungen (bei 2 Millionen Meldungen etwa 10 Millisekunden statt 1 bis 2 Sekunden). Die Zahlen bleiben genau. Nach dem Update wird eine bestehende Meldungsdatei im Hintergrund nachgezählt
- Meldungen: „Was belegt den Platz?“ zeigt, welche Windows-Ereignisse und Absender die meisten Meldungen schicken - mit Anteil, Menge pro Tag, geschätztem Platz, Beispiel und Hinweisen (eine Regel braucht es, meist wichtig, übliches Rauschen). Administratoren schließen ein Ereignis mit einem Klick aus; eins, das eine Regel braucht, nicht. „Für KI kopieren“ macht daraus eine Frage an einen KI-Chat, mit Platzhaltern statt Namen, Adressen und Konten
- Meldungen: Alte Meldungen gehen in Stücken statt mit einem Mal - ein großer Tag zum Löschen hält den Empfang nicht mehr auf

## 0.40.0 - 2026-11-17

- Meldungen: Suchen speichern - unter „Gespeichert“ Suchbegriff, Schwere, Art und Zeitraum unter einem Namen ablegen und mit einem Klick wieder einstellen, für sich oder für alle sichtbar
- Windows-Skript auf Windows Server: Es fragte das Sicherheitscenter ab, das es nur auf Client-Windows gibt (bei anderem Virenschutz fehlt auch der Defender-Bereich) - der abgefangene Fehler landete trotzdem bei jedem Lauf als Warnung 4100 „Ungültiger Namespace“ im PowerShell-Protokoll. Jetzt schaut das Skript erst nach, ob es den Bereich gibt. Der automatische Test läuft jetzt auf Windows Server 2022 und 2025 und prüft auch fehlende Bereiche

## 0.39.0 - 2026-11-16

- Meldungen: Die Suche nimmt mehrere Begriffe - alle müssen vorkommen, egal in welcher Reihenfolge und in welchem Feld: „PC-0001 4104 svc-pocketknife“ findet die Ereignisse 4104 von PC-0001 mit svc-pocketknife im Text. „In Anführungszeichen“ steht eine feste Wortfolge, ein Minus schließt aus („4625 -svc-backup“). Bisher galten mehrere Wörter als eine Wortfolge
- Windows-Skript: Beim ersten Lauf (und bis zur ersten Suche nach Windows-Updates) schrieb es eine Warnung 4100 ins PowerShell-Protokoll, weil es eine noch nicht vorhandene Statusdatei lesen wollte - behoben. Das Skript wird jetzt bei jeder Änderung automatisch auf einem echten Windows getestet: einmal von Hand eingerichtet, dann als geplante Aufgabe unter SYSTEM, mit eingeschalteter Skriptblock-Protokollierung - jede Warnung oder jeder Fehler im PowerShell-Protokoll lässt den Test scheitern
- Ausfallsicherung: Laufen Master und Standby eine halbe Stunde lang mit unterschiedlichen Versionen, schickt der Standby eine Erinnerung an die Standard-Kanäle - mit dem Hinweis, welches System auf welche Version zu bringen ist (alle 7 Tage wieder, solange es so bleibt). Kann der Standby die Daten wegen der Datenbankversion nicht mehr übernehmen, kommt die Meldung sofort, dringend und täglich. Sind beide wieder gleich, meldet er das einmal. Der Unterschied steht auch unter Einstellungen → Ausfallsicherung, auf dem Standby zusätzlich in der Leiste oben
- Meldungen: schnelle Suche auch in vielen Gigabyte - ein Suchindex findet ganze Wörter und Wortanfänge („m.muster“, „link down“, „Druck“ für Druckwarteschlange), Groß-/Kleinschreibung und Umlaute egal, über 30 oder 90 Tage in Sekundenbruchteilen. Teile mitten im Wort (z. B. „006A“ aus 0xC000006A) auf Wunsch: „Auch in Wortteilen suchen“. Nach dem Update wird der Index für die gespeicherten Meldungen einmal im Hintergrund aufgebaut (etwa eine halbe Minute je Million), gesucht werden kann die ganze Zeit
- Hinweis zum Platz: Der Suchindex braucht etwa ein Viertel der Meldungsdatei. Ist die Datei an ihrer Grenze, gehen die ältesten Meldungen entsprechend früher - wer gleich viele Tage behalten will, stellt unter Empfang einstellen ein Drittel mehr Platz ein. Die Tabelle im Handbuch rechnet jetzt mit 2 KB je Meldung

## 0.38.0 - 2026-11-16

- Meldungen: Zeitraum und Zeitleiste wie in Splunk oder Wazuh - letzte 15 Minuten bis 30 Tage oder ein eigener Zeitraum; über der Liste zählt eine Zeitleiste die Treffer je Zeitabschnitt (Fehler, Warnungen, Rest). Nach einem Ereignis suchen, dann einen Balken anklicken oder über mehrere ziehen: Liste und Zeitleiste grenzen sich darauf ein, „Zurück“ geht einen Schritt zurück. Ein Klick auf die Uhrzeit einer Meldung zeigt, was in den 5 Minuten davor und danach sonst kam

## 0.37.0 - 2026-11-16

- Sicherung: Die Anzahl der aufbewahrten Sicherungen stellst du jetzt dort ein, wo die Sicherungen sind - unter Einstellungen → Sicherung → Aufbewahrung (Standard 10). Sie gilt auch für die Kopien vor einem Update und vor einer Wiederherstellung; beim Speichern werden überzählige gleich gelöscht. Einzelne Sicherungen lassen sich in der Liste löschen (mit Rückfrage)
- Einstellungen aufgeräumt: „Zwei-Faktor-Anmeldung für Administratoren verpflichtend“ steht jetzt bei den Benutzern (Abschnitt Anmeldung), unter Allgemein bleibt der Name der Installation
- Handbuch und README: Wie viel Platz brauchen die Meldungen? - Formel, Werte je Absender und typische Umgebungen mit empfohlenen Einstellungen

## 0.36.0 - 2026-11-16

- Fehlgeschlagene Anmeldungen (4625): Die fertige Regel zählt ohne die Dienst-Anmeldungen des Rechners selbst und ohne „kein Anmeldeserver erreichbar“ (Laptop beim Hochfahren vor dem VPN) - beides ist kein Angriff. Eine so angelegte Regel bekommt die Ausnahmen beim Update, eine von Hand geänderte bleibt
- Windows-Anmeldeereignisse (4625, 4740, 4771, 4776): In Benachrichtigungen und in der Meldungsliste steht statt des abgeschnittenen Textanfangs eine Kurzfassung - Konto, Anmeldeart, Grund und Herkunft
- Meldungstexte werden bis 4000 statt 1000 Zeichen gespeichert, damit auch lange Windows-Ereignisse vollständig sind; die Liste zeigt sie gekürzt mit „ganzer Text“. Das NXLog-Beispiel im Handbuch schickt jede Meldung am Stück

## 0.35.0 - 2026-11-16

- Ereignis-Regeln und Berichte: ein Schalter in der Liste zeigt auf einen Blick, ob eine Regel bzw. ein Bericht aktiv ist, und schaltet sie mit einem Klick ein oder aus - ohne sie zu öffnen

## 0.34.0 - 2026-11-16

- Ereignis-Regeln: neue fertige Regeln - neue geplante Aufgabe (4698), Benutzerkonto angelegt (4720), Echtzeitschutz von Defender ausgeschaltet (5001), PowerShell: verdächtiges Skript (4104, nur Warnungen) und Fehler eines Befehls (4100); „Protokoll gelöscht“ erkennt jetzt auch das Systemprotokoll (104). Im Handbuch steht, welche Überwachung Windows dafür braucht

## 0.33.5 - 2026-11-16

- Windows-Skript der Rechner: kein „Systemfehler“ (Ereignis 4100, Warnung) mehr bei jedem Lauf - die Ursache war „Select-Object -First“ (erste Netzwerkadresse, Defender-Status, die ersten 10 Ereignisse): Windows PowerShell bricht damit die Abfrage davor ab und protokolliert das als Systemfehler. Die ersten Einträge werden jetzt per Index genommen, die Werte bleiben gleich. Wirkt nach Neues Skript und erneutem Verteilen

## 0.33.4 - 2026-11-16

- Windows- und Hyper-V-Skript: ohne Fortschrittsanzeige bei der Meldung an WhatsOnMyNet (unter der geplanten Aufgabe gibt es kein Fenster dafür)

## 0.33.3 - 2026-11-16

- Windows- und Hyper-V-Skript: Windows protokollierte jeden Lauf als „verdächtigen“ Skriptblock (Ereignis 4104, Warnung) - wegen des eingebauten C#-Codes für das angeheftete Zertifikat und „-ExecutionPolicy Bypass“. Das Zertifikat wird jetzt in PowerShell selbst geprüft (gleich streng: genau dieser Schlüssel bzw. dieses Zertifikat), die geplante Aufgabe läuft unter RemoteSigned. Wirkt nach Neues Skript und erneutem Verteilen

## 0.33.2 - 2026-11-15

- Windows-Skripte der Rechner: Das erneute Einrichten nahm der vorhandenen Kopie unter C:\ProgramData\WhatsOnMyNet alle Rechte - danach kam selbst SYSTEM nicht mehr daran („Zugriff verweigert“). Die Rechte werden jetzt nur am Ordner gesetzt, vorhandene Dateien erben sie wieder (auch so beschädigte), und außer SYSTEM und Administratoren hat niemand Zugriff auf den Ordner

## 0.33.1 - 2026-11-15

- Windows-Skripte der Rechner: Das erneute Einrichten (neues Skript, Update) scheiterte mit „Zugriff verweigert“, wenn die alte Kopie schreibgeschützt war - etwa weil die Einrichtungsdatei aus einem Paketordner oder einer Freigabe kam. Jetzt wird der Schreibschutz aufgehoben, ein laufender Bericht beendet und mehrmals versucht; die neue Kopie bleibt nie schreibgeschützt

## 0.33.0 - 2026-11-15

- Windows-Skript der Rechner: liest Netzwerkkarten, Festplatten, Defender und Firewall direkt aus WMI statt über die PowerShell-Module - mit eingeschaltetem Skriptblockprotokoll entstehen pro Lauf nicht mehr rund 70 „verdächtige“ Ereignisse 4104, sondern nur wenige „ausführliche“. Gleiche Werte; wirkt nach Neues Skript unter Einstellungen → Rechner-Skripte und erneutem Ausführen bzw. Verteilen

## 0.32.0 - 2026-11-15

- Sicherungen der Datenbank liegen komprimiert auf dem Server (.sqlite.gz, meist nur ein Bruchteil der Größe); Standard jetzt 10 statt 7 (wer 7 eingestellt hatte, hat jetzt 10). Vorhandene Sicherungen werden einmal komprimiert, Kopien vor Updates und vor dem Einspielen sammeln sich nicht mehr an (je die 10 neuesten). Einspielen geht mit .sqlite und .sqlite.gz
- Windows-Ereignisse: neue Installationen nehmen das übliche Rauschen gar nicht erst an (An-/Abmeldungen, Prozessstart, Objektzugriffe, Firewall-Verbindungen, Dienststatus 7036, DCOM 10016, WMI 5858 …); bestehende behalten ihre Liste und können sie unter Empfang einstellen mit „Übliches Rauschen einsetzen“ ergänzen. Fehlanmeldungen, Kontosperren und die fertigen Regeln bleiben unberührt

## 0.31.0 - 2026-11-15

- Aussehen: Standard ist wieder „wie das System“ - hell oder dunkel, wie der Rechner oder das Handy eingestellt ist; Konten auf „hell“ wurden umgestellt, eine eigene Wahl bleibt unter Mein Konto möglich

## 0.30.0 - 2026-11-15

- Ereignis-Konsole: Regeln zählen („ab 5 Treffern in 10 Minuten“, auf Wunsch je Absender), prüfen reguläre Ausdrücke (vor dem Speichern auf gefährliche Formen und Tempo geprüft, eine im Betrieb zu langsame Regel schaltet sich ab) und führen offene Ereignisse: der erste Treffer meldet, weitere zählen nur hoch; Quittieren, Schließen durch die Gegenmeldung (z. B. „Port 7 link up“ schließt nur Port 7), von Hand oder nach Zeit; Ansicht Meldungen → Offen. Neue fertige Regeln: SSH- und Windows-Anmeldefehler, Switch-Port down, USV auf Batterie
- Meldungen: was gespeichert wird - für alle ab einer Schwere (Empfang einstellen) und je Absender eigener Filter (alles, ab Warnung, ab Fehler … oder stumm); stumme Absender bleiben mit der Zahl der verworfenen Meldungen in der Liste
- Windows-Ereignisse nach Nummer filtern (Empfang einstellen): nur bestimmte Nummern annehmen und/oder bestimmte nie (z. B. 8004 Gruppenrichtlinie, 4624/4634 An- und Abmeldung); Regeln für nicht angenommene Nummern werden abgelehnt, die Regelliste warnt
- Umlaute: UTF-8 und Codepage von Windows gemischt in einer Zeile werden beide richtig gelesen („NT-AUTORITÄT … für“ statt „… fÃ¼r“)

## 0.29.0 - 2026-11-15

- Meldungen nach Absender: je Rechner oder Gerät eine Zeile mit der letzten Meldung und den Meldungen, Warnungen und Fehlern der letzten 24 Stunden; ein Klick zeigt nur seine Meldungen, „Alle Meldungen“ wie bisher alles. Auf der Geräteseite: Mehr → Meldungen des Geräts
- Umlaute in Windows-Meldungen (NXLog in der Codepage von Windows) werden richtig gelesen: „NT-AUTORITÄT“ statt „NT-AUTORIT�T“
- Diagnosepaket: neue Datei meldungen.json - Empfänger von Syslog und Traps (Ports, Fehler, Verbindungen), Platz der Meldungsdatei, Meldungen im Zeitraum nach Art, Schwere und NXLog-Format, Ereignisregeln mit Treffern, Wartenden und Fehlversuchen; Absender anonymisiert, Wörter der Regeln nur gezählt
- Meldungen: Anzahl und Platz stimmen sofort, sobald neue Meldungen kommen (zeigten bis zu einer Minute lang noch den alten Stand, nach dem Einschalten „0 gespeichert“ neben der Liste)

## 0.28.0 - 2026-11-15

- Meldungen in einer eigenen Datei (data/events.sqlite): die Datenbank und ihre täglichen Sicherungen bleiben klein; vorhandene Meldungen ziehen beim Update einmal um. Grenze jetzt in Speicherplatz statt 200 000 Stück: 30 Tage in höchstens 2 GB, bei knappem Datenträger bleiben mindestens 10 % frei. Die Seite zeigt belegten Platz, Meldungen am Tag, wie viele Tage der Platz reicht - und wer die meisten Meldungen schickt, wenn er nicht reicht

## 0.27.0 - 2026-11-15

- NAS (gefunden im ersten echten Diagnosepaket): Antwortet ein beschäftigtes NAS nur halb, galten Platten, Volumes und Speicherpools für eine Abfrage als „nicht gefunden“ - nachts kamen so Dutzende Fehlalarme und Entwarnungen. Jetzt fragt WhatsOnMyNet die Tabellen nacheinander ab, erkennt unvollständige Antworten und behält fehlende Einträge bis zu zwei Abfragen lang
- Sensoren mit Grenze geben erst mit Abstand Entwarnung (2 °C bzw. 2 Prozentpunkte) - ein Fühler, der um seine Grenze pendelt, alarmiert nicht mehr alle 5 Minuten
- Proxmox: Fehlt ein Wert nur einmal, heißt es „gerade kein Wert (vom Host nicht geliefert)“ statt „dem Konto fehlen wohl Leserechte“ - das nur noch, wenn wirklich Rechte fehlen
- Diagnosepaket: auch der SMTP-Benutzername wird zum Platzhalter
- Jeder Monitor und Sensor zeigt „So wird geprüft“: was genau gefragt wird, woher die Werte kommen und wie alt sie sind, wann alarmiert wird (mit Abstand für die Entwarnung) und die letzte Antwort im Wortlaut
- Proxmox VE und Backup Server: Fehlgeschlagene Aufgaben zeigen die Fehlerzeilen aus dem Aufgabenprotokoll und einen verständlichen Namen statt „aptupdate“ oder „verificationjob“. Wartungsaufgaben sind gelb statt rot
- Paketlisten: Scheitert nur eine fremde Paketquelle (z. B. Webmin), ist das ein Hinweis und kein Fehler - Alarm gibt es nur, wenn eine offizielle Quelle von Proxmox oder Debian nicht klappt
- Neu: Cloud - AWS, Microsoft Azure und Google Cloud über ein Konto, das nur lesen darf: VMs mit den Prüfungen des Anbieters (Status-Checks, Resource Health) und geplanten Wartungen, Datenbanken (RDS, Azure SQL/PostgreSQL/MySQL, Cloud SQL), Load Balancer, die Alarme des Anbieters und auf Wunsch die Kosten des Monats - mit Sensoren. Fehlende Rechte werden genau benannt
- Neu: Meldungen der Geräte - WhatsOnMyNet empfängt SNMP-Traps (v1, v2c) und Syslog, ordnet sie dem Gerät zu und zeigt sie unter Überwachung → Meldungen. Mit „Überwachen“ wird aus einer Meldung ein Monitor, der sofort alarmiert, wenn sie wiederkommt. Aus, bis man es einschaltet; Ports 1162 und 1514 (Umleitung von 162/514 im Handbuch)
- Neue Prüfarten: Mailserver (SMTP, IMAP, POP3 - STARTTLS/TLS und Ablauf des Zertifikats, ohne Anmeldung), DNS-Auflösung an einem bestimmten Server mit erwarteter Antwort, LDAP/Active Directory (rootDSE, „Domänencontroller nicht synchronisiert“), Zeitserver (NTP: synchronisiert, Abweichung) und Microsoft SQL Server (Version, auch benannte Instanzen)
- Syslog auch über TCP (RFC 6587, Port 1514) und verschlüsselt über TLS (RFC 5425, Port 6514, mit dem Zertifikat dieses Servers) - Meldungen gehen nicht verloren und lassen sich nicht mitlesen; auch Zeilen ohne Syslog-Kopf wie von NXLog im Standardformat; einschalten unter Überwachung → Meldungen → Empfang einstellen
- Neu: Ereignisregeln - ausgewählte Meldungen gehen per Mail, Webhook oder ans Ticketsystem, getrennt von den Monitoren und nie an die Standard-Empfänger; fertige Regeln für Windows (Virenfund, Software-Einschränkung, AppLocker, gesperrtes Konto, Sicherheitsgruppe, gelöschtes Protokoll, neuer Dienst), einzeln mit Obergrenze je Stunde oder gesammelt, Test mit den Meldungen der letzten 7 Tage; nichts geht verloren, wenn ein Empfänger nicht erreichbar ist
- Windows-Ereignisse über NXLog: Ereignisnummer, Protokoll, Quelle und Konto werden erkannt und unter der Meldung gezeigt - ob NXLog im Standardformat, lesbar mit [Nummer] [Protokoll] oder als JSON schickt; die Suche findet eine Ereignisnummer
- Syslog über TCP/TLS: Eine einzelne zu lange Meldung wird übersprungen, statt die Verbindung zu beenden
- Neu: Prometheus und Grafana - /metrics mit dem Zustand aller Monitore und Sensoren (nur mit Schlüssel, nur lesend), Zertifikat zum Herunterladen für ca_file und ein fertiges Grafana-Dashboard (Einstellungen → Prometheus & Grafana)
- Neu: Eigene Prüfungen - Skripte im Ordner checks auf Windows- und Linux-Rechnern geben Zeilen im Checkmk-Format aus (OK/Warnung/kritisch/unbekannt), das Rechner-Skript schickt sie mit; Sensor „Eigene Prüfung …“. Gestartet wird nur, was niemand sonst ändern kann, je höchstens 30 Sekunden. Rechner-Skript dafür neu ausrollen
- Neu: Veeam Backup & Replication (ab 12) - Jobs mit letztem Ergebnis, letztem und nächstem Lauf, Repositories mit Platz; Sensoren für Fehler und Warnungen, zu lange nicht gelaufene Jobs und volle Repositories. Konto mit der Rolle „Veeam Backup Viewer“
- Neu: Microsoft 365 - Zustand der Dienste, offene Störungen, Abonnements und freie Lizenzen über Microsoft Graph (nur Leserechte); Alarm, wenn ein Dienst gestört ist oder ein Abonnement ausläuft
- Switches: Auslastung jedes Ports (ein/aus in Mbit/s und Prozent) aus den Byte-Zählern, mit Sensor „Auslastung Port …“ (Alarm ab 80 %) - kein Wert statt eines falschen nach einem Neustart des Switches
- Deutsche Meldungen: Prozentwerte jetzt mit Komma (85,5 % statt 85.5 %)

## 0.26.0 - 2026-11-15

- Ausfallsicherung: Auf dem Standby lässt sich nichts mehr verstellen - keine Kanäle, E-Mail, Webhooks, Einstellungen, Benutzer, Hypervisoren oder Berichte, auch nicht, während er für den Master überwacht. Die Seiten zeigen nur an und sagen warum. Erlaubt bleiben die Steuerung der Ausfallsicherung (Entkoppeln, zum Master machen, Wartezeit) und Hell/Dunkel und Sprache des eigenen Kontos

## 0.25.0 - 2026-11-14

- Benachrichtigungen: Anzeigename (Absender) pro Kanal - steht über jeder Meldung, damit man sieht, woher sie kommt; bei E-Mail als Absendername und im Betreff, bei ntfy, Gotify, Pushover & Co. als Titel, bei Discord und Mattermost als Name des Bots, im Webhook als „sender“
- Ausfälle in der Verlaufsgrafik: Bei Gründen ohne Doppelpunkt fehlte der erste Buchstabe („onnection refused“) - jetzt steht der Grund vollständig da
- Handbuch, Hilfe und Projektseite: alle Bilder im neuen, hellen Aussehen

## 0.24.0 - 2026-11-14

- Neues Aussehen: ruhiger und heller im Stil einer Mac-App - Systemschrift (San Francisco auf dem Mac, sonst Inter), weiche Flächen, abgerundete Schaltflächen, Reiter als Segmente, durchscheinende Seitenleiste; die Anmeldeseite mit dem Radar auf tiefem Blau
- Hell ist jetzt der Standard. Dunkel oder „Wie das System“ stellt jeder unter Mein Konto → Darstellung um; Konten, die noch auf dem alten Standard „Wie das System“ standen, sind jetzt hell

## 0.23.0 - 2026-11-14

- Tipp „Per Skript überwachen“ jetzt auch bei Linux-Rechnern und Hypervisoren wie Proxmox (bisher vor allem Windows) und unter Virtualisierung bei Proxmox-Knoten ohne Skript - freundlich formuliert: zusätzliche Infos über das System. Er verschwindet von selbst, sobald das Gerät Werte liefert (Skript oder iDRAC/iLO), und lässt sich pro Gerät mit „Nicht mehr anzeigen“ ausblenden
- Skript-Dialoge und Tipp: Link „Was bringt das Skript?“ direkt zum passenden Abschnitt der Hilfe; Hilfe und Handbuch erklären ausführlicher, wofür das Skript gut ist (gerade bei Mini-PCs ohne Server-Hardware)

## 0.22.0 - 2026-11-14

- Mehrere Sensoren oder Monitore ankreuzen und löschen: nach dem Bestätigen passierte nichts - jetzt werden sie gelöscht. Ebenso das Einspielen einer hochgeladenen Sicherung
- Neue NAS: Sensoren nur auf den Datenvolumes (/volume1 …), nicht auf der Systempartition (/, /opt) oder internen Ordnern wie /volume1/@docker
- USV: die Restlaufzeit unter einer Stunde in Minuten („reicht 25 Min.“ statt „reicht 0 Std.“)
- Diagnosepaket (Einstellungen → Diagnose): ein ZIP für die Fehlersuche mit Protokoll, Warnungen und Fehlern, Monitoren, Sensoren, Geräten mit ihren Werten, Hypervisoren, Scans und Einstellungen - für 1 bis 30 Tage oder seit dem letzten Update. Standardmäßig anonymisiert mit Platzhaltern, die in jedem Paket gleich bleiben und sich nachschlagen lassen; nie mit Kennwörtern oder Schlüsseln, nichts wird verschickt. Das Programm bewahrt sein Protokoll dafür 30 Tage auf
- Hilfe, Handbuch und Projektbeschreibung: Ping in einem Proxmox-LXC freischalten (ping_group_range im LXC setzen, Schritt für Schritt); der Hinweis beim Scan zeigt dorthin
- Nichts doppelt: Einen Monitor oder Sensor für etwas, das schon überwacht wird, gibt es kein zweites Mal (Hinweis mit dem Namen des vorhandenen) - Rechnername und IP desselben Geräts gelten als dasselbe Ziel, mehrere Dienste eines Servers bleiben möglich. Schon vorhandene Doppelte werden nach dem Update einmal zusammengelegt (der laufende bleibt)
- Scan: Ein gefundenes Gerät, das vermutlich schon im Inventar ist (gleicher Rechnername, z. B. zweite Netzwerkkarte, oder gleiche IP mit anderer MAC), steht mit Tipp in der Liste und wird beim Übernehmen übersprungen - „Diesem Gerät zuordnen“ oder „Trotzdem als neues Gerät“
- Inventar: Geräte, die vermutlich doppelt drin sind, stehen oben als Hinweis und lassen sich zusammenführen (Monitore, Sensoren, Verlauf und Werte gehen mit)
- Windows- und Linux-Rechner ohne Skript: Tipp auf der Geräteseite „Per Skript überwachen“ (CPU, RAM, Laufwerke, Dienste, Updates); auch nach dem Übernehmen aus dem Scan

## 0.21.0 - 2026-11-14

- Gleich überwacht: Übernommene oder neu angelegte Geräte bekommen sofort einen Monitor (Weboberfläche, sonst Ping) und, sobald sie Werte liefern, ein paar wichtige Sensoren - Toner beim Drucker, Volumes, RAID und Temperatur beim NAS, CPU, RAM, Systemlaufwerk, Temperatur und Dienste bei Rechnern mit Skript, Knoten, Speicher und Sicherungen bei Hypervisoren. Abschaltbar unter Einstellungen → Benachrichtigungen
- Neue Bilder in der Projektbeschreibung und im Handbuch: Diagramm mit Ausfällen, Sensor mit Grenzwert, Sensoren, Ausfallsicherung; Übersicht „Auf einen Blick“
- Neuigkeiten auch als Datei im Projekt (CHANGELOG.md, englisch CHANGELOG.en.md) und als Text jeder Version auf GitHub - dieselben Texte wie hier

## 0.20.0 - 2026-11-14

- Ausfallsicherung (Einstellungen → Ausfallsicherung): ein zweites WhatsOnMyNet als Standby. Koppeln mit Adresse und Code vom Master; der Standby übernimmt jede Minute ein Lebenszeichen und alle 5 Minuten die Daten, alarmiert selbst nicht und zeigt nur an. Antwortet der Master länger als eingestellt (Standard 10 Minuten) nicht, überwacht und alarmiert der Standby; ist der Master wieder da, gibt er ab und holt dessen Daten. „Zum Master machen“ für den Fall, dass der alte nicht wiederkommt

## 0.19.0 - 2026-11-14

- Diagramm eines Monitors oder Sensors: Ausfälle rot hinterlegt mit Beginn, Ende und Dauer, darunter als Liste mit Grund; Zusammenfassung (wie oft, wie lange); Fadenkreuz mit Uhrzeit und Wert beim Zeigen; bei Sensoren der Grenzwert als Linie; Zeitachse mit Uhrzeiten und Tagen, auch am Telefon gut lesbar
- Kaffee-Knopf unter „Über WhatsOnMyNet“ wie der offizielle Buy-Me-a-Coffee-Knopf (gelb, Tassen-Logo, „Buy me a coffee“); das Logo auch klein im Menü - alles im Programm enthalten, nichts wird aus dem Internet geladen

## 0.18.0 - 2026-11-14

- Überwachung: mehrere Monitore oder Sensoren ankreuzen (auch „alle angezeigten“) und gemeinsam bearbeiten - Prüfintervall, Fehlversuche, Zeitlimit, Wiederholung, Eskalation und Kanäle, bei Sensoren auch Bedingung und Grenzwert; nur ausgefüllte Felder werden geändert. Pausieren, Fortsetzen und Löschen gehen ebenfalls für alle auf einmal

## 0.17.0 - 2026-11-14

- Sensor anlegen: Werte, die schon ein Sensor überwacht, werden nicht noch einmal angeboten (auch nicht über den Hypervisor, wenn das Linux-Skript denselben Wert liefert)
- Dialoge: Enter speichert, Fehler stehen direkt am betroffenen Feld; Einstellungen am Handy als Auswahlliste
- Rechnername: von Hand eingetragen bleibt er - der Scan füllt ihn nur, solange er leer ist oder vom Scan stammt (gilt auch für Namen, die vor dem Update von Hand eingetragen wurden)
- Monitore mit gespeichertem Passwort werden bei neuer IP des Geräts pausiert und zeigen „Gerät hat neue IP - Passwort bitte neu eingeben“; mit neuem Passwort laufen sie an der neuen Adresse weiter. Die Benachrichtigungskanäle des Monitors erfahren davon; kehrt das Gerät zur alten Adresse zurück, läuft er von selbst wieder
- Übernehmen und Ignorieren nur noch aus dem neuesten Scan eines Subnetzes (ältere Scans bleiben lesbar, „Nicht mehr ignorieren“ geht weiter); „Wartung“ wird ab Beginn des Wartungsfensters angezeigt
- Scan: öffentliche Netze dürfen nur Administratoren scannen; die Tiefenprüfung fragt bei unbekannten Geräten erst Port 4742 und prüft Kartenterminals nur schonend
- Sicherheit: CSV-Export entschärft auch Formeln nach einem Komma; die Sicherung zum Herunterladen liegt nur für WhatsOnMyNet lesbar im Datenordner
- Code-Audit - Sicherheit: HSTS nie mit einem hochgeladenen, selbst signierten Zertifikat; ein hochgeladenes Zertifikat wird nicht mehr durch ein selbst erzeugtes ersetzt (auch nicht bei fehlenden Metadaten oder gleichzeitiger Erneuerung); zusätzliche Schutz-Header für den Browser
- Code-Audit - Sicherheit: AD kann den letzten Administrator nicht mehr herabstufen; nach einer Wiederherstellung müssen sich alle neu anmelden; die Liste ignorierter Geräte zeigt standortbeschränkten Konten nur ihre Standorte
- Code-Audit - Stabilität: ein Proxmox-Token mit unzulässigen Zeichen kann den Server nicht mehr beenden (wird beim Speichern abgelehnt); ein kaputter Zeitstempel im Linux-Skript verwirft nicht mehr den ganzen Bericht
- Code-Audit - Inventar: ein Rechner-Skript mit dem gemeinsamen Schlüssel landet nie auf einem Gerät mit anderer MAC; Monitore aller Arten folgen dem Gerät bei neuer IP (auch bei Änderung von Hand; mit gespeichertem Passwort bleiben sie an der alten Adresse); keine doppelten Geräte ohne MAC bei der Übernahme; Übernahme aus einem älteren Scan zeigt das Gerät nicht fälschlich online; Weblink wird bei IP-Wechsel nicht mehr verfälscht; Umbenennen ändert nur den Gerätenamen am Anfang der Monitornamen; Typwechsel räumt alte SNMP-Meldungen weg; Redfish macht aus einem Hypervisor keinen Server
- Code-Audit - Scan: HPE-Geräte (iLO, Aruba) werden nicht mehr als Drucker erkannt, Samsung-/LG-Fernseher und Dahua-/Uniview-Kameras richtig; Abbruch wirkt sofort; überlappende Subnetze werden nur einmal gescannt; der Nacht-Scan läuft auch nach Mitternacht nach; Scans von Agenten werden aufgeräumt
- Code-Audit - Alarme: ein Ausfall, der über ein Wartungsfenster hinaus andauert, meldet sich nicht doppelt, und die Entwarnung nennt die ganze Dauer
- Bedienung: kein doppeltes Anlegen bei mehrfachem Klick auf Speichern; Fehlermeldungen in Dialogen sichtbar; Handy-Ansicht ohne seitliches Scrollen; Leser und Bearbeiter bekommen passende Hinweise; Portnamen ohne englische Begriffe; Sprachwechsel auf Anmelde-/Einrichtungsseite behält die Eingaben; besser per Tastatur und Screenreader bedienbar (Sprunglink, Menü, Beschriftungen)

## 0.16.0 - 2026-11-13

- Sensor bearbeiten: wird ein anderer Wert gewählt, bekommt der Sensor dessen Namen (z. B. „pve2: Temperatur: NVMe nvme0 Sensor 2“) - außer der Name wird im Dialog selbst geändert
- Beim Update einmalig: alle Sensoren werden nach ihrem Wert benannt, damit alte Namen wie „Temperatur pve2“ nach einem Wechsel des Werts wieder stimmen

## 0.15.0 - 2026-11-13

- Ein Dialog für alle Sensoren: ob vom Gerät im Inventar oder vom Host unter Virtualisierung - ein Proxmox-Knoten zeigt dieselbe Liste mit den Werten von Proxmox und denen des Linux-Skripts (jede Temperatur, Festplatten, Dienste). Doppelte Werte (CPU, RAM, höchste Temperatur) nur einmal. Unter Virtualisierung nach Knoten gruppiert. Bestehende Sensoren lassen sich beim Bearbeiten auf jeden Wert der Liste umstellen

## 0.14.1 - 2026-11-13

- Sensor anlegen: jede Temperatur, jede Festplatte und jedes Zertifikat steht mit Namen in der Auswahl (z. B. „Temperatur: NVMe nvme0 Sensor 2“) statt zigmal nur „Temperatur“; bei vielen Werten nach Bereichen gruppiert
- Kaffee-Knopf unter „Über WhatsOnMyNet“ gelb, damit er auffällt

## 0.14.0 - 2026-11-13

- Alarme sagen, was los ist: bei Messwerten „Grenzwert überschritten - 83,9 °C (≥ 80)“ und „wieder im normalen Bereich“, bei Zuständen „Störung“/„wieder in Ordnung“, ohne Werte „keine aktuellen Werte“ - „nicht erreichbar“ nur noch für Webseite, Port und Ping. Ergebnisse der Prüfungen auf Deutsch
- Sensoren eigener Menüpunkt unter Überwachung (Monitore - Sensoren - Wartungsfenster)
- Wartungsfenster: Auswahl nach Monitoren und Sensoren, je Gerät bzw. Hypervisor gruppiert, mit Suche und „ganzes Gerät“; auf der Seite jedes Monitors/Sensors „Zeiten ohne Alarm“ mit „Zeitfenster ohne Alarm“ nur für diesen

## 0.13.0 - 2026-11-13

- Proxmox-VE-Cluster: einen Knoten eintragen genügt - WhatsOnMyNet holt sich die Adressen und Zertifikate der anderen Knoten vom Cluster selbst. Antwortet der eingetragene Knoten nicht, wird der nächste gefragt (mit demselben Token, Zertifikat geprüft); die Seite Virtualisierung zeigt, über welchen Knoten gelesen wurde

## 0.12.0 - 2026-11-13

- Sensor „Temperatur“ direkt am Proxmox-Knoten (Virtualisierung → Sensor anlegen): die höchste Temperatur des Knotens mit Alarm, Warnschwelle vom Chip

## 0.11.0 - 2026-11-13

- Temperaturen von Linux-Rechnern und Proxmox-Knoten: das Linux-Skript liest CPU, NVMe, Chipsatz und Mainboard (wie „sensors“, ohne lm-sensors und ohne root) - mit Sensoren „Temperatur“ und „die höchste“, Warnschwelle vom Chip selbst. Auf der Seite Virtualisierung steht die Temperatur am Knoten. Linux-Skript einmal neu erzeugen

## 0.10.2 - 2026-11-13

- Menü passt auch in niedrige Fenster: es lässt sich scrollen und rückt bei wenig Höhe enger zusammen - Konto, Abmelden, Version und Kaffee-Link sind immer erreichbar
- Code-Audit - Sicherheit: AD-Anmeldung zählt Fehlversuche je Konto (auch bei gleichzeitigen Versuchen und anderer Schreibweise), verrät nicht mehr, ob ein AD-Passwort stimmt, und angemeldete AD-Benutzer werden alle 15 Minuten neu geprüft (im AD gesperrt → abgemeldet, andere Gruppe → neue Rolle)
- Code-Audit - Sicherheit: ein gespeichertes Passwort (Datenbank, Netzlaufwerk, Proxmox-Token) geht nur noch an die Adresse, für die es eingegeben wurde; ein angehefteter Firmen-CA prüft wieder den Namen des Servers; Datenbank-Monitore können das Server-Zertifikat prüfen
- Code-Audit - Sicherheit: Standort-Beschränkungen bleiben auch, wenn ein Standort gelöscht wird; Scan-Agenten ändern nur Geräte ihres Standorts; der gemeinsame Rechner-Schlüssel erreicht keine Geräte mit eigenem Schlüssel; Windows-Skript schützt seinen Ordner vor dem Kopieren
- Code-Audit - Stabilität: ein bösartiges Gerät kann Scan, Monitoring und Benachrichtigungen nicht mehr anhalten oder den Server beenden (Zeitlimits für die ganze Abfrage, Größengrenzen, kein Absturz durch kaputte NetBIOS-Pakete)
- Code-Audit - Alarme: Wartung am Switch hält die Alarme dahinter zurück, Zertifikatswarnungen kommen nach einer Wartung nach, Entwarnung an die Eskalation auch nach einer Wartung, keine Alarme pausierter Monitore, gelöschte Kanäle verschwinden aus allen Monitoren, Zeitumstellung der Uhr hält die Prüfungen nicht an
- Code-Audit - Daten: Wiederherstellung prüft die Sicherung vorher vollständig (Schema-Update probeweise, ein Administrator vorhanden) und behält die letzten Änderungen in der Kopie davor; zwei gleich große NAS-Volumes, anders geschriebene Seriennummern und lange Linux-Laufwerksnamen werden richtig erkannt
- Selbstsigniertes Zertifikat: bei der Erneuerung bleibt der Schlüssel - Rechner-Skripte melden weiter. Windows-Skripte einmal neu erzeugen (sie prüfen jetzt den Schlüssel statt des Zertifikats)
- Handbuch: Tabellen werden als Tabellen angezeigt; Hinweise zu KVM-Rechten, Windows-Update, Scan-Agent mit Firmen-CA

## 0.10.1 - 2026-11-13

- Virtualisierung, Netzwerk-Controller, Server-Hardware: die kompakte Ansicht schon ab zwei Hosts
- Kaffee-Link sichtbar unten im Menü

## 0.10.0 - 2026-11-13

- Rechner-Skripte melden Hardware (Modell, Seriennummer, BIOS, CPU, Speicher, Netzwerkkarten), Festplatten mit Zustand, Updates und Neustart, Virenschutz, Firewall, kritische Ereignisse und Zertifikate - Skript einmal neu erzeugen und verteilen
- Server-Hardware über iDRAC, iLO, XClarity, Supermicro (Redfish): Lüfter, Netzteile, Temperaturen, RAID und Laufwerke, Gesamt- und Stromzustand, mit Sensoren
- Virtualisierung übersichtlich auch bei vielen Hosts: Lage in Zahlen, eine Zeile je Host, Probleme zuerst, Suche bis hinunter zur VM
- Über WhatsOnMyNet: für alle über die Versionsnummer unten links erreichbar, mit „Was ist neu“, Quellcode, Website und Kaffee-Link
- Proxmox Backup Server: Port 8007 und Token-ID @pbs beim Anlegen richtig vorbelegt

## 0.9.0 - 2026-11-13

- Verlauf über Monate: 30 Tage, 90 Tage und ein Jahr, mit Spanne vom niedrigsten zum höchsten Wert und Verfügbarkeitsleiste
- USV-Werte: Synology, USV-Netzwerkkarten (UPS-MIB, APC), Linux (NUT, apcupsd) und Windows (USB) - Netz oder Akku, Akkustand, Restlaufzeit, Last
- Eskalation: ist eine Störung nach einer eingestellten Zeit nicht behoben, geht eine Meldung zusätzlich an weitere Kanäle

## 0.8.0 - 2026-11-13

- Abhängigkeiten: fällt ein Switch aus, kommt eine Meldung statt einer Alarmflut - alles dahinter ist Folgestörung
- „Rechner per Skript“ direkt unter „Überwachen“ und „Monitor anlegen“
- Scan: ignorierte Geräte lassen sich zurückholen

## 0.7.0 - 2026-11-13

- Windows- und Linux-Rechner per Skript überwachen, ohne Agent - mit Deinstallationsskript
- Gerätedaten bleiben aktuell, ein Gerätetausch an gleicher Adresse wird erkannt
- Netzwerk-Controller: UniFi, Omada und MikroTik; bessere Erkennung beim Scan

## 0.6.0 - 2026-11-13

- Eigenes Erscheinungsbild
- Monitoring: Messwerte direkt in der Liste
- 15 weitere Benachrichtigungsdienste mit Anleitung
- Virtualisierung: VMware, XCP-ng, Hyper-V, Nutanix, oVirt und KVM neben Proxmox
- Gerät umbenennen nimmt die Monitore mit; Seriennummer, Modell und Firmware per SNMP ins Gerät

## 0.5.0 - 2026-11-13

- Übersichtlichere Oberfläche
- Active Directory: Zertifikat vom DC abrufen, Test Schritt für Schritt
- Proxmox: geführte Einrichtung; Berichte für einzelne Geräte

## 0.4.0 - 2026-11-13

- Sensoren auf Gerätewerte, Proxmox VE und Backup Server, Netzlaufwerke (SMB)
- Geplante Berichte per E-Mail, Sicherung und Wiederherstellung im Browser
- Anmeldung mit zweitem Faktor; Handbuch als PDF und Hilfe in der App

## 0.3.0 - 2026-11-12

- Nächtlicher Leicht-Scan mit Meldung neuer Geräte, Drucker, Switches und NAS per SNMP
- Docker-Container und Datenbanken überwachen, Netzplan
- Anmeldung mit Active Directory, Rechte pro Standort, Scan-Agent für Außenstellen

## 0.2.0 - 2026-11-12

- Monitoring: Prüfungen, Alarme per E-Mail, Telegram und Webhook, Zertifikate, Wartungsfenster
- Inventar: Vorschläge beim Tippen und Sammelbearbeitung

## 0.1.0 - 2026-11-12

- Die erste Version: Netzwerkscan, Geräteerkennung und Inventar
