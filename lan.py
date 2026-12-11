"""Find and validate the host IPv4 addresses available for player links."""
from ipaddress import IPv4Address
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import threading


def _windows_addresses():
    # ipconfig also works with the project's reduced, portable Python runtime.
    ipconfig = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32" / "ipconfig.exe"
    try:
        result = subprocess.run(
            [str(ipconfig)], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, check=True, timeout=2,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    # The IPv4 marker and dotted address are ASCII on localized Windows.
    matches = re.findall(
        rb"\bIPv4\b[^:\r\n]*:[ \t]*([0-9]{1,3}(?:\.[0-9]{1,3}){3})\b", result.stdout
    )
    return {address.decode("ascii") for address in matches}


def _interface_addresses():
    if os.name == "nt":
        addresses = _windows_addresses()
        if addresses is not None:
            return addresses
    try:
        records = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
        return {record[4][0] for record in records}
    except OSError:
        return set()


def _routed_address():
    # UDP connect only asks the OS which local interface it would route through.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as route:
            route.connect(("192.0.2.1", 9))
            return route.getsockname()[0]
    except OSError:
        return None


def _bindable(value):
    address = IPv4Address(value)
    if (address.is_loopback or address.is_multicast or address.is_reserved
            or address.packed[0] == 0):
        return False
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.bind((str(address), 0))
        return True
    except OSError:
        return False


class LanAddresses:
    """Recheck active interfaces whenever the teacher asks for invite links."""

    def __init__(self, preferred=None, *, loopback=False):
        self.preferred = str(IPv4Address(preferred)) if preferred is not None else None
        if self.preferred and (loopback or not _bindable(self.preferred)):
            raise ValueError("请用 --lan-ip 指定开房电脑当前已分配、可绑定的非回环 IPv4。")
        self.loopback = loopback
        self._lock = threading.Lock()
        self._selected = None

    def __iter__(self):
        if self.loopback:
            return iter(())
        candidates = _interface_addresses() | {_routed_address(), self.preferred}
        usable = [ip for ip in candidates if ip and _bindable(ip)]
        if not usable:
            with self._lock:
                self._selected = None
            return iter(())

        preferred = self.preferred
        if preferred not in usable:
            # Keep one random selection for the room until its address disappears.
            choices = [ip for ip in usable if not IPv4Address(ip).is_link_local] or usable
            with self._lock:
                if self._selected not in choices:
                    self._selected = secrets.choice(choices)
                preferred = self._selected
        usable.sort(key=lambda ip: (ip != preferred, IPv4Address(ip).is_link_local, IPv4Address(ip)))
        return iter(usable)


def valid_host_header(host, destination, port):
    """Accept a literal address that actually received this TCP connection."""
    addresses = {destination}
    if IPv4Address(destination).is_loopback:
        addresses.add("localhost")
    hosts = {f"{address}:{port}" for address in addresses}
    if port == 80:
        hosts.update(addresses)
    return host.lower() in hosts
