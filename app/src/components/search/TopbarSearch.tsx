/* H03 (Arbor 2.0): RETIRED — not mounted since the Arbor Line became the one search surface.
 * Kept one release with SearchModal.tsx; remove both and their source guards by 2027-01-15. */
/**
 * AP-045 + W2.4: Global search input for the Topbar right-zone (slot 1 of 3).
 *
 * - Opens a results overlay on focus.
 * - B-SHELL-14: renders the SAME result model as SearchModal
 *   (useSearchResults): the static catalogue, then the active child's own
 *   records (matched on-device, never added to searchIndex), then "Ask Arbor
 *   about …" (first when the query ends with "?"). Same query, same rows.
 * - LAZY CONTRACT: the index module is dynamic-import()ed on first open —
 *   only a type import lives here, so catalogs stay out of the initial parse.
 * - Ctrl/Cmd+K is owned by Shell (kid-lock-gated SearchModal hotkey); the
 *   old duplicate listener here was removed so one hotkey has one owner.
 * - Selecting a result deep-links via the existing setActiveTab navigation.
 * - Keyboard dismissable via Escape.
 * - RTL/HE correct: logical CSS properties throughout; overlay anchors are
 *   inline-start/end, not left/right.
 * - No raw hex values — all colours reference index.css tokens.
 * - No AI inference on query — normalized string match only (searchCatalog).
 * - Does NOT touch the bell slot or kid-switcher slot.
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLanguage } from "../../context/LanguageContext";
import { track } from "../../lib/analytics";
import { Icon } from "../ui/Icon";
import { useSearchResults, type SearchRow } from "./useSearchResults";
// v3 IA-05: the sections and the mirror rule are shared with SearchModal.
import { CRUMB_SPOKEN_SEPARATOR, glyphMirror, searchSections } from "./searchSections";
import { SEARCH_FIELD_FOCUS_EVENT } from "./searchSections";

/** AP-045 global search input + results overlay (topbar slot 1). */
export default function TopbarSearch() {
  const { t } = useLanguage();
  const [query, setQuery]       = useState("");
  const [open, setOpen]         = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const inputRef    = useRef<HTMLInputElement>(null);
  const overlayRef  = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Analytics: one search_open per closed→open transition.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) track("search_open", { surface: "desktop" });
    wasOpen.current = open;
  }, [open]);

  // B-SHELL-14: the one result model (catalogue · records · ask), same limits
  // as the modal so the same query returns the same rows on both surfaces.
  const { ordered, kindLabel } = useSearchResults(query, { enabled: open, catalogLimit: 12, recordLimit: 12 });
  // v3 IA-05: grouped by home; the arrow keys, Enter and the option ids follow
  // the order the rows are drawn in.
  const sections = searchSections(ordered);
  const results: SearchRow[] = sections.flatMap((s) => s.rows);

  // B-SHELL-37: Ctrl/Cmd-K at this width lands here — the one desktop search surface.
  useEffect(() => {
    const onFocusRequest = () => { setOpen(true); inputRef.current?.focus(); inputRef.current?.select(); };
    window.addEventListener(SEARCH_FIELD_FOCUS_EVENT, onFocusRequest);
    return () => window.removeEventListener(SEARCH_FIELD_FOCUS_EVENT, onFocusRequest);
  }, []);

  // Reset active index whenever results change.
  useEffect(() => { setActiveIdx(0); }, [results.length]);

  // Close on click outside.
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const navigate = useCallback(
    (entry: SearchRow) => {
      // Analytics carry the kind only — never the query text.
      track("search_result_tap", { kind: entry.kind });
      entry.go();
      setOpen(false);
      setQuery("");
      inputRef.current?.blur();
    },
    []
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
      inputRef.current?.blur();
      return;
    }
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[activeIdx]) navigate(results[activeIdx]);
    }
  };

  // v10: the empty field opens too — it is the jump map and the last kept.
  const showOverlay = open;

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", width: "clamp(170px, 16vw, 230px)", maxWidth: "100%" }}
      aria-label={t("aria.globalSearch")}
    >
      {/* ── Input ────────────────────────────────────────────────────────── */}
      {/* Critic r1 (W2-ASKJB, every 1280 cell): the visible pill was 40 px and
          the input inside it 18 px, so the hit target failed the 44 px floor.
          The whole pill is now a <label> 44 px tall (min-h-11) and the input
          stretches to fill it; the hairline is an inset shadow so it takes no
          height from the input. */}
      <label
        className="flex min-h-11 items-stretch rounded-xl ps-3 pe-0"
        style={{
          width: "100%",
          height: "44px",
          cursor: "text",
          background: "var(--arbor-paper-elevated)",
          boxShadow: open
            ? "inset 0 0 0 1px var(--arbor-clay)"
            : "inset 0 0 0 1px var(--arbor-rule)",
          color: "var(--arbor-faint)",
          fontSize: "var(--t-sm)",
          gap: "8px",
          transition: "box-shadow 0.15s",
          boxSizing: "border-box",
        }}
      >
        <Icon
          name="search"
          size={18}
          chrome
          active={open}
          style={{
            alignSelf: "center",
            color: open ? "var(--arbor-clay)" : "var(--arbor-faint)",
            transition: "color 0.15s",
          }}
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showOverlay}
          aria-controls="topbar-search-results"
          aria-autocomplete="list"
          aria-activedescendant={
            showOverlay && results[activeIdx]
              ? `search-result-${activeIdx}`
              : undefined
          }
          autoComplete="off"
          value={query}
          placeholder={t("top.searchJump")}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className="field-bare arbor-topbar-search-input min-h-11 self-stretch"
          style={{
            flex: 1,
            minWidth: 0,
            height: "100%",
            border: "none",
            outline: "none",
            background: "transparent",
            color: "var(--arbor-ink)",
            fontSize: "var(--t-sm)",
            lineHeight: "1",
            // The scoped ::-webkit-search-cancel-button rule suppresses the
            // native duplicate; appearance on the input alone does not.
            WebkitAppearance: "none",
          }}
        />
        {/* v10: the one search door says its key. Hidden while typing (the
            clear button takes the slot) and when the field is too narrow. */}
        {!query && !open && (
          <kbd aria-hidden="true" lang="en" dir="ltr" className="arbor-search-kbd" style={{ alignSelf: "center", flexShrink: 0, fontFamily: "var(--font-sans)", fontSize: "12px", fontWeight: 600, color: "var(--arbor-muted)", background: "var(--arbor-paper-sunk)", borderRadius: "6px", padding: "2px 6px", whiteSpace: "nowrap" }}>
            {typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘ K" : "Ctrl K"}
          </kbd>
        )}
        {query && (
          <button
            type="button"
            aria-label={t("aria.clearSearch")}
            className="touch-target w-11 h-11 rounded-xl"
            onClick={(e) => { e.preventDefault(); setQuery(""); setOpen(false); inputRef.current?.focus(); }}
            style={{
              alignSelf: "center",
              flexShrink: 0,
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--arbor-faint)",
            }}
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </label>

      {/* ── Results overlay ───────────────────────────────────────────────── */}
      {showOverlay && (
        <div
          ref={overlayRef}
          id="topbar-search-results"
          role="listbox"
          aria-label={t("aria.searchResults")}
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            // v10: the panel grows inward from the field's inline end, so a
            // 500 px panel never leaves the band (the field sits near the end).
            insetInlineEnd: 0,
            // v10: the panel is wider than the field so titles fit (500 px).
            width: "min(500px, calc(100vw - 32px))",
            maxHeight: "min(600px, calc(100dvh - 96px))",
            overflowY: "auto",
            background: "var(--arbor-paper-elevated)",
            border: "1px solid var(--arbor-rule-strong)",
            borderRadius: "14px",
            boxShadow: "0 8px 24px rgba(41,51,63,0.12)",
            zIndex: 9999,
            padding: "6px",
          }}
        >
          {results.length === 0 ? (
            <div
              style={{
                padding: "16px",
                textAlign: "center",
                fontSize: "12px",
                color: "var(--arbor-muted)",
              }}
            >
              {t("sm.noMatches")}
            </div>
          ) : (
            sections.map((section) => (
              <div key={section.key} role={section.group ? "group" : undefined} aria-label={section.group?.label}>
                {/* v3 IA-05: the home's header; the group's aria-label already names it. */}
                {section.group && (
                  <div
                    role="presentation"
                    aria-hidden="true"
                    className="flex items-center gap-2 text-xs font-bold"
                    style={{ padding: "8px 10px 4px", color: "var(--arbor-muted)" }}
                  >
                    <Icon name={section.group.icon} size={18} />
                    <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{section.group.label}</span>
                  </div>
                )}
                {/* v10: the jump map reads as chips under each home, as the
                    board draws it; each chip is still one option in the
                    listbox, so the arrow keys walk them in order. */}
                {section.rows.every((entry) => entry.kind === "jump") ? (
                  <div className="flex flex-wrap gap-1.5" style={{ padding: "2px 8px 8px" }}>
                    {section.rows.map((entry) => {
                      const i = results.indexOf(entry);
                      return (
                        <div
                          id={`search-result-${i}`}
                          key={entry.id}
                          role="option"
                          aria-selected={i === activeIdx}
                          onClick={() => navigate(entry)}
                          onMouseEnter={() => setActiveIdx(i)}
                          className="inline-flex items-center rounded-full"
                          style={{
                            minHeight: "44px",
                            padding: "0 14px",
                            fontSize: "13px",
                            fontWeight: 600,
                            cursor: "pointer",
                            userSelect: "none",
                            color: i === activeIdx ? "var(--arbor-subtab-on-ink)" : "var(--arbor-ink)",
                            background: i === activeIdx ? "var(--arbor-subtab-active)" : "var(--arbor-paper-elevated)",
                            boxShadow: "inset 0 0 0 1px var(--arbor-rule)",
                          }}
                        >
                          {entry.label}
                        </div>
                      );
                    })}
                  </div>
                ) : section.rows.map((entry) => {
                  const i = results.indexOf(entry);
                  return (
                    <div
                      id={`search-result-${i}`}
                      key={entry.kind + ":" + entry.id}
                      data-testid={entry.kind === "ask" ? "search-ask-row" : undefined}
                      role="option"
                      aria-selected={i === activeIdx}
                      onClick={() => navigate(entry)}
                      onMouseEnter={() => setActiveIdx(i)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "8px 10px",
                        minHeight: "44px",
                        borderRadius: "10px",
                        cursor: "pointer",
                        background:
                          i === activeIdx
                            ? "var(--arbor-paper-deep)"
                            : "transparent",
                        transition: "background 0.1s",
                        userSelect: "none",
                      }}
                    >
                      {/* Kind icon — the same glyph + token the modal shows */}
                      <Icon name={entry.icon} size={16} className={glyphMirror(entry.icon)} style={{ color: entry.color, flexShrink: 0 }} />

                      {/* Text block */}
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span
                          style={{
                            display: "block",
                            fontSize: "13px",
                            fontWeight: 700,
                            color: "var(--arbor-ink)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {entry.label}
                        </span>
                        {/* v3 IA-05: a crumb reads "home › destination"; the chevron turns once in Hebrew
                            and stays silent, a hidden separator is spoken in its place. A home's own row
                            has neither crumb nor sub, so it has no second line (IA-05r). */}
                        {(entry.crumb || entry.sub) && <span
                          style={{
                            display: "block",
                            fontSize: "12px",
                            color: "var(--arbor-muted)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {entry.crumb ? entry.crumb.map((part, n) => <span key={n}>{n > 0 && <span className="sr-only">{CRUMB_SPOKEN_SEPARATOR}</span>}{n > 0 && <Icon name="chevron_right" size={14} className="mx-0.5 rtl:-scale-x-100" />}{part}</span>) : entry.sub}
                        </span>}
                      </span>

                      {/* Kind badge (a jump row's group header already says what it is) */}
                      {entry.kind !== "jump" && <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 500,
                          flexShrink: 0,
                          color: entry.color,
                        }}
                      >
                        {kindLabel(entry.kind)}
                      </span>}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
