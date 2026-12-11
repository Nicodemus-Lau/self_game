"""Publish the latest arena snapshot without tying it to input requests."""
from http.server import ThreadingHTTPServer
import socket
import threading
import zlib


class ArenaServer(ThreadingHTTPServer):
    request_queue_size = 128

    def __init__(self, server_address, handler_class):
        self.frames = threading.Condition()
        self.frame_number = 0
        self.streams_closing = False
        self.stream_slots = threading.BoundedSemaphore(96)
        super().__init__(server_address, handler_class)

    def server_bind(self):
        # Windows otherwise allows some processes to share an occupied port.
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()

    def publish_frame(self):
        with self.frames:
            self.frame_number += 1
            self.frames.notify_all()

    def server_close(self):
        with self.frames:
            self.streams_closing = True
            self.frames.notify_all()
        super().server_close()


def stream_state(handler, snapshot):
    """Send the newest snapshot on each tick, with no per-client frame queue."""
    server = handler.server
    if not server.stream_slots.acquire(blocking=False):
        handler.reply(503, {"error": "实时观战连接已满，请稍后重试。"})
        return

    encodings = handler.headers.get("Accept-Encoding", "").lower().split(",")
    compressor = zlib.compressobj(level=1, wbits=31) if "gzip" in map(str.strip, encodings) else None

    def chunk(data):
        handler.wfile.write(f"{len(data):x}\r\n".encode("ascii") + data + b"\r\n")

    def event(data):
        if compressor is not None:
            data = compressor.compress(data) + compressor.flush(zlib.Z_SYNC_FLUSH)
        chunk(data)

    try:
        handler.close_connection = True
        handler.connection.settimeout(2.0)
        handler.send_response(200)
        handler.send_header("Content-Type", "text/event-stream; charset=utf-8")
        handler.send_header("Cache-Control", "no-cache, no-transform")
        handler.send_header("Transfer-Encoding", "chunked")
        handler.send_header("Connection", "close")
        handler.send_header("X-Accel-Buffering", "no")
        handler.send_header("Vary", "Accept-Encoding")
        if compressor is not None:
            handler.send_header("Content-Encoding", "gzip")
        handler.end_headers()
        event(b"retry: 750\n\n")

        previous = None
        while True:
            with server.frames:
                number = server.frame_number
                if server.streams_closing:
                    break
            # snapshot() may briefly take the arena lock. All writes are outside it.
            payload = snapshot()
            if payload is not previous:
                event(b"data: " + payload + b"\n\n")
                previous = payload
            with server.frames:
                changed = server.frames.wait_for(
                    lambda: server.frame_number != number or server.streams_closing, timeout=2.0
                )
            if not changed:
                event(b": heartbeat\n\n")

        if compressor is not None:
            chunk(compressor.flush())
        handler.wfile.write(b"0\r\n\r\n")
    except OSError:
        # A disconnected or stalled client can reconnect without blocking the arena.
        pass
    finally:
        server.stream_slots.release()
