import assert from "node:assert/strict";
import type { Socket } from "node:net";
import test from "node:test";
import {
  LoginGuard,
  clientIp,
  isTrustedProxyAddress,
} from "../../server/login-guard";

function mockRequest(
  remoteAddress: string,
  headers: Record<string, string> = {},
) {
  return {
    headers,
    socket: { remoteAddress } as Socket,
  };
}

test("clientIp ignores spoofed forwarding headers from untrusted public sockets", () => {
  assert.equal(isTrustedProxyAddress("203.0.113.50"), false);
  const ip = clientIp(
    mockRequest("203.0.113.50", {
      "x-real-ip": "1.1.1.1",
      "x-forwarded-for": "8.8.8.8, 9.9.9.9",
    }),
  );
  assert.equal(ip, "203.0.113.50");
});

test("clientIp prevents X-Forwarded-For prepending spoofing behind local/Docker reverse proxy", () => {
  assert.equal(isTrustedProxyAddress("172.18.0.3"), true);
  assert.equal(isTrustedProxyAddress("::ffff:127.0.0.1"), true);

  // X-Real-IP explicitly set by Nginx wins
  assert.equal(
    clientIp(
      mockRequest("172.18.0.3", {
        "x-real-ip": "198.51.100.24",
        "x-forwarded-for": "1.2.3.4, 198.51.100.24",
      }),
    ),
    "198.51.100.24",
  );

  // Without X-Real-IP, takes the rightmost appended hop rather than attacker-controlled prefix
  assert.equal(
    clientIp(
      mockRequest("127.0.0.1", {
        "x-forwarded-for": "100.64.0.1, 100.64.0.2, 198.51.100.99",
      }),
    ),
    "198.51.100.99",
  );
});

test("LoginGuard locks after 5 failures in window and enforces bounded memory capacity", () => {
  const guard = new LoginGuard(4);
  const baseTime = 1_700_000_000_000;

  for (let i = 0; i < 4; i++) {
    guard.recordFailure("198.51.100.10|admin", baseTime + i * 1000);
    assert.equal(
      guard.lockedSeconds("198.51.100.10|admin", baseTime + i * 1000),
      0,
    );
  }
  guard.recordFailure("198.51.100.10|admin", baseTime + 5000);
  assert.equal(
    guard.lockedSeconds("198.51.100.10|admin", baseTime + 5000),
    600,
  );

  // Flood with random keys: size never exceeds maxEntries (4)
  for (let i = 0; i < 20; i++) {
    guard.recordFailure(`203.0.113.${i}|user${i}`, baseTime + 10_000 + i);
    assert.ok(guard.size <= 4, `expected size <= 4, got ${guard.size}`);
  }
});
