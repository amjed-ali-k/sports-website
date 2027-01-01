import type { Program } from "@/hooks/use-data";
import type { Strings } from "./i18n";

export const genderLabel = (t: Strings, gender: Program["gender"]) =>
  ({ male: t.men, female: t.women, any: t.mixed })[gender];

export const programLabel = (
  t: Strings,
  { gender, kind }: Pick<Program, "gender" | "kind">
) => `${genderLabel(t, gender)}, ${t[kind].toLowerCase()}`;

export const programPath = (
  eventId: number,
  { kind, id }: { kind: Program["kind"]; id: number }
) => `/${eventId}/items/${id}/${kind}`;
