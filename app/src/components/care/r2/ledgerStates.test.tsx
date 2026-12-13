/**
 * DS 2030 (DS-Spec › Share states, System states): the Care ledger says
 * "Checking…" while ongoing access is read (never "No ongoing access" before
 * it knows), offers one retry when reading fails, names a live grant
 * "Access active" and keeps a stopped grant as "Access stopped" with its time.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translate } from "../../../lib/i18n";
import type { ShareGrant } from "../../../types";

const h = vi.hoisted(() => ({ locale: "en" as "en" | "he" }));
vi.mock("../../../context/LanguageContext", () => ({
  useLanguage: () => ({ uiLang: h.locale, t: (key: string, vars?: Record<string, string | number>) => translate(h.locale, key, vars) }),
}));

import LedgerCard from "./LedgerCard";
import { careR2Copy } from "./careR2Copy";

const grant = (over: Partial<ShareGrant>): ShareGrant => ({
  id: "g1", childId: "c-syn", ownerUid: "u1", recipientEmail: "slp@example.test", role: "viewer", createdAt: "2026-12-01T10:00:00.000Z", ...over,
} as ShareGrant);
const render = (access: Parameters<typeof LedgerCard>[0]["access"], onRetry?: () => void) =>
  renderToStaticMarkup(<LedgerCard childName="Dylan" rows={[]} access={access} onStop={async () => {}} onPeople={() => {}} onRetry={onRetry} />);

describe.each(["en", "he"] as const)("%s: the ledger's honest states", (lang) => {
  const c = () => careR2Copy(lang).ledger;
  it("loading: a checking line and skeleton rows, no empty or 'no access' claim", () => {
    h.locale = lang;
    const html = render({ state: "loading" });
    expect(html).toContain(c().loading);
    expect(html).toContain('data-testid="care-ledger-loading"');
    expect(html).not.toContain(c().live(0));
    expect(html).not.toContain('data-testid="care-ledger-empty"');
  });
  it("failed: says what happened and offers one retry", () => {
    h.locale = lang;
    const html = render({ state: "failed" }, () => {});
    expect(html).toContain(c().unavailable);
    expect(html).toContain('data-testid="care-ledger-retry"');
    expect(html).not.toContain(c().live(0));
  });
  it("a live grant is 'Access active' with Stop; a stopped one keeps its row as 'Access stopped', without Stop", () => {
    h.locale = lang;
    const html = render({ state: "ready", grants: [grant({}), grant({ id: "g2", revokedAt: "2026-12-10T09:30:00.000Z" })] });
    expect(html).toContain(c().kind.access);
    expect(html).toContain(c().kind.stopped);
    expect(html.match(/data-testid="care-ledger-stop"/g)).toHaveLength(1);
    expect(html).toContain('data-kind="stopped"');
  });
});
