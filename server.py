import http.server
import socketserver
import os
import sys

# Ensure we serve from the script's directory
DIRECTORY = os.path.dirname(os.path.abspath(__file__))
if not DIRECTORY:
    DIRECTORY = os.getcwd()

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True

def start_server():
    # Try multiple ports in case 8000 is occupied
    for port in range(8000, 8010):
        try:
            # Bind to 0.0.0.0 to allow local network access if needed
            with ThreadingHTTPServer(("0.0.0.0", port), Handler) as httpd:
                print(f"\n" + "="*50, flush=True)
                print(f"[OK] Serverul SATELLITE LIVE a pornit!", flush=True)
                print(f"-> Local:    http://127.0.0.1:{port}/", flush=True)
                print(f"="*50 + "\n", flush=True)
                print("Apasa Ctrl+C pentru a opri serverul.\n", flush=True)
                httpd.serve_forever()
                return
        except OSError as e:
            if "address already in use" in str(e).lower():
                continue
            else:
                print(f"[EROARE] Port {port}: {e}", flush=True)
                continue
            
    print("[EROARE] Nu am putut gasi un port liber intre 8000 si 8010.")
    input("Apasa Enter pentru a inchide...")

if __name__ == "__main__":
    try:
        start_server()
    except KeyboardInterrupt:
        print("\n[INFO] Server oprit de utilizator.", flush=True)
        sys.exit(0)

