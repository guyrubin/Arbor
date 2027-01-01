import { useState } from "react";
import { ArrowLeft, Heart, Trash2 } from "lucide-react";
import { GARAGE_CAPACITY, readGarageCollection, sameRover, updateGarageCollection } from "./garageCollection";
import { GarageRover } from "./garageRover";
import type { GarageBuild } from "./garageRules";
import { studio3Copy } from "./studio3Copy";

export const shelfWords = {
  en: {
    cars: "My rovers", keep: "Keep this rover", kept: "Kept on this device", remove: "Put away",
    back: "Back", use: "Drive", full: "Put one away to make room.", error: "Couldn’t save on this device.",
    power: ["Light spring", "Medium spring", "Full spring"], favorite: "My ride",
  },
  he: {
    cars: "הרוברים שלי", keep: "לשמור את הרובר", kept: "נשמר במכשיר הזה", remove: "להסיר",
    back: "חזרה", use: "לנסוע עם", full: "אפשר להסיר רובר כדי לפנות מקום.", error: "השמירה במכשיר לא הצליחה.",
    power: ["קפיץ רפוי", "קפיץ מתוח", "קפיץ מתוח עד הסוף"], favorite: "הרכב שלי",
  },
};

export function GarageShelf({ childId, build, young, lang, onReturn }: {
  childId: string; build: GarageBuild; young: boolean; lang: "en" | "he"; onReturn: (selected?: GarageBuild) => void;
}) {
  const words = shelfWords[lang];
  const copy = studio3Copy(lang).garage;
  const [cars, setCars] = useState(() => readGarageCollection(childId, young));
  const [failed, setFailed] = useState(false);
  const [remove, setRemove] = useState<GarageBuild | null>(null);
  const current = cars[0] && sameRover(cars[0], build);
  const full = cars.length === GARAGE_CAPACITY && !cars.some(b => sameRover(b, build));
  const persist = (car: GarageBuild, action: "keep" | "remove") => {
    const result = updateGarageCollection(childId, car, action, young);
    setFailed(!result);
    if (result) setCars(result);
    setRemove(null);
    return !!result;
  };
  return <div className="s3-shelf" data-garage-shelf="" role="group" aria-label={words.cars}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); onReturn(); } }}>
    <div className="s3-shelf__bar">
      <button type="button" autoFocus onClick={() => onReturn()} aria-label={words.back}><ArrowLeft aria-hidden="true" /></button>
      <button type="button" disabled={!!current || full} data-garage-keep="" onClick={() => persist(build, "keep")}>
        <Heart size={18} fill={current ? "currentColor" : "none"} aria-hidden="true" />
        <span role="status">{current ? words.kept : full ? words.full : words.keep}</span>
      </button>
    </div>
    {failed && <p role="alert">{words.error}</p>}
    <div className="s3-shelf__cars">
      {cars.map((car, index) => {
        const label = [copy.wheelNames[car.wheels], copy.addonNames[car.addon], words.power[car.winds - 1]].join(", ");
        const confirm = remove && sameRover(remove, car);
        return <div key={car.wheels + car.addon + car.winds}>
          <button type="button" className="s3-shelf__rover" data-garage-select={index}
            aria-label={`${words.use} · ${label}`} onClick={() => { if (persist(car, "keep")) onReturn(car); }}>
            <GarageRover build={car} alt="" />
            <span aria-hidden="true">{[1, 2, 3].map(n => <i key={n} data-on={car.winds >= n} />)}</span>
            {!index && <Heart aria-hidden="true" size={16} fill="currentColor" />}
          </button>
          <button type="button" aria-label={`${words.remove} · ${label}`} aria-pressed={!!confirm}
            onClick={() => confirm ? persist(car, "remove") : setRemove(car)}>
            {confirm ? words.remove + "?" : <Trash2 aria-hidden="true" size={18} />}
          </button>
        </div>;
      })}
    </div>
  </div>;
}
