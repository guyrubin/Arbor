/** Run in the browser before a screenshot or a locator has scrolled <main>.
 * The dock and the scrollport both matter. The page itself need not scroll. */
export function atlasOpening(atlas) {
  const main = atlas.closest('main');
  const figure = atlas.querySelector('[data-testid="atlas-figure"]');
  const catalogue = atlas.querySelector('[data-testid="atlas-catalogue"]');
  const bounds = main.getBoundingClientRect();
  const dock = document.querySelector('[data-testid="arbor-line"]')?.getBoundingClientRect();
  const bottom = Math.min(innerHeight, bounds.bottom, dock?.height ? dock.top : Infinity);
  const links = Array.from(figure?.querySelectorAll('ol a[href]') ?? [], link => {
    const r = link.getBoundingClientRect();
    return {
      width: Math.round(r.width), height: Math.round(r.height), bottom: Math.round(r.bottom),
      inView: r.top >= bounds.top - 1 && r.bottom <= bottom + 1
        && r.left >= bounds.left - 1 && r.right <= bounds.right + 1
        && link.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
    };
  });
  return {
    self: atlas.dataset.lens === 'self',
    catalogueClosed: catalogue?.open === false && !!catalogue.querySelector('summary')?.getBoundingClientRect().height,
    indicatorsOnly: !!figure && !figure.querySelector('svg a, svg button, svg [role="button"], svg [tabindex="0"]'),
    top: main.scrollTop, bottom: Math.round(bottom), links,
  };
}

export function atlasOpeningFailures(view, fit) {
  const failures = [];
  if (!view.self) failures.push('Atlas did not open on Myself');
  if (!view.catalogueClosed) failures.push('All topics must be available and closed on entry');
  if (!view.indicatorsOnly) failures.push('the drawing must not duplicate the interactive topic links');
  if (view.links.length !== 5) failures.push('expected five links in the ordered list');
  if (view.links.some(r => r.height < 44 || r.width < 44)) failures.push('topic target smaller than 44 × 44');
  if (fit && (view.top > 1 || view.links.some(r => !r.inView))) {
    failures.push(`fit all five topics on entry above the dock (${view.bottom}px), last bottom ${view.links.at(-1)?.bottom}px, scroll ${view.top}px`);
  }
  return failures;
}
