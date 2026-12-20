import { describe, expect, it } from "vitest";
import { schoolEmailBody } from "./schoolEmail";

describe("H05 · plain-text email preview", () => {
  it("leaves dates in a subject and body, drops forwarding notes, recipient lists and reply history", () => {
    const email = [
      "Private preface", "----- Forwarded message -----", "From: school@example.test",
      "To: first@example.test,", "  second@example.test", "Sent: Tuesday",
      "Subject: Fwd: Garden trip Friday", "", "Bring water at 09:00.", "--", "Teacher",
      "On Tuesday someone wrote:", "> Earlier private details",
    ];
    expect(schoolEmailBody(email.join("\r\n"))).toBe("Garden trip Friday\nBring water at 09:00.");
  });
  it("handles RTL headers and a quoted second message", () => {
    const email = "\u200fמאת: בית הספר\nאל: בדיקה\nנושא: סיור ביום שישי\n\nיוצאים בשעה 09:00\n> הודעה קודמת";
    expect(schoolEmailBody(email)).toBe("סיור ביום שישי\nיוצאים בשעה 09:00");
  });
  it("does not invent details when there is no message or cut an overlong line", () => {
    expect(schoolEmailBody("To: school@example.test\n\n> Old note")).toBe("");
    expect(schoolEmailBody("x".repeat(401))).toHaveLength(401);
  });
});
