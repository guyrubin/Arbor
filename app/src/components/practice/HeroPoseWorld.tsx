import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { MascotSay, ProgressPips, PlayButton, Celebrate } from "../ui/playkit";
import { GameFinish, GameShell } from "../kidmode/game/GameShell";
import { HeroAvatar } from "../ui/HeroAvatar";
import { useArcadeLogger } from "../../practice/useArcadeLogger";
import { poseStoryCards, selectPoseStory } from "../../practice/newGames";
import { dayKey } from "../../practice/signals";
import { SpeakButton } from "../ui/SpeakButton";
import { useLanguage } from "../../context/LanguageContext";
import { isKidModeActive, noteKidActivity } from "../../lib/kidModeGate";
import "./studioPractice.css";

/* Hero Pose — copy the hero's action pose. A gross-motor / body-imitation game:
   the hero shows a pose, the child strikes it, the grown-up confirms. Logs a
   "pose" event (domain: social — imitation/body awareness). On-device camera
   pose detection is a later enhancement; v1 is grown-up confirmed.
   H23 (KS-Studio "Play depth"): a sitting is a POSE STORY — four poses with a
   beginning, a middle and an end ("Be a tree in the wind"); Play again opens the
   next story. No stars: the end is the story's own last line. */

/** Polish 2 Dec: the four step colours of KS-Studio's pose strip (green, blue, violet, navy). */
const POSE_STRIP_TONES = ["var(--arbor-green-ink)", "var(--arbor-clay)", "var(--arbor-lav-ink)", "var(--arbor-ink)"] as const;

export default function HeroPoseWorld() {
  const { first, log } = useArcadeLogger();
  const { t, uiLang } = useLanguage();
  const [idx, setIdx] = useState(0);
  const [cheer, setCheer] = useState(false);
  const [sessionSeed, setSessionSeed] = useState(0);
  const advanceTimerRef = useRef<number | null>(null);
  const story = useMemo(() => selectPoseStory(`${dayKey(new Date())}:${first}`, sessionSeed), [first, sessionSeed]);
  const poses = useMemo(() => poseStoryCards(story), [story]);
  const storyLang = uiLang === "he" ? "he" : "en";
  const storyTitle = story.title[storyLang];

  useEffect(() => () => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
  }, []);

  // B-KID-74: Hero Pose on the one kid game shell (bar title + hear-it of the
  // invitation and this pose's cue; poses as dots; GameFinish at the end).
  const kid = isKidModeActive();
  const done = idx >= poses.length;
  const playAgain = () => { setSessionSeed((seed) => seed + 1); setIdx(0); setCheer(false); };
  if (done && kid) {
    return (
      <GameShell worldId="pose" title={t("elev.kids.pose.title")}>
        <GameFinish
          title={storyTitle}
          subtitle={story.end[storyLang]}
          onPlayAgain={playAgain}
          playAgainLabel={t("elev.kids.pose.again")}
          homeLabel={t("kidGame.home")}
        />
      </GameShell>
    );
  }
  if (done) {
    return (
      <Celebrate title={storyTitle} subtitle={story.end[storyLang]}>
        <PlayButton onClick={() => { setSessionSeed((seed) => seed + 1); setIdx(0); setCheer(false); }}>{t("elev.kids.pose.again")}</PlayButton>
      </Celebrate>
    );
  }

  const pose = poses[idx];
  const isHebrew = uiLang === "he";
  const poseName = isHebrew ? pose.nameHe : pose.name;
  const poseCue = isHebrew ? pose.cueHe : pose.cue;
  const adaptedCue = isHebrew ? pose.adaptedCueHe : pose.adaptedCue;
  // KID-09: the read-aloud control speaks the invitation AND this pose's cue,
  // so a pre-reader can play without a grown-up reading the card out.
  const storyLine = story.steps[idx]?.line[storyLang] ?? "";
  const didIt = () => {
    log("pose", "social", { correct: true, meta: pose.id });
    // B-KID-51 (KC-08): ONE kid activity per finished sitting — the
    // last pose of the set, never per pose. A COUNT, a no-op outside Kid Mode.
    if (idx + 1 >= poses.length) noteKidActivity();
    setCheer(true);
    advanceTimerRef.current = window.setTimeout(() => { setCheer(false); setIdx((i) => i + 1); }, 1000);
  };

  return (
    <GameShell
      worldId="pose"
      title={t("elev.kids.pose.title")}
      // H23: the story names the sitting (four poses, not "six").
      instruction={storyTitle}
      hearIt={`${storyLine} ${poseCue} ${adaptedCue}`}
      eyebrow={storyTitle}
      mood="cheer"
      heroDecorative
      action={<SpeakButton text={`${storyLine} ${poseCue} ${adaptedCue}`} lang={uiLang} label={t("elev.play.speak.label")} size="md" className="min-w-[44px] min-h-[44px] justify-center" />}
      // Polish 2 Dec: in Kid Mode the pose strip below carries the place in the story.
      progress={kid ? undefined : { index: idx, total: poses.length }}
    >
      {!kid && <ProgressPips total={poses.length} current={idx} tone="sky" />}
      {/* Polish 2 Dec (KS-Studio, Hero Pose): the story's four poses in a row, as the
          board draws them — each pose's picture on its own colour (never a numeral:
          kid progress is pictures and dots), the one to do now ringed. */}
      {kid && (
        <ol data-pose-strip="" aria-hidden="true" className="grid grid-cols-4 gap-1.5 list-none m-0 rounded-[20px] px-2 py-3" style={{ background: "color-mix(in srgb, var(--arbor-sky) 10%, var(--arbor-paper-elevated))" }}>
          {poses.map((p, i) => (
            <li key={`${p.id}-${i}`} className="flex flex-col items-center gap-1" style={{ opacity: i > idx ? 0.55 : 1 }}>
              <span
                className="grid place-items-center rounded-full text-[22px] leading-none"
                style={{
                  width: 44,
                  height: 44,
                  background: POSE_STRIP_TONES[i % POSE_STRIP_TONES.length],
                  boxShadow: i === idx ? "0 0 0 3px var(--arbor-paper-elevated), 0 0 0 6px var(--arbor-clay)" : undefined,
                }}
              >
                {p.emoji}
              </span>
              <span dir="auto" className="text-center text-[11.5px] font-bold leading-tight" style={{ color: "var(--studio-graphite)" }}>{isHebrew ? p.nameHe : p.name}</span>
            </li>
          ))}
        </ol>
      )}

      <div className={kid ? "studio-practice-stage studio-practice-stage--pose" : "rounded-[var(--play-radius)] p-6 text-center comic-panel"} style={kid ? undefined : { background: "var(--arbor-sky-soft)" }}>
        {/* M1 — the hero DEMONSTRATES the pose. This pairing (hero beside the
            pose glyph) is the game's whole fiction: "my hero shows it, I copy
            it". The kids-world branch dropped the avatar and left the glyph
            alone, so the world named Hero Pose had no hero in it. Restored via
            the shared <HeroAvatar> (context-driven, Sprout when there is no
            hero) — no per-game resolver, no new component. Round 2: it is the
            ONE hero announced on this screen (the header cameo goes decorative
            above), and its accessible name is the instruction, not a second
            reading of the child's identity. */}
        {/* H23: the story's own line for this pose — the beginning, middle or end. */}
        <p data-pose-story-line="" dir="auto" className="text-[18px] font-extrabold mb-3" style={{ fontFamily: kid ? "var(--studio-font)" : "var(--font-display)", color: kid ? "var(--studio-graphite)" : "var(--arbor-ink)" }}>{storyLine}</p>
        <div className="flex flex-wrap items-center justify-center gap-4 mb-3">
          <HeroAvatar size={88} mood="cheer" alt={t("elev.kids.pose.heroAlt", { name: first, pose: poseName })} />
          <span className="text-[34px] leading-none" aria-hidden="true">{pose.emoji}</span>
        </div>
        <h2 className="font-black text-[26px]" style={{ fontFamily: kid ? "var(--studio-font)" : "var(--font-display)", color: kid ? "var(--studio-graphite)" : "var(--arbor-sky-ink)" }}>{poseName}</h2>
        <p className="text-[15px] font-bold mt-1" style={{ color: "var(--arbor-ink-soft)" }}>{poseCue}</p>
        <p className="play-story-caption text-[13px] font-semibold mt-3">{adaptedCue}</p>
      </div>

      {cheer ? (
        <MascotSay mood="proud" tone="clay">{t("elev.kids.pose.cheer", { name: first })} ✋</MascotSay>
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <PlayButton onClick={didIt} tone="sky">{t("elev.kids.pose.didIt")}</PlayButton>
          <PlayButton variant="ghost" onClick={() => setIdx((i) => i + 1)}>{t("elev.kids.pose.skip")}</PlayButton>
        </div>
      )}

      {!kid && (
      <p className="flex items-center justify-center gap-1.5 text-[12px] font-bold" style={{ color: "var(--arbor-muted)" }}>
        <Icon name="accessibility_new" size={14} /> {t("elev.kids.pose.support")}
      </p>
      )}
    </GameShell>
  );
}
