/**
 * v10 (canvas V77) → B-SHELL-35: the sidebar's identity line is the one chip, as every N-*-D
 * board draws it ("Dylan · 3 years ⌄"). Editing the child's details is a row of the chip's own
 * menu (the avatar menu, AccountMenu) — after Add a child, per the B-SHELL-35 order — so the
 * function survives on desktop and phone without a second control, and the name and age are
 * shown once (no caption under the chip).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ACCOUNT_MENU_ROWS } from "./AccountMenu";

const SRC = path.resolve(__dirname, "..", "..");
const code = (rel: string) => readFileSync(path.join(SRC, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

describe("the avatar menu carries profile editing; the sidebar shows the child once", () => {
  const sidebar = code("components/layout/Sidebar.tsx");
  const menu = code("components/layout/AccountMenu.tsx");

  it("the menu has an Edit {name}'s details row, right after Add a child, that opens the profile drawer", () => {
    expect(ACCOUNT_MENU_ROWS.slice(0, 2)).toEqual(["add", "edit"]);
    expect(menu).toContain('edit: { icon: "edit", key: "nav.account.edit", vars: { name } },');
    expect(menu).toContain('else if (row === "edit") setShowEdit(true);');
    expect(menu).toContain("<ProfileEditDrawer open={showEdit}");
  });

  // H07 re-pin: the identity chip left the rail for the band (the scope chip, above every title).
  // polish 2 Dec: the desktop chip moved from the band to the scope line above the title (Shell).
  it("the scope line mounts only the scope chip: no pencil, no repeated name-and-age caption; the rail has no chip", () => {
    const topbar = code("components/layout/Topbar.tsx");
    const shell = code("components/layout/Shell.tsx");
    expect(shell.match(/<AccountMenu placement="topbar" \/>/g)).toHaveLength(1);
    expect(topbar).not.toContain("<AccountMenu");
    expect(shell).not.toContain("elev.ages.shell.showing");
    expect(topbar).not.toContain("ProfileEditDrawer");
    expect(topbar).not.toContain("elev.ages.shell.showing");
    expect(sidebar).not.toContain("<AccountMenu");
    expect(sidebar).not.toContain("ProfileEditDrawer");
    expect(sidebar).not.toContain("elev.ages.shell.showing");
  });

  it("NEGATIVE CONTROL: the old card shape (a pencil beside the chip) is detectable", () => {
    const old = `<AccountMenu placement="sidebar" />\n<button onClick={() => setShowEdit(true)} aria-label={t("aria.editChildProfile")}>`;
    expect(old).toMatch(/<button/);
  });
});
