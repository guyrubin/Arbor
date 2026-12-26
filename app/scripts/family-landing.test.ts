import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { trialLanguage } from "../src/lib/trialEntry";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const languages = ["en", "he", "fr", "de", "nl"];
const path = (lang: string) => `/marketing/arbor-marketing-landing-page-${lang}.html`;
const origin = "https://arborparentingapp.com";

describe("family landing and adult handoff", () => {
  it("ships the generated pages, including both Hebrew entry points", () => {
    execFileSync(process.execPath, [fileURLToPath(new URL("./localize-marketing.mjs", import.meta.url)), "--check"]);
  });

  it.each(languages)("keeps %s discoverable and sends adults to a supported trial language", lang => {
    const html = read("public" + path(lang));
    const expected = origin + path(lang);
    expect(html).toContain(`<html lang="${lang}" dir="${lang === "he" ? "rtl" : "ltr"}">`);
    expect(html).toContain(`rel="canonical" href="${expected}"`);
    expect(html).toContain(`property="og:url" content="${expected}"`);
    expect(read("public/sitemap.xml")).toContain(`<loc>${expected}</loc>`);
    for (const code of languages) {
      expect(html).toContain(`hreflang="${code}" href="${origin}${path(code)}"`);
    }
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)![1]);
    expect(graph).toMatchObject({ url: expected, inLanguage: lang, about: { name: "Arbor", inLanguage: ["en", "he"] } });
    const first = html.slice(0, html.indexOf('id="worlds"'));
    expect([...first.matchAll(/data-experience="([^"]+)"/g)].map(m => m[1])).toEqual(["family-assistant", "parenting", "studio"]);
    expect(html).not.toMatch(/\bundefined\b/);
    expect(html).not.toMatch(/Arbor Family\b|\/bop\/|GobGob|hero avatar|child’s own photos/i);
    const links = [...html.matchAll(/data-entry-slot="([^"]+)" href="([^"]+)"/g)];
    expect(links.map(m => m[1])).toEqual(expect.arrayContaining(["hero", "header", "offer"]));
    for (const [, slot, href] of links) {
      const link = new URL(href.replaceAll("&amp;", "&"), origin);
      expect(link.origin + link.pathname).toBe(origin + "/");
      expect(trialLanguage(link.search)).toBe(lang === "he" ? "he" : "en");
      expect(link.searchParams.get("utm_content")).toBe(`${lang}_${slot}`);
    }
  });

  it("keeps legacy Israel campaign links on the canonical Hebrew app and away from clinical promises", () => {
    const html = read("public/marketing/arbor-il.html");
    expect(html).toContain(`rel="canonical" href="${origin}${path("he")}"`);
    expect(html).not.toMatch(/arborprd-westeu|web\.app|הדרך שבה אנשי המקצוע|ציון הגייה|ציון דיבור|מומחה אמיתי/);
    expect(html.match(/<dialog class="trip-demo"[\s\S]+?<\/dialog>/)?.[0].match(/<section\b/g)).toHaveLength(6);
    const links = [...html.matchAll(/data-entry-slot="([^"]+)" href="([^"]+)"/g)];
    expect(links.map(m => m[1])).toEqual(expect.arrayContaining(["header","hero","demo","guide","kids","offer","plus","final","bar"]));
    for (const [, slot, href] of links) {
      const target = new URL(href.replaceAll("&amp;", "&"), origin + "/marketing/arbor-il.html");
      expect(target.origin + target.pathname).toBe(origin + "/");
      expect(trialLanguage(target.search)).toBe("he");
      expect(target.searchParams.get("utm_content")).toBe(`he_${slot}`);
    }
  });

  it("keeps both store listings consistent with the parent purchase and the submission pack", () => {
    const apple = "ios/App/fastlane/metadata/en-US/";
    const google = "android/fastlane/metadata/android/en-US/";
    const listing = read(apple + "description.txt").trim();
    expect(listing).toBe(read(google + "full_description.txt").trim());
    expect(read(apple + "release_notes.txt")).toBe(read(google + "changelogs/1.txt"));
    const pack = read("STORE-SUBMISSION.md").replace(/^> ?/gm, "");
    expect(pack).toContain(listing);
    for (const term of ["Family Assistant", "Parenting", "Kids Studio", "Arbor Plus"]) expect(listing).toContain(term);
    const fields: [string, number][] = [
      [apple + "subtitle.txt", 30], [google + "short_description.txt", 80], [apple + "promotional_text.txt", 170],
      [apple + "keywords.txt", 100], [apple + "description.txt", 4000],
    ];
    for (const [file, limit] of fields) {
      const text = read(file).trim();
      expect(text.length).toBeGreaterThan(0);
      expect(text.length).toBeLessThanOrEqual(limit);
      expect(pack).toContain(text);
      expect(text).not.toMatch(/Arbor Family\b|avatar|likeness|GobGob/i);
    }
  });
});
