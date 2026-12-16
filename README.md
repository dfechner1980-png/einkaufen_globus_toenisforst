# Einkaufen

Android-App, die eine Einkaufsliste aus Home Assistant holt und nach dem Laufweg im Markt sortiert. Gekühltes kommt als eigene Runde ans Ende.

- **Liste:** jede `todo`-Liste aus Home Assistant, zum Beispiel aus Google Notizen über „Google Keep Sync“
- **Favoriten:** Standardartikel merken und vor dem Einkauf mit einem Klick auf die Liste setzen
- **Offline:** Abhaken und Hinzufügen gehen ohne Empfang und werden später übertragen
- **Regalkarte:** Abteilungen haben Regalfelder mit Inhalt, Höhe und Foto, daraus ergibt sich der Fundort
- **Rundgang:** führt Schritt für Schritt durch den Markt und legt Laufweg, Regalfelder und Fotos an
- **Position (Versuch):** schätzt die Abteilung aus WLAN-Signalen und festen Bluetooth-Beacons, nur nach Freigabe und nur bei offener App
- **Marktplan:** Vorlage für Globus Tönisvorst mit Laufweg, Regalfeldern und Plan (`globus.js`, `plan.svg`). Vermutete Plätze sind mit Fragezeichen hinterlegt und werden als „vermutlich“ angezeigt
- **Lernt mit:** Zuordnung und Fundort lassen sich je Artikel merken

Zugangsdaten, Fotos, Messwerte und die eigene Regalkarte bleiben auf dem Handy und gehören nicht in dieses Repository.

## Aufbau

- `app/src/main/assets/logic.js`: Zuordnung, Sortierung, Fundorte
- `app/src/main/assets/app.js`: Oberfläche und Abgleich
- `app/src/main/java/`: Android-Hülle, verschlüsselte Ablage des Tokens, Netzzugriff

## Tests

    node --test test/*.test.js
    python3 test/ui_test.py

## APK

GitHub baut bei jedem Push auf `main` und legt die neueste APK im Branch `apk` ab. Für eine signierte APK braucht das Repository die Secrets `SIGNING_KEY_B64` und `SIGNING_PASSWORD`. Ohne sie ist die APK unsigniert.
