# GW2 Monitor

Deutschsprachiger Handelsposten für Guild Wars 2. Die Anwendung läuft lokal im Browser.

## Start

1. [ZIP herunterladen](https://github.com/dennWa/GW2monitor/archive/refs/heads/main.zip) und vollständig entpacken.
2. Im entpackten Ordner die Datei `index.html` in einem aktuellen Browser öffnen. Die Ordner `app`, `assets` und `data` müssen daneben liegen.
3. Über **API verbinden** einen [ArenaNet-Schlüssel](https://account.arena.net/applications) eingeben. Für alle persönlichen Ansichten die Rechte `account`, `tradingpost`, `inventories` und `characters` auswählen. Öffentliche Marktdaten und Rezepte lassen sich direkt durchsuchen.

Öffne die Datei später am selben Speicherort im selben Browserprofil. Der Browser speichert Favoriten, Alarme, manuelle Einträge, Kontodaten und Marktstände mit Local Storage und IndexedDB. Bei einem Update die entpackten Dateien im bisherigen Ordner ersetzen. Ein anderer Pfad, privates Surfen oder das Löschen von Websitedaten können den Zugriff auf den lokalen Stand verhindern.

Wenn du „Schlüssel auf diesem Gerät speichern“ auswählst, liegt der Schlüssel unverschlüsselt im Browserprofil. Die Seite sendet ihn nur an die GW2-API von ArenaNet. Unter dem Accountnamen kannst du die Verbindung trennen und den gespeicherten Schlüssel entfernen. Gespeicherte Auswertungen bleiben für eine spätere Verbindung mit demselben GW2-Account erhalten.

## Anmeldung

Auf der Online-Version öffnet **Anmelden** oben rechts den Login für vorhandene Konten im Supabase-Projekt GW2monitor. Die Anmeldung verwendet E-Mail und Passwort. Meldest du dich erfolgreich an, findest du unter **Mein Konto** die Abmeldung. Favoriten, Alarme, Trades und der ArenaNet-Schlüssel bleiben im jeweiligen Browser gespeichert.

## Handelsposten

- **Gegenstände** lassen sich nach Name und ID suchen. Die Spaltenüberschriften sortieren die Liste. Über Filter kannst du unter anderem nach Stufe, Untertyp, Preis, Marge und Nachfrage eingrenzen.
- **Details** erscheinen beim Überfahren mit der Maus. Ein Klick öffnet Preisverlauf und Orderbuch. Rechtsklick → Rezepte zeigt die Verwendung als Zutat. Die Wertung von 1 bis 5 ist eine Schätzung aus Marktdaten, Seltenheit, Gegenstandsmerkmalen und Rezepten. Persönlicher Sammlungsfortschritt fließt nicht ein.
- **Preise** zeigen das höchste Kaufgebot und das günstigste Verkaufsangebot. Die Marge schätzt den Gewinn nach Gebühren im Verhältnis zum Einkaufspreis. Käufe, Verkäufe und Stornierungen erfolgen im Spiel.
- **Trends** nutzen die Menge offener Kaufaufträge als Nachfrageindikator. Für 55 ausgewählte Gegenstände liegen anfängliche Kursdaten von GW2BLTC vor. Beim Aktualisieren kommen lokale Messpunkte für den gesamten Markt hinzu. Der Vergleich nutzt den ersten verfügbaren Messpunkt innerhalb von 24 Stunden oder sieben Tagen. Die öffentliche API liefert keine marktweite Verkaufshistorie.
- **Preisalarme** prüfen alle drei Minuten den günstigsten Sofortkauf oder das höchste Sofortverkaufsgebot. Die Seite muss geöffnet und online sein. Hintergrundtabs und der API-Cache können Meldungen verzögern. Je nach Browser kannst du zusätzliche Desktop-Meldungen erlauben.
- **Meine Trades** ordnet Verkäufe und offene Verkaufsangebote den ältesten verfügbaren Käufen mit gleicher Gegenstands-ID zu, die vor dem Einstellen geliefert wurden. ArenaNet vergibt Auftrags-IDs. Die Herkunft identischer Exemplare bleibt eine Schätzung. Über den Pfeil am Zeilenende kannst du Mengen korrigieren oder Einträge aus der Auswertung nehmen. Manuelle Trades werden pro Account oder im Gastbereich gespeichert.
- **Umsatz und Gewinn** zählen nur abgeschlossene, zugeordnete Mengen. Bei 250 gekauften, 100 verkauften und 150 angebotenen Stück zählen 100 als realisiert. Gebühren werden mit 5 % für das Einstellen und 10 % für den Verkauf geschätzt, gerundet und anteilig zugeordnet. Stornierungen und Käufe außerhalb der abrufbaren oder lokal erfassten Historie können Lücken verursachen.
- **Rezepte** vergleichen Zutatenkosten mit dem Nettoerlös der gesamten hergestellten Menge. Du kannst zwischen Soforthandeln und eigenen Angeboten wählen. Fehlende Preise führen zu einem unbekannten Gewinn. Die Schätzung verwendet den besten Stückpreis und berücksichtigt keine tieferen Preisstufen.
- **Inventar** zeigt die Taschen des gewählten Charakters, die Bank, geteilte Plätze und das Materiallager. Jeder aufgerufene Bereich wird für die Offline-Ansicht zwischengespeichert.

## Daten und Entwicklung

Die gebaute Website liegt bereits im Repository. Zur Weiterentwicklung mit Node.js `npm ci`, `npm test` und `npm run build` verwenden. Das Build schreibt JavaScript, CSS und Schriften nach `app/`.

Der Download enthält den deutschen Katalog, Rezepte, einen Marktstand und 277 häufige Gegenstandsbilder. Weitere Bilder werden bei Bedarf vom Render-Dienst von ArenaNet geladen. Preise aktualisieren sich bei geöffneter, sichtbarer Seite etwa alle 20 Minuten, persönliche Transaktionen etwa alle fünf Minuten. Bei fehlender Verbindung dient der gespeicherte Stand als Grundlage.

Die Skripte `python3 scripts/snapshot.py` und `python3 scripts/history.py` erneuern die mitgelieferten Daten. Das zweite Skript benötigt curl. Neue Markt-IDs prüft die Seite auch beim Preisabruf. Bei fehlenden Metadaten steht die ID anstelle des Namens.

Datenquellen sind die [GW2-API](https://api.guildwars2.com/v2) und [GW2BLTC](https://www.gw2bltc.com/). Guild Wars 2, Gegenstandsdaten und Gegenstandsgrafiken © ArenaNet. GW2 Monitor ist ein unabhängiges Fanprojekt. Die Lizenzen der eingebundenen Software und Schriften stehen in [app/licenses.txt](app/licenses.txt).
