import { STUDIO3_GARAGE } from "../../../../lib/studio3Art";
import type { GarageBuild } from "./garageRules";
import "./studio3.css";
import "./garageRover.css";

/** The shipped Wind-up Racer rover, side-on, with the build's parts on fixed sockets. */
export function GarageRover({ build, driving = false, alt }: { build: GarageBuild; driving?: boolean; alt: string }) {
  const wheel = STUDIO3_GARAGE.wheels[build.wheels];
  return <span className="s3-car" data-wheels={build.wheels} data-driving={driving} data-studio3-rover={`${build.wheels}:${build.winds}:${build.addon}`}>
    {build.addon !== "bumper" && <img className="s3-car__addon" data-addon={build.addon} src={STUDIO3_GARAGE.addons[build.addon]} alt="" draggable={false} />}
    <img className="s3-car__body" src={STUDIO3_GARAGE.rover} alt={alt} draggable={false} />
    <img className="s3-car__wheel" data-at="rear" src={wheel} alt="" draggable={false} />
    <img className="s3-car__wheel" data-at="front" src={wheel} alt="" draggable={false} />
    {build.addon === "bumper" && <img className="s3-car__addon" data-addon="bumper" src={STUDIO3_GARAGE.addons.bumper} alt="" draggable={false} />}
  </span>;
}
