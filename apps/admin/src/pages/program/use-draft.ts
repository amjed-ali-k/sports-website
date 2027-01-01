import { useState } from "react";
import { formatMark, parseMark } from "@/lib/mark";
import type { Entry, Kind, Place, Sheet, Status } from "@/lib/programs";

type Change = {
  attendance: Entry["attendance"];
  place: Place | null;
  /** As it was typed. */
  mark: string;
};

type Draft = {
  /** The state of the sheet the draft was started on. */
  revision: number;
  status?: Status;
  changes: Record<number, Change>;
};

const read = (key: string): Draft | null => {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

/**
 * The scores as entered but not saved yet. They survive a reload and a look at
 * another tab, which is easily done on a phone at the track.
 */
export const useDraft = (kind: Kind, sheet: Sheet) => {
  const { program } = sheet;
  const key = `sports_admin_draft_${kind}_${program.id}`;
  const [draft, setDraft] = useState(() => read(key));

  const store = (next: Draft | null) => {
    if (next) sessionStorage.setItem(key, JSON.stringify(next));
    else sessionStorage.removeItem(key);
    setDraft(next);
  };

  const typeOf = program.markType;
  const saved = (entry: Entry): Change => ({
    attendance: entry.attendance,
    place: entry.place,
    mark: formatMark(entry.mark, typeOf).replace(/ (s|m)$/, ""),
  });

  const rows = sheet.entries.map((entry) => {
    const before = saved(entry);
    const now = draft?.changes[entry.id] ?? before;
    const text = now.place && typeOf ? now.mark.trim() : "";
    const mark = text ? parseMark(text, typeOf!) : null;
    return {
      entry,
      ...now,
      markValue: mark ?? null,
      isInvalid: mark === undefined,
      isChanged:
        now.attendance !== before.attendance ||
        now.place !== before.place ||
        (now.place !== null && now.mark.trim() !== before.mark),
    };
  });

  const status = draft?.status ?? program.status;
  const changed = rows.filter((row) => row.isChanged);

  /** Changes several entries at once. */
  const change = (updates: [Entry, Partial<Change>][]) => {
    const changes = { ...draft?.changes };
    for (const [entry, update] of updates) {
      changes[entry.id] = { ...(changes[entry.id] ?? saved(entry)), ...update };
    }
    store({ ...draft, revision: draft?.revision ?? sheet.revision, changes });
  };

  return {
    rows,
    status,
    changeCount: changed.length + Number(status !== program.status),
    hasInvalid: rows.some((row) => row.isInvalid),
    /** Somebody else saved this program after the draft was started. */
    isOutdated: !!draft && draft.revision !== sheet.revision,
    change,
    setStatus: (status: Status) =>
      store({ changes: {}, revision: sheet.revision, ...draft, status }),
    clear: () => store(null),
    toRequest: (finish: boolean) => ({
      revision: draft?.revision ?? sheet.revision,
      status: finish ? ("finished" as const) : status,
      entries: changed.map(({ entry, attendance, place, markValue }) => ({
        id: entry.id,
        attendance,
        place,
        mark: markValue,
      })),
    }),
  };
};
