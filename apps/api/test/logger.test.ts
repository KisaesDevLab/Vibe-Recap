import { Writable } from "node:stream";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { loggerOptions, maskUrl } from "../src/logger.js";

const SECRETS = {
  cookie: "recap-sid-cookie-secret",
  setCookie: "set-cookie-session-secret",
  bearer: "bearer-secret-token",
  code: "oidc-authorization-code-secret",
  state: "oidc-state-secret",
  reset: "password-reset-token-secret",
  invite: "invite-token-secret",
  share: "share-link-token-secret",
};

/** Requests through a Fastify app built with the API's real logger options, captured in memory. */
async function logRequests(): Promise<string> {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      lines.push(String(chunk));
      cb();
    },
  });
  const app = Fastify({ logger: { ...loggerOptions("info"), stream } });
  // The SSO callback's shape: sets the session cookie and redirects.
  app.get("/auth/oidc/callback", async (_req, reply) => {
    reply.header("set-cookie", `recap_sid=${SECRETS.setCookie}; HttpOnly`);
    return reply.redirect("/", 302);
  });
  app.get("/api/auth/reset-password/:token", async () => ({ ok: true }));
  app.get("/api/invite/:token", async () => ({ ok: true }));
  app.get("/watch/:token", async () => ({ ok: true }));
  await app.ready();
  try {
    const headers = { cookie: `recap_sid=${SECRETS.cookie}`, authorization: `Bearer ${SECRETS.bearer}` };
    const cb = await app.inject({ url: `/auth/oidc/callback?code=${SECRETS.code}&state=${SECRETS.state}`, headers });
    // The sanity of the test: the secrets really were on the wire.
    expect(cb.statusCode).toBe(302);
    expect(String(cb.headers["set-cookie"])).toContain(SECRETS.setCookie);
    await app.inject({ url: `/api/auth/reset-password/${SECRETS.reset}`, headers });
    await app.inject({ url: `/api/invite/${SECRETS.invite}`, headers });
    await app.inject({ url: `/watch/${SECRETS.share}`, headers });
  } finally {
    await app.close();
  }
  return lines.join("");
}

describe("API request log", () => {
  it("keeps cookies, auth codes and link tokens out of the log", async () => {
    const out = await logRequests();
    expect(out).toContain("request completed");
    for (const [name, secret] of Object.entries(SECRETS)) {
      expect.soft(out, `${name} leaked into the log`).not.toContain(secret);
    }
    const urls = out
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as { req?: { url?: string } })
      .flatMap((e) => (e.req?.url ? [e.req.url] : []));
    expect(urls).toEqual(
      expect.arrayContaining(["/auth/oidc/callback?[redacted]", "/api/auth/reset-password/[token]", "/api/invite/[token]", "/watch/[token]"]),
    );
  });
});

describe("maskUrl", () => {
  it.each([
    ["/api/jobs/1", "/api/jobs/1"],
    ["/api/clients?q=Alex", "/api/clients?[redacted]"],
    ["/watch/abcDEF_-123/video.mp4", "/watch/[token]/video.mp4"],
    ["/api/auth/reset-password/abc", "/api/auth/reset-password/[token]"],
    ["/api/invite/abc?x=1", "/api/invite/[token]?[redacted]"],
  ])("%s -> %s", (input, expected) => {
    expect(maskUrl(input)).toBe(expected);
  });
});
