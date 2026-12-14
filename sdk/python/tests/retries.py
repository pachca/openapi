"""Retries: a 504 with the error code timeout is a search the server stopped
because the query is too heavy, so RetryTransport hands it back at once, while a
504 from a proxy is retried. A response that is not handed back is closed before
the pause: otherwise it keeps its pool connection and the client runs out of them.

Runs with no dependencies: httpx is stubbed, RetryTransport wraps a transport
that answers every request with the same canned response, and the pauses are
recorded instead of slept. Run by open_enums.py, or on its own:

    python3 sdk/python/tests/retries.py
"""

import asyncio
import json
import pathlib
import sys
import types

if "httpx" not in sys.modules:
    stub = types.ModuleType("httpx")
    stub.__getattr__ = lambda name: type(name, (), {})
    sys.modules["httpx"] = stub
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "generated"))

from pachca.utils import RetryTransport  # noqa: E402

SEARCH_TIMEOUT = json.dumps(
    {"errors": [{"key": "system", "value": None, "message": "Search timed out", "code": "timeout", "payload": None}]}
).encode()
OTHER_CODE = json.dumps({"errors": [{"code": "unavailable", "message": "Try later"}]}).encode()
PROXY_PAGE = b"<html>Gateway Timeout</html>"


class CannedRequest:
    def __init__(self, method: str) -> None:
        self.method = method


class CannedResponse:
    def __init__(self, status_code: int, body: bytes) -> None:
        self.status_code = status_code
        self.headers: dict[str, str] = {}
        self._body = body
        self.closed = False

    async def aread(self) -> bytes:
        return self._body

    async def aclose(self) -> None:
        self.closed = True


class RepeatingTransport:
    def __init__(self, status_code: int, body: bytes) -> None:
        self._status_code = status_code
        self._body = body
        self.responses: list[CannedResponse] = []

    async def handle_async_request(self, request: CannedRequest) -> CannedResponse:
        self.responses.append(CannedResponse(self._status_code, self._body))
        return self.responses[-1]

    @property
    def requests(self) -> int:
        return len(self.responses)


def check(condition: bool, message: str) -> None:
    if not condition:
        print(f"retries failed: {message}", file=sys.stderr)
        sys.exit(1)


async def send(method: str, status_code: int, body: bytes) -> tuple[int, int, int]:
    """Requests made, pauses taken and the status handed back."""
    pauses: list[float] = []

    async def record(delay: float) -> None:
        check(inner.responses[-1].closed, f"the response to a retried {status_code} is closed before the pause")
        pauses.append(delay)

    inner = RepeatingTransport(status_code, body)
    real_sleep = asyncio.sleep
    asyncio.sleep = record
    try:
        response = await RetryTransport(inner).handle_async_request(CannedRequest(method))
    finally:
        asyncio.sleep = real_sleep
    check(not response.closed, f"the {status_code} handed back stays open for the caller")
    return inner.requests, len(pauses), response.status_code


async def main() -> None:
    requests, pauses, status = await send("GET", 504, SEARCH_TIMEOUT)
    check(status == 504 and requests == 1 and pauses == 0, f"a 504 with the code timeout is not repeated, got {requests} requests")

    for body in (PROXY_PAGE, OTHER_CODE):
        requests, pauses, status = await send("GET", 504, body)
        check(requests == 4 and pauses == 3, f"a 504 without the code timeout is retried, got {requests} requests for {body!r}")
        requests, _, _ = await send("DELETE", 504, body)
        check(requests == 4, f"DELETE is retried after a 504, got {requests} requests for {body!r}")

    requests, _, _ = await send("POST", 504, PROXY_PAGE)
    check(requests == 1, f"a POST is not repeated after a 504, got {requests} requests")
    # The code decides only for a 504: a 503 that names it is still retried.
    requests, _, _ = await send("GET", 503, SEARCH_TIMEOUT)
    check(requests == 4, f"a 503 is retried whatever its body, got {requests} requests")
    for status_code in (429, 500, 502, 503):
        requests, pauses, _ = await send("GET", status_code, OTHER_CODE)
        check(requests == 4 and pauses == 3, f"a {status_code} is retried, got {requests} requests")
    print("retries ok")


if __name__ == "__main__":
    asyncio.run(main())
