import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { availableHardMomentCards } from "../../content/selectCards";
import { en, he } from "../../lib/i18n";

/**
 * B-ASKJB-39 (web half) — the hard-moment sheet is one tap from every parent
 * screen through the floating launcher. It shares the gate every door uses
 * (a pilot guide fits this child and language), opens the ONE sheet (openHardMomentNow) and keeps the calm rules:
 * the launcher's neutral button style, no "SOS", no alarm colour.
 *
 * H03 re-pin: the launcher became the Arbor Line. The gate stays in CompanionWorkspace; the
 * door (same testid, same one sheet) is the Line's quiet button beside the Knows chip.
 * S2 re-pin (SHELL-08, A-System §2/§5): the boards draw no heart in the resting bar, so the
 * door moved, behind the same gate, to a quiet option beside "Arbor suggests" and a quick row
 * ("A hard moment") under the empty, focused Line. Same testid, same one sheet.
 */
const src = readFileSync(path.resolve(__dirname, "CompanionWorkspace.tsx"), "utf8");
const line = readFileSync(path.resolve(__dirname, "../line/ArborLine.tsx"), "utf8");
const lineCss = readFileSync(path.resolve(__dirname, "../line/arborLine.css"), "utf8");
const door = line.slice(line.indexOf('data-testid="launcher-hard-moment"') - 400, line.indexOf('data-testid="launcher-hard-moment"') + 400);

describe("B-ASKJB-39 — the launcher's hard-moment door", () => {
  it("renders behind the shared gate on every parent screen, Now included (v4: one door, everywhere)", () => {
    expect(line).toContain('data-testid="launcher-hard-moment"');
    expect(src).toContain("hardMomentDoor={hardMomentDoor}");
    expect(src).not.toContain("activeTab !== \"overview\" && hardMomentDoor");
    expect(src).toMatch(/availableHardMomentCards\(\{ now: at, ageMonths: ageMonthsFromProfile\(childProfile, at\)/);
    expect(door).toMatch(/\{hardMomentDoor && \(\s*<button/);
    expect(line).toMatch(/\.\.\.\(hardMomentDoor \? \[\{ id: "hard" as const, icon: "favorite", label: lc\("quick\.hard"\), go: \(\) => onHardMoment\(\) \}\] : \[\]\)/);
    expect(door).not.toContain('activeTab !== "overview"');
    // Now no longer duplicates it in its glance.
    const now = readFileSync(path.resolve(__dirname, "NowView.tsx"), "utf8");
    expect(now).not.toContain("openHardMomentNow()");
  });

  it("opens the one shared sheet, in the launcher's neutral style, never 'SOS'", () => {
    expect(src).toContain("onHardMoment={() => openHardMomentNow()}");
    expect(door).toContain("onClick={onHardMoment}");
    expect(door).toContain('className="arbor-line-hard"');
    expect(door).not.toMatch(/SOS|danger|alert|--arbor-(?:peach|pink|red)/i);
    // Quiet: an outline glyph on no fill, never the Line's one filled button.
    const rule = /\.arbor-line-hard \{[^}]*\}/.exec(lineCss)?.[0] ?? "";
    expect(rule).toContain("background: transparent");
    expect(rule).not.toMatch(/--arbor-(?:peach|pink|red)/);
    expect(en["companion.input.hard-moment"]).toBe("A hard moment?");
    expect(he["companion.input.hard-moment"]).toBe("רגע קשה?");
    expect(`${en["companion.input.hard-moment-aria"]} ${he["companion.input.hard-moment-aria"]}`).not.toMatch(/SOS/i);
  });

  it("the gate is real: after the pilot window no guide is available (the door hides)", () => {
    const farFuture = new Date("2030-01-01T12:00:00Z");
    expect(availableHardMomentCards({ now: farFuture, ageMonths: 48, locale: "en" })).toHaveLength(0);
  });
});
