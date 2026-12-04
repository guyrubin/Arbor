/**
 * KS3 Stream G: with Firebase configured, the valley's Continue card reads creations only for a
 * real signed-in owner on the remote store (the souvenirs' rule, shared as kidStoreAccess).
 * Signed out, the sandbox uid, or a client without a remote store: nothing to continue.
 * Synthetic data only.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ user: null as { uid: string } | null, remote: true, rows: [] as unknown[] }));
vi.mock("../../../lib/firebase", () => ({ firebaseEnabled: true }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: h.user }) }));
vi.mock("../../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: h.rows, loaded: true, confirmed: true, error: false, remote: h.remote, isCurrent: () => true, upsert: async () => {} }) }));

import { useConfirmedStudioCreations } from "./studioCreations";
import { useKidSouvenirs } from "../rewards/useKidSouvenirs";

const CLOTH = (ownerId: string) => ({ id: "textile", ownerId, childId: "synthetic-child", creation: { kind: "textile", cloth: "linen", motifs: [{ flower: "daisy", cell: 0, thread: 0 }] } });
function Probe() {
  const made = useConfirmedStudioCreations("synthetic-child");
  const souvenirs = useKidSouvenirs("synthetic-child");
  return <i data-made={made.items.map((item) => item.creation.kind).join(",")} data-souvenirs={String(souvenirs.loaded)} />;
}
const read = () => {
  const html = renderToStaticMarkup(<Probe />);
  return { made: /data-made="([^"]*)"/.exec(html)![1], souvenirs: /data-souvenirs="([^"]*)"/.exec(html)![1] };
};

beforeEach(() => { h.user = null; h.remote = true; h.rows = []; });

describe("useConfirmedStudioCreations with Firebase on (kidStoreAccess)", () => {
  it("signed out: no creation to continue", () => {
    h.rows = [CLOTH("local")];
    expect(read()).toEqual({ made: "", souvenirs: "false" });
  });
  it("the sandbox uid: no creation to continue", () => {
    h.user = { uid: "local-sandbox" }; h.rows = [CLOTH("local-sandbox")];
    expect(read()).toEqual({ made: "", souvenirs: "false" });
  });
  it("no remote store: no creation to continue", () => {
    h.user = { uid: "synthetic-owner" }; h.remote = false; h.rows = [CLOTH("synthetic-owner")];
    expect(read()).toEqual({ made: "", souvenirs: "false" });
  });
  it("a real owner on the remote store: the owner's cloth is offered", () => {
    h.user = { uid: "synthetic-owner" }; h.rows = [CLOTH("synthetic-owner")];
    expect(read()).toEqual({ made: "textile", souvenirs: "true" });
  });
  it("a real owner never sees another owner's row", () => {
    h.user = { uid: "synthetic-owner" }; h.rows = [CLOTH("someone-else")];
    expect(read().made).toBe("");
  });
});
