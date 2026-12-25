import type { KeyboardEvent } from "react";

// Measure the rendered row, not the catalogue index. Rows can end in a
// centred card or one wide card, and the same DOM order mirrors in Hebrew.
export function moveAmongTiles(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
  const { key, currentTarget, target } = event;
  if (!(target instanceof HTMLButtonElement) || !target.matches(".s3-tile")) return;
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
  const tiles = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>("button.s3-tile:enabled"))
    .filter(tile => tile.offsetWidth > 0);
  const x = (tile: HTMLButtonElement) => tile.offsetLeft + tile.offsetWidth / 2;
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  const direction = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
  const distance = (tile: HTMLButtonElement) => Math.abs(x(tile) - x(target));
  const byRow = (a: HTMLButtonElement, b: HTMLButtonElement) =>
    direction * (a.offsetTop - b.offsetTop) || distance(a) - distance(b);
  const next = key === "Home" ? tiles[0] : key === "End" ? tiles[tiles.length - 1]
    : tiles.filter(tile => vertical
      ? direction * (tile.offsetTop - target.offsetTop) > 0
      : tile.offsetTop === target.offsetTop && direction * (x(tile) - x(target)) > 0)
      .sort(byRow)[0];
  if (!next) return; // Native scrolling remains available at the edge of a room.
  event.preventDefault();
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
}
