import { curve, dist, type Board, type Pt } from "./woolPhysics";

/** Offer the route closest to the child's last drawing. No scores or history leave this hill. */
export function nearbyIdea(board: Board, lines: readonly (readonly Pt[])[], replay: number) {
  const choices = board.ideas;
  if (!choices.length) return 0;
  if (!lines.some(line => line.length)) return replay % choices.length;
  const costs = choices.map(idea => {
    const guides = idea.map(curve).flat();
    let total = 0;
    for (const line of lines) {
      // Both motion directions are valid. Sample by position, never by stroke direction.
      const stride = Math.max(1, Math.ceil(line.length / 12));
      for (let i = 0; i < line.length; i += stride) {
        let nearest = Infinity;
        for (const point of guides) nearest = Math.min(nearest, dist(point, line[i]));
        total += nearest;
      }
    }
    return total;
  });
  return costs.indexOf(Math.min(...costs));
}

export const brookWords = {
  en: {
    build: "Slide the mushroom. Can the stream carry the ball to it?",
    ride: "Splash! Draw a ramp up to the cloud.",
    float: "A cloud ride! Try a splash in the stream.",
    bounce: "Boing! Move the pinwheel to catch the ball.",
  },
  he: {
    build: "נזיז את הפטרייה. הנחל יוביל אליה את הכדור?",
    ride: "שפריץ! נצייר מסלול אל הענן.",
    float: "טסנו על ענן! עכשיו ננסה לטבול בנחל.",
    bounce: "הופ! נזיז את השבשבת כדי לתפוס את הכדור.",
  },
} as const;
