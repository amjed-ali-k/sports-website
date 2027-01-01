export type MarkType = "time" | "distance";

/**
 * Reads what was typed for a result: seconds ("11.2"), minutes and seconds
 * ("1:52.3") or metres ("6.42"). Undefined when it is none of these.
 */
export const parseMark = (text: string, type: MarkType): number | undefined => {
  const match = /^(?:(\d{1,3}):([0-5]?\d(?:\.\d+)?)|(\d+(?:\.\d+)?))$/.exec(
    text.trim()
  );
  if (!match) return;
  const [, minutes, seconds, plain] = match;
  if (minutes !== undefined && type !== "time") return;
  const value =
    minutes !== undefined ? Number(minutes) * 60 + Number(seconds) : Number(plain);
  return value > 0 ? Math.round(value * 1000) / 1000 : undefined;
};

export const formatMark = (
  mark: number | null | undefined,
  type: MarkType | null | undefined
) => {
  if (mark == null || !type) return "";
  if (type === "distance") return `${mark} m`;
  if (mark < 60) return `${mark} s`;
  const minutes = Math.floor(mark / 60);
  const seconds = Math.round((mark - minutes * 60) * 1000) / 1000;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
};
