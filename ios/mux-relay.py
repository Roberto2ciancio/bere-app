"""Ponte tra Ubuntu (WSL) e il driver Apple di Windows (127.0.0.1:27015), senza aprire il firewall.

Serve perché usbmuxd + usbipd-win si blocca installando le app (libimobiledevice/usbmuxd, issue 247).
Uso, in Ubuntu: python3 mux-relay.py [porta in Ubuntu] [porta di Windows]
"""
import socket
import subprocess
import sys
import threading

LISTEN = int(sys.argv[1]) if len(sys.argv) > 1 else 27016
TARGET = int(sys.argv[2]) if len(sys.argv) > 2 else 27015

# Gira in Windows: collega stdin/stdout alla porta locale del driver.
WINDOWS_SIDE = f"""
import os, socket, threading
s = socket.create_connection(('127.0.0.1', {TARGET}), 10)
s.settimeout(None)
def down():
    try:
        while True:
            d = s.recv(65536)
            if not d: break
            while d: d = d[os.write(1, d):]
    except OSError: pass
    os._exit(0)
threading.Thread(target=down, daemon=True).start()
while True:
    d = os.read(0, 65536)
    if not d: os._exit(0)
    s.sendall(d)
"""


def serve(conn):
    proc = subprocess.Popen(
        ["python.exe", "-I", "-u", "-c", WINDOWS_SIDE],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0, cwd="/mnt/c",
    )

    def up():
        try:
            while data := conn.recv(65536):
                view = memoryview(data)
                while view:
                    view = view[proc.stdin.write(view):]
        except OSError:
            pass
        proc.stdin.close()

    threading.Thread(target=up, daemon=True).start()
    try:
        while data := proc.stdout.read(65536):
            conn.sendall(data)
    except OSError:
        pass
    try:
        conn.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass
    conn.close()
    proc.kill()
    proc.wait()


server = socket.create_server(("127.0.0.1", LISTEN))
print(f"Ponte attivo: 127.0.0.1:{LISTEN} -> Windows 127.0.0.1:{TARGET} (Ctrl+C per chiudere)", flush=True)
try:
    while True:
        client, _ = server.accept()
        threading.Thread(target=serve, args=(client,), daemon=True).start()
except KeyboardInterrupt:
    pass
