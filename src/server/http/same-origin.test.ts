import { describe, expect, it } from "vitest";

import { route } from "./handler";
import { isSameOriginRequest } from "./same-origin";

const post = (headers: Record<string, string>, url = "http://localhost:3005/api/auth/login") =>
  new Request(url, { method: "POST", headers });

describe("same-origin check (CSRF)", () => {
  it("allows safe methods from anywhere", () => {
    const request = new Request("http://localhost:3005/api/auth/me", {
      headers: { origin: "https://evil.example" },
    });
    expect(isSameOriginRequest(request)).toBe(true);
  });

  it("allows a POST whose Origin matches the request or the app URL", () => {
    expect(isSameOriginRequest(post({ origin: "http://localhost:3005" }))).toBe(true);
    expect(
      isSameOriginRequest(
        post({ origin: "https://app.example.com" }, "http://internal:3000/api/x"),
        "https://app.example.com",
      ),
    ).toBe(true);
  });

  it("blocks a cross-site POST", () => {
    expect(isSameOriginRequest(post({ origin: "https://evil.example" }))).toBe(false);
    expect(isSameOriginRequest(post({ origin: "http://localhost:3006" }))).toBe(false);
    expect(isSameOriginRequest(post({ origin: "null" }))).toBe(false);
  });

  it("without Origin, accepts only Sec-Fetch-Site: same-origin", () => {
    expect(isSameOriginRequest(post({}))).toBe(false);
    expect(isSameOriginRequest(post({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isSameOriginRequest(post({ "sec-fetch-site": "same-origin" }))).toBe(true);
  });

  it("route() rejects cross-site mutations with 403 before running the handler", async () => {
    let ran = false;
    const handler = route(async () => {
      ran = true;
      return new Response();
    });
    const response = await handler(post({ origin: "https://evil.example" }), {});
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(ran).toBe(false);
  });

  it("route() can opt out for server-to-server endpoints", async () => {
    const handler = route(async () => new Response("ok"), { allowCrossOrigin: true });
    expect((await handler(post({}), {})).status).toBe(200);
  });
});
