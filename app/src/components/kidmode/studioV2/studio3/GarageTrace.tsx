import { useLayoutEffect, useRef, type ReactNode } from "react";
import { garageOutcome, GARAGE_RUN_MS, type GarageBuild } from "./garageRules";
import { trajectory, trialWords } from "./garageTrials";
import "./garageTrace.css";

export function TrialCar({ build, phase, children }: {
  build: GarageBuild; phase: "ready" | "driving" | "done"; children: ReactNode;
}) {
  const node = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const car = node.current;
    if (!car || phase === "ready" || !car.animate) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const outcome = garageOutcome(build);
    const frames = trajectory(build).map(({x,y,angle,t}) => ({
      offset: t, left: (x - 6.5) + "%", bottom: (100 - y) + "%", rotate: angle + "deg",
      opacity: outcome === "splash" && t > .78 ? .3 : 1,
    }));
    const motion = car.animate(frames, {
      duration: reduced || phase === "done" ? 0 : GARAGE_RUN_MS[outcome] - 100,
      fill: "forwards", easing: "linear",
    });
    return () => motion.cancel();
  }, [phase, build]);
  return <span className="s3-racer" data-trial-car="" ref={node}>{children}</span>;
}

const route = (build: GarageBuild) => trajectory(build).map(p => p.x.toFixed(2) + "," + p.y.toFixed(2)).join(" ");
export function GarageTrace({ build, previous, lang }: {
  build: GarageBuild; previous: GarageBuild | null; lang: "en" | "he";
}) {
  const words = trialWords[lang];
  return <figure className="s3-trace" data-compare={!!previous}>
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <g transform="translate(0 -21) scale(1 .62)">
        <path d="M0 77H32L36 90H65L69 77H100V96H0Z" className="s3-trace-bed" />
        <path d="M34 85Q37 81 41 85T49 85T57 85T66 85L65 94H36Z" className="s3-trace-water" />
        <polyline points={route(build)} />
        {previous && <polyline points={route(previous)} className="s3-trace-last" />}
      </g>
    </svg>
    <figcaption>{words.current}{previous && <> · {words.last}</>}</figcaption>
  </figure>;
}
