/** Painted home (28 Dec 2026): the Arbor Line rests behind one Ask button (the end of the
 * phone's tab bar, the foot of the page on a desktop). These are the scripts' one way in. */
export const ASK_BUTTON = '[data-testid^="ask-button-"]';
/** What takes focus back when the conversation closes: the Ask button, or the open Line's field. */
export const LAUNCHER = `${ASK_BUTTON}, [data-testid="line-input"]`;
export const launcher = (page) => page.locator(LAUNCHER).filter({ visible: true }).first();
/** Opens the Line as a parent does, when it is not already open; resolves to its field. */
export async function openLine(page) {
  const input = page.locator('[data-testid="line-input"]');
  if (!await input.isVisible()) {
    await page.locator(ASK_BUTTON).filter({ visible: true }).first().click();
    await input.waitFor({ state: 'visible' });
  }
  return input;
}
