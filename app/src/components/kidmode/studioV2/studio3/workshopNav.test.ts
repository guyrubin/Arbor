import { expect, it, vi } from "vitest";
import { moveAmongPlaces } from "./workshopNav";

it.each([1, -1])("follows the painted map, in either reading direction (%i)", sign => {
  const tile = (left: number, top: number, width = 48) => ({
    getBoundingClientRect: () => ({ left: left * sign, top, width, height: 48 }),
    focus: vi.fn(),
  });
  const here = tile(0, 0), diagonal = tile(65, 98), across = tile(135, 9);
  const event = { key: sign === 1 ? "ArrowRight" : "ArrowLeft", target: here,
    currentTarget: { querySelectorAll: () => [diagonal, tile(30, 0, 0), here, across] }, preventDefault: vi.fn() };
  const send = (key: string) => moveAmongPlaces({ ...event, key } as unknown as Parameters<typeof moveAmongPlaces>[0]);
  send(event.key);
  expect(across.focus).toHaveBeenCalledOnce();
  send("ArrowDown");
  expect(diagonal.focus).toHaveBeenCalledOnce();
  send("Tab");
  send("ArrowUp");
  expect(event.preventDefault).toHaveBeenCalledTimes(2);
});
