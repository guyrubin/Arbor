/** B-BOOK-31: mounted component-only identity fixture. No account, storage, provider or private art. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PreviewProvider, useLanguage } from './adapters';
import { HERO_STORIES } from '../../src/lib/heroJourneys';
import { KidBookCover } from '../../src/components/kidmode/KidBookCover';
import { StoryArtwork } from '../../src/components/stories/StoryArtwork';
import { JOSEPH_STORY_ART } from '../../src/lib/storyPlateArt';

type Identity = 'A' | 'B' | 'none';
function Review() {
  const { uiLang } = useLanguage();
  const [identity, setIdentity] = useState<Identity>('A');
  const own = identity === 'none' ? undefined : '/synthetic-book-identity/' + identity + '-portrait.svg';
  const figure = identity === 'none' ? undefined : '/synthetic-book-identity/' + identity + '-figure.svg';
  return <main className="arbor-play" data-kid-studio="" data-identity-review={identity} dir={uiLang === 'he' ? 'rtl' : 'ltr'}>
    <nav aria-label="Synthetic identity fixture">{(['A', 'B', 'none'] as const).map(id =>
      <button type="button" key={id} data-identity-select={id} onClick={() => setIdentity(id)}>{id}</button>
    )}</nav>
    {(['row', 'grid'] as const).map(layout => <section key={layout} data-identity-layout={layout}
      style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, maxWidth: 360 }}>
      {['joseph-and-his-brothers', 'noahs-ark'].map(id => {
        const story = HERO_STORIES.find(item => item.id === id)!;
        return <KidBookCover key={id} storyId={id} title={uiLang === 'he' ? story.titleHe : story.title}
          pack={story.pack} theme="film3d" layout={layout} eager readLabel={uiLang === 'he' ? 'נקרא' : 'Read'}
          onOpen={() => {}} hero={own ? <img src={own} alt="" /> : undefined} figure={figure} />;
      })}
    </section>)}
    {/* StoryArtwork is absolute-positioned; scope it to its real reader-like frame. */}
    <section style={{ position: 'relative', width: 'min(100%, 360px)', height: 300 }}>
      <StoryArtwork art={JOSEPH_STORY_ART.pages.growth} lang={uiLang} heroUrl={own} heroName="Synthetic" />
    </section>
  </main>;
}
export function mountBookIdentityReview(root: HTMLElement) {
  createRoot(root).render(<PreviewProvider><Review /></PreviewProvider>);
}
