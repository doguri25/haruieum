#!/bin/bash
# 실제 앱 검사 실행기: 가상 화면(Xvfb) + tauri-driver. 사용: dbus-run-session -- bash tests/app.sh
cd "$(dirname "$0")"
export XDG_DATA_HOME="$(mktemp -d)" DISPLAY=:77 PATH="$PATH:$HOME/.cargo/bin"
Xvfb :77 -screen 0 1920x1080x24 >/dev/null 2>&1 & X=$!
sleep 1; tauri-driver >"$XDG_DATA_HOME/driver.log" 2>&1 & D=$!
for _ in $(seq 20); do curl -s http://127.0.0.1:4444/status >/dev/null && break; sleep 0.5; done
timeout 120 node app.cjs; code=$?
kill $D $X 2>/dev/null; pkill -x WebKitWebDriver; pkill -x smartboard-v2; rm -rf "$XDG_DATA_HOME"; exit $code
