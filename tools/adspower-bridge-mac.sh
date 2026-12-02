#!/bin/bash
# AdsPower bridge for the Dashboard CRM - macOS setup.
#
# The same bridge as on Windows (adspower-bridge.py): it lets the CRM page
# talk to AdsPower on THIS Mac only, and forwards only four calls (status,
# list folders, create folder, create profile). Logins and cookies go
# browser -> bridge -> AdsPower and are never stored.
#
# What this script does (everything inside your user folder, no admin rights):
#   1. copies adspower-bridge.py to ~/AdsPowerBridge;
#   2. makes ~/Applications/AdsPower Bridge.app - a tiny app that starts the
#      bridge in the background. It also answers adsbridge:// links, so the
#      "Start bridge" button in the CRM works;
#   3. starts the bridge now.
#
# Run it from Terminal, with adspower-bridge.py in the same folder:
#     bash ~/Downloads/adspower-bridge-mac.sh
# Undo:
#     bash ~/Downloads/adspower-bridge-mac.sh remove
set -e

HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/AdsPowerBridge"
APP="$HOME/Applications/AdsPower Bridge.app"
LSREG="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"

if [ "$(uname)" != "Darwin" ]; then
  echo "This script is for macOS. On Windows use adspower-bridge-install.bat."
  exit 1
fi

if [ "$1" = "remove" ]; then
  pkill -f "AdsPowerBridge/adspower-bridge.py" 2>/dev/null || true
  [ -d "$APP" ] && "$LSREG" -u "$APP" 2>/dev/null || true
  rm -rf "$APP" "$DEST"
  echo "Removed: the bridge, its app and the adsbridge:// link."
  exit 0
fi

if [ ! -f "$HERE/adspower-bridge.py" ]; then
  echo "adspower-bridge.py is not next to this script."
  echo "Download both files from the CRM into one folder (e.g. Downloads) and run again."
  exit 1
fi

# Python 3.8+ - python.org, Homebrew or Apple's command line tools.
PY=""
for c in /opt/homebrew/bin/python3 /usr/local/bin/python3 \
         /Library/Frameworks/Python.framework/Versions/Current/bin/python3 /usr/bin/python3; do
  if [ -x "$c" ] && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' >/dev/null 2>&1; then
    PY="$c"; break
  fi
done
if [ -z "$PY" ]; then
  echo "Python 3 was not found."
  echo "Install it from https://www.python.org/downloads/macos/ and run this script again."
  exit 1
fi
echo "Python: $PY"

mkdir -p "$DEST" "$HOME/Applications"
cp "$HERE/adspower-bridge.py" "$DEST/adspower-bridge.py"
xattr -d com.apple.quarantine "$DEST/adspower-bridge.py" 2>/dev/null || true

# Starter: does nothing if the bridge already answers.
cat > "$DEST/start.sh" <<EOF
#!/bin/bash
cd "$DEST"
if curl -s -m 1 -o /dev/null http://127.0.0.1:50326/status; then exit 0; fi
exec "$PY" adspower-bridge.py
EOF
chmod +x "$DEST/start.sh"

# Double-click starter with a visible window (to see messages).
cat > "$DEST/AdsPower Bridge.command" <<EOF
#!/bin/bash
"$DEST/start.sh"
EOF
chmod +x "$DEST/AdsPower Bridge.command"

# The app: starts the bridge in the background; answers adsbridge:// links.
# Whatever a web page writes after adsbridge:// is ignored - it only starts.
TMP="$(mktemp -d)"
cat > "$TMP/bridge.applescript" <<EOF
on run
	startBridge()
end run
on open location theURL
	startBridge()
end open location
on startBridge()
	do shell script "nohup " & quoted form of "$DEST/start.sh" & " > /tmp/adspower-bridge.log 2>&1 &"
end startBridge
EOF
rm -rf "$APP"
osacompile -o "$APP" "$TMP/bridge.applescript"
rm -rf "$TMP"

PL="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes array" "$PL"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0 dict" "$PL"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLName string AdsPower Bridge" "$PL"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$PL"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string adsbridge" "$PL"
/usr/libexec/PlistBuddy -c "Add :LSUIElement bool true" "$PL"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier dashboard.adspower.bridge" "$PL" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string dashboard.adspower.bridge" "$PL"
# Info.plist changed - sign again (ad-hoc), otherwise macOS refuses to open the app.
codesign --force --deep -s - "$APP" >/dev/null 2>&1 || true
xattr -dr com.apple.quarantine "$APP" 2>/dev/null || true
"$LSREG" -f "$APP" 2>/dev/null || true

open "$APP"
sleep 2
if curl -s -m 2 -o /dev/null http://127.0.0.1:50326/status; then
  echo "Done. The bridge is running - go back to the CRM and press Check again."
else
  echo "Installed. If the CRM still says the bridge is not running, open"
  echo "  $DEST/AdsPower Bridge.command"
  echo "to see the message (log: /tmp/adspower-bridge.log)."
fi
echo "Next time just press Start bridge in the CRM (allow the browser to open AdsPower Bridge)."
