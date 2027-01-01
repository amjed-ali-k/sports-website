import { useId, useState } from "react";
import { useSection } from "@/hooks/use-section";
import type { Entry } from "@/lib/programs";
import { Bib } from "./bib";

const MAX_OPTIONS = 7;

/** Entries that match a chest number or a part of a name. The exact number comes first. */
const search = (entries: Entry[], text: string) => {
  const query = text.trim().toLowerCase();
  if (!query) return entries;
  if (/^\d+$/.test(query)) {
    const starts = entries.filter(({ chestNo }) => chestNo?.startsWith(query));
    return starts.sort(
      (a, b) => Number(b.chestNo === query) - Number(a.chestNo === query)
    );
  }
  return entries.filter(({ name, members }) =>
    [name, ...members].some((value) => value.toLowerCase().includes(query))
  );
};

/** Finds who came in a place, as quickly as their chest number can be typed. */
export const EntrantPicker = ({
  id,
  label,
  entries,
  isGroup,
  onPick,
}: {
  id: string;
  label: string;
  entries: Entry[];
  isGroup: boolean;
  onPick: (entry: Entry) => void;
}) => {
  const listId = useId();
  const [text, setText] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [moved, setMoved] = useState<number | null>(null);
  const matches = search(entries, text);
  const options = matches.slice(0, MAX_OPTIONS);
  // Enter must never pick somebody by accident: only a whole chest number, the
  // one match there is, or whoever the arrow keys went to.
  const isSure =
    text.trim() !== "" && (matches.length === 1 || options[0]?.chestNo === text.trim());
  const active = moved ?? (isSure ? 0 : -1);
  // A long list is no help before something is typed.
  const isShown = isOpen && (text.trim() !== "" || entries.length <= MAX_OPTIONS);

  const pick = (entry: Entry) => {
    setText("");
    setIsOpen(false);
    setMoved(null);
    onPick(entry);
  };

  return (
    <div className="relative grow">
      <input
        id={id}
        role="combobox"
        aria-label={label}
        aria-expanded={isShown}
        aria-controls={listId}
        aria-activedescendant={isShown && options[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        enterKeyHint="next"
        placeholder={isGroup ? "Group or member" : "Chest number or name"}
        value={text}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onChange={(e) => {
          setText(e.target.value);
          setMoved(null);
          setIsOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!options.length) return;
            const next = e.key === "ArrowDown" ? active + 1 : Math.max(active, 0) - 1;
            setMoved((next + options.length) % options.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (isShown && options[active]) pick(options[active]);
          } else if (e.key === "Escape") {
            setIsOpen(false);
          }
        }}
        className="border-input placeholder:text-muted-foreground focus:outline-ring h-13 w-full rounded-md border bg-white px-4 text-lg outline-offset-0 focus:outline-3"
      />
      {isShown && (
        <div className="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden rounded-lg border bg-white shadow-lg">
          <ul id={listId} role="listbox" aria-label={label}>
            {options.map((entry, index) => (
              <li
                key={entry.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                // Before the input loses focus and the list is gone.
                onPointerDown={(e) => {
                  e.preventDefault();
                  pick(entry);
                }}
                className="aria-selected:bg-muted flex cursor-pointer items-center gap-3 px-3 py-2"
              >
                <EntrantName entry={entry} />
              </li>
            ))}
          </ul>
          {options.length === 0 && (
            <p className="px-4 py-3">
              {text.trim()} is not entered in this program, or has a place already.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export const EntrantName = ({ entry, large }: { entry: Entry; large?: boolean }) => {
  const section = useSection(entry.sectionId);
  return (
    <>
      <Bib number={entry.chestNo} sectionId={entry.sectionId} large={large} />
      <span className="min-w-0 grow">
        <span className={`block font-semibold break-words ${large ? "text-lg leading-tight" : "leading-tight"}`}>
          {entry.name}
        </span>
        <span className="text-muted-foreground block text-sm">
          {section?.name}
          {entry.members.length > 0 && `. ${entry.members.join(", ")}`}
        </span>
      </span>
    </>
  );
};
