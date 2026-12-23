# Einkaufen

Android-App, die eine Einkaufsliste aus Home Assistant holt und nach dem Laufweg im Markt sortiert. Gekühltes kommt als eigene Runde ans Ende.

- **Liste:** jede `todo`-Liste aus Home Assistant, zum Beispiel aus Google Notizen über „Google Keep Sync“
- **Favoriten:** Standardartikel merken und vor dem Einkauf mit einem Klick auf die Liste setzen
- **Offline:** Abhaken und Hinzufügen gehen ohne Empfang und werden später übertragen
- **Uhr:** eigene App für Wear OS, zeigt ein Regal nach dem anderen zum Abhaken
- **Regalkarte:** Abteilungen haben Regalfelder mit Inhalt, Höhe und Foto, daraus ergibt sich der Fundort
- **Rundgang:** führt Schritt für Schritt durch den Markt und legt Laufweg, Regalfelder und Fotos an
- **Position (Versuch):** schätzt die Abteilung aus WLAN-Signalen und festen Bluetooth-Beacons, nur nach Freigabe und nur bei offener App
- **Marktplan:** Vorlage für Globus Tönisvorst mit Laufweg, Regalfeldern und Plan (`globus.js`, `plan.svg`). Vermutete Plätze sind mit Fragezeichen hinterlegt und werden als „vermutlich“ angezeigt
- **Lernt mit:** Zuordnung und Fundort lassen sich je Artikel merken

Zugangsdaten, Fotos, Messwerte und die eigene Regalkarte bleiben auf dem Handy und gehören nicht in dieses Repository.

## Sortiment

`sortiment.js` ordnet gängige Artikel dem Regal, Meter und Boden im Markt zu (Stand 23.12.2026). Selbst Gemerktes geht immer vor.

## Aufbau

- `app/src/main/assets/logic.js`: Zuordnung, Sortierung, Fundorte
- `app/src/main/assets/app.js`: Oberfläche und Abgleich
- `wear/`: App für die Uhr, `Einkauf.java` enthält die Logik ohne Android
- `app/src/main/java/`: Android-Hülle, verschlüsselte Ablage des Tokens, Netzzugriff

## Tests

    node --test test/*.test.js
    python3 test/ui_test.py
    javac -d /tmp/uhr wear/src/main/java/de/fechner/einkaufen/uhr/Einkauf.java test/EinkaufTest.java && java -cp /tmp/uhr de.fechner.einkaufen.uhr.EinkaufTest

## APK

GitHub baut bei jedem Push auf `main` und legt die neueste APK im Branch `apk` ab. Für eine signierte APK braucht das Repository die Secrets `SIGNING_KEY_B64` und `SIGNING_PASSWORD`. Ohne sie ist die APK unsigniert.

## Uhr

`wear-release.apk` gehört auf die Uhr, `app-release.apk` aufs Handy. Beide brauchen denselben Signaturschlüssel und dieselbe Kennung, sonst verbindet Android sie nicht.

- Das Handy legt die nach Regalen sortierte Liste für die Uhr bereit (`/liste`). Im Markt braucht die Uhr keine Verbindung.
- Haken gehen nummeriert zurück (`/haken`). Die Uhr behält sie, bis das Handy sie bestätigt.
- In Home Assistant kommen Haken der Uhr an, sobald die Handy-App läuft, spätestens beim nächsten Öffnen.
- Bedienung: antippen = im Wagen, lange drücken = später, Krone = blättern.

Installieren über WLAN-Debugging: `adb pair IP:PORT`, `adb connect IP:PORT`, `adb install -r wear-release.apk`.

## Updates aus dem Heimnetz

Neue signierte APKs in den Ordner legen, den der Container als `/apps` sieht (Unraid-Vorlage: `/mnt/user/Migration/apps`, schreibgeschützt eingebunden). Die Web-App liest Paketname, Version und „Uhr oder Handy“ aus den Dateien selbst, die Dateinamen sind egal.

- Handy: prüft beim Abgleich zu Hause, höchstens alle 10 Minuten, und zeigt „Neue Version … ist da“. Ein Tipp installiert.
- Uhr: bekommt die Adresse der Web-App mit der Liste vom Handy und zeigt den Knopf „Update …“ nur, wenn gerade kein Einkauf läuft.
- Installiert wird nur, was neuer ist, dieselbe Paketkennung hat und mit demselben Schlüssel signiert ist. Beim ersten Mal fragt Android nach der Erlaubnis „Apps installieren“, danach aktualisieren sich die Apps ab Android 12 ohne Rückfrage.

## Web-App zum Planen (Docker)

Läuft auf einem eigenen Server im Heimnetz und hat **keine Anmeldung**. Deshalb nicht über Portfreigabe oder Reverse Proxy ins Internet stellen.

```
docker run -d --name einkauf-planung --restart unless-stopped \
  -p 8098:8098 -v /mnt/user/appdata/einkauf:/data \
  ghcr.io/dfechner1980-png/einkaufen_globus_toenisforst:latest
```

Unraid-Vorlage: `unraid/einkauf-planung.xml`, gehört nach `/boot/config/plugins/dockerMan/templates-user/`.

- Die Liste liest und ändert die Web-App direkt in Home Assistant. Adresse und Token stehen in `/data/zugang.json` und werden nie an den Browser ausgeliefert.
- Favoriten, Fundorte, Regalkarte und Fotos gleicht das Handy im WLAN zu Hause ab. Bei jedem Eintrag gewinnt die neuere Änderung.
- Beim Hinzufügen schlägt sie Artikel vor: Favoriten, die Liste, selbst Eingeordnetes und das Sortiment (`vorschlag.js`), ab zwei Buchstaben, höchstens acht eigene und mit der Marktsuche zusammen 24. Ab drei Buchstaben fragt der Server zusätzlich die Produktsuche des Marktes ab (`katalog.js`, nur der Suchbegriff geht hinaus, Antworten bleiben eine Woche in `/data/katalog.json`). Ein gewähltes Produkt behält Regal, Meter und Boden als Hinweis. Antippen oder Pfeiltaste und Enter setzt auf die Liste, Tab übernimmt nur den Namen.
- Mit − und + steht die Anzahl vorne im Namen („2 x Milch“), damit Google Notizen, Handy und Uhr sie auch zeigen.
- Unter „Marktplan“ lassen sich Regale verschieben, Inhalte eintragen und Fotos hinterlegen. Der Plan wird aus der Regalkarte gezeichnet (`planbild.js`), `plan.svg` enthält nur das Gebäude.
- Web-App und Handy-App müssen beide ab Version 1.5 sein, sonst verweigern sie den Abgleich, damit keine Angaben verloren gehen.
- Vor der ersten Änderung am Tag entsteht eine Sicherung, sieben bleiben liegen.

Tests: `node --test test/*.test.js`, `python3 test/ui_test.py`, `python3 test/server_test.py`
