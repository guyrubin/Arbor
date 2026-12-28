import React from "react";
import PlaceScene from "../../scene/PlaceScene";
import "./childStrip.css";

/**
 * The head of a deeper My child page (painted home, 28 Dec 2026): the same rug, shorter, with the
 * page's one title on the wall. On a phone the title is a single line, so it never lies on the child.
 */
export default function ChildStrip({ title, titleId, children, className = "", ...rest }: {
  title: React.ReactNode;
  titleId?: string;
  /** Quiet words under the title (one line on a phone at most). */
  children?: React.ReactNode;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "title" | "children">) {
  return (
    <PlaceScene scene="child" size="strip" className={`child-strip ${className}`.trim()} {...rest}>
      <h1 className="display-title" id={titleId} dir="auto">{title}</h1>
      {children}
    </PlaceScene>
  );
}
