"""Fake SNMP exporter of the dev stack: WAN links that saturate and switch ports that go down now and then, on fixed
cycles, so that a fresh stack shows alerts firing and resolving within half an hour."""
import math
import random
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# WAN links: instance, interface, site, speed in Mbit/s, cycle and saturated part of the cycle in seconds.
WAN = [
    ("fw-marseille", "wan0", "marseille", 100, 900, (180, 540)),
    ("fw-lyon", "wan0", "lyon", 200, 1500, (600, 780)),
]
# Switch ports: instance, interface, site, cycle and down part of the cycle in seconds.
PORTS = [
    ("sw-marseille-02", "ge-0/0/1", "marseille", 540, (300, 360)),
    ("sw-lyon-01", "ge-0/0/2", "lyon", 780, (100, 190)),
]

octets = {link[0]: 0.0 for link in WAN}
last = time.time()
lock = threading.Lock()


def utilization(now, cycle, busy):
    phase = now % cycle
    if busy[0] <= phase < busy[1]:
        return 0.96 + random.uniform(-0.02, 0.03)
    return 0.35 + 0.1 * math.sin(now / 97) + random.uniform(-0.03, 0.03)


def metrics():
    global last
    with lock:
        now = time.time()
        for instance, _if, _site, speed, cycle, busy in WAN:
            octets[instance] += utilization(now, cycle, busy) * speed * 1e6 / 8 * (now - last)
        last = now
        lines = [
            "# TYPE ifHCInOctets counter",
            *(
                f'ifHCInOctets{{instance="{i}",ifName="{n}",site="{s}"}} {octets[i]:.0f}'
                for i, n, s, *_ in WAN
            ),
            "# TYPE ifHighSpeed gauge",
            *(f'ifHighSpeed{{instance="{i}",ifName="{n}",site="{s}"}} {speed}' for i, n, s, speed, *_ in WAN),
            "# TYPE ifOperStatus gauge",
            *(
                f'ifOperStatus{{instance="{i}",ifName="{n}",site="{s}"}} {2 if down[0] <= now % cycle < down[1] else 1}'
                for i, n, s, cycle, down in PORTS
            ),
        ]
    return "\n".join(lines) + "\n"


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = metrics().encode()
        self.send_response(200 if self.path == "/metrics" else 404)
        self.send_header("Content-Type", "text/plain; version=0.0.4")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("0.0.0.0", 9105), Handler).serve_forever()
