import { afterEach, expect, it, vi } from "vitest";
import { authHeaders } from "../api";
import { composePlan } from "./planApi";

afterEach(() => vi.unstubAllGlobals());

it("one content type, whatever the caller's spelling: a doubled one is a body the server cannot read", async () => {
  for (const extra of [{}, { "content-type": "application/json" }, { "Content-Type": "application/json" }] as Record<string, string>[]) {
    expect(new Headers(await authHeaders(extra)).get("content-type")).toBe("application/json");
  }
  expect(new Headers(await authHeaders({ "content-type": "text/plain" })).get("content-type")).toBe("text/plain");
});

it("approving a Challenge plan sends a body the server reads", async () => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ doc: {}, why: "" }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  await composePlan("kid-1", { pattern: "plan-dropoff", lang: "en" } as never);
  const init = fetchMock.mock.calls[0]![1];
  expect(new Headers(init.headers as Record<string, string>).get("content-type")).toBe("application/json");
  expect(JSON.parse(String(init.body)).pattern).toBe("plan-dropoff");
});
