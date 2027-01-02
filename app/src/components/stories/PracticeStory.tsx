import { translate } from "../../lib/i18n";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { kidModeOpenFor } from "../../lib/age/playGate";
import { stockLibraryBookEntries } from "../../lib/bookAssets";
import { publishedBook } from "../../lib/library/books";
import { useTogetherBookEntry } from "../together/StoriesPlanBook";

const themes = new Map([
  ["last-little-sound", { en: "Wind down", he: "להירגע לפני השינה" }],
  ["best-thing-ever", { en: "Imagine together", he: "לדמיין יחד" }],
  ["festival-of-many-flowers", { en: "Try another way", he: "לנסות דרך אחרת" }],
  ["cloud-who-held-it-in", { en: "Make room for feelings", he: "לתת מקום לרגשות" }],
  ["a-tiny-seed", { en: "Notice slow changes", he: "לשים לב לשינויים קטנים" }],
  ["echo-map", { en: "Test an idea", he: "לבדוק רעיון" }],
]);

// The parent's preview is made exclusively from the age-filtered public shelf.
// Never put the conversation, a branch choice or a child's details in the target.
export function practiceStories(child: Parameters<typeof stockLibraryBookEntries>[0], lang: "en" | "he") {
  return stockLibraryBookEntries(child).flatMap(({ book: entry }) => {
    const book = publishedBook(entry.id);
    const theme = themes.get(entry.id);
    if (!book || !theme || !book.parent.together) return [];
    return [{
      theme: theme[lang], title: book.title[lang], practice: book.parent.together[lang],
      choices: book.decision.choices.map(choice => choice.label[lang]),
      target: { view: "library", book: book.id, together: true } as const,
    }];
  });
}

export default function PracticeStory() {
  const { childProfile } = useArbor();
  const { user, firebaseEnabled, loading } = useAuth();
  const { uiLang } = useLanguage();
  const he = uiLang === "he";
  if (!childProfile?.id || !kidModeOpenFor(childProfile) || (firebaseEnabled && (loading || !user))) return null;
  const stories = practiceStories(childProfile, he ? "he" : "en");
  if (!stories.length) return null;
  return <Preview key={JSON.stringify([user?.uid, childProfile.id, uiLang, stories.map(s => s.target.book)])}
    stories={stories} he={he} />;
}

function Preview({ stories, he }: { stories: ReturnType<typeof practiceStories>; he: boolean }) {
  const { openBook, step } = useTogetherBookEntry();
  const lang = he ? "he" : "en";
  return <>
    <details dir={he ? "rtl" : "ltr"} data-practice-story="">
      <summary className="cursor-pointer py-3 font-semibold">{translate(lang, "familyPractice.PracticeStory.practise-together-with-a-story")}</summary>
      {stories.map(s => <details key={s.target.book}>
        <summary className="cursor-pointer py-3">{s.theme}</summary>
        <div className="grid gap-2 pb-3">
          <strong>{s.title}</strong>
          <p>{s.practice}</p>
          <p className="text-sm">{translate(lang, "familyPractice.PracticeStory.choices-in-the-story")} · {s.choices.join(" / ")}</p>
          <button type="button" className="min-h-11 rounded-full border px-4 font-semibold"
            onClick={() => openBook(s.target.book)}>{translate(lang, "familyPractice.PracticeStory.read-together-in-kids-studio")}</button>
        </div>
      </details>)}
    </details>
    {step}
  </>;
}
