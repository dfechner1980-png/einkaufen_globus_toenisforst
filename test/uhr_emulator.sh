#!/bin/bash
# Bedient die Uhr-App im Emulator mit einer vorbereiteten Liste und macht Bilder.
set -x
P=de.fechner.einkaufen; mkdir -p bilder
adb install -r wear/build/outputs/apk/debug/wear-debug.apk
sleep 90; adb logcat -c
shot(){ sleep 2; adb exec-out screencap -p > bilder/$1.png; }
auf(){ adb shell am start -W -n $P/.uhr.MainActivity; }
tipp(){ # Mitte des Elements, dessen Beschreibung mit $1 beginnt
  adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb pull /sdcard/u.xml bilder/u.xml >/dev/null
  read X Y < <(python3 - "$1" <<'PY'
import re,sys,html
for d,a,b,c,e in re.findall(r'content-desc="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',open('bilder/u.xml').read()):
    if html.unescape(d).startswith(sys.argv[1]): print((int(a)+int(c))//2,(int(b)+int(e))//2); break
PY
)
  if [ -z "$X" ]; then echo "FEHLT: $1"; FEHLER=1; return; fi
  if [ "$2" = lang ]; then adb shell input swipe $X $Y $X $Y 900; else adb shell input tap $X $Y; fi; sleep 1
}
auf; shot 1_leer; adb shell dumpsys input | grep -i rotary | head -5; adb shell am force-stop $P
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb push test/uhr_liste.xml /data/local/tmp/einkauf.xml
adb shell "run-as $P mkdir -p shared_prefs; cat /data/local/tmp/einkauf.xml | run-as $P sh -c 'cat > shared_prefs/einkauf.xml'"
auf; shot 2_einzeln
tipp "Brot Mia"; shot 3_milchwand
tipp "Müllermilch"; shot 4_abgehakt
adb shell input 2>&1 | grep -iA4 'rotary\|scroll'; adb shell input rotaryencoder scroll --axis SCROLL,-3; shot 5_krone
adb shell am force-stop $P; auf; shot 6_neustart
tipp "Actimel" lang; shot 7_spaeter
adb shell input keyevent HOME; shot 8_zifferblatt
auf; tipp "Frischmilch"; shot 9_kaesereihe
tipp "Weichkäse"; tipp "Käseaufschnitt"; shot 10_verschobenes
tipp "Actimel"; shot 11_fertig
adb shell run-as $P cat shared_prefs/einkauf.xml > bilder/ende.xml
adb logcat -d > bilder/log.txt; grep -A15 "FATAL EXCEPTION" bilder/log.txt && FEHLER=1
exit ${FEHLER:-0}
