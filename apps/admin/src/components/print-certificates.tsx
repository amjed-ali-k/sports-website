import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@sports/ui";
import { saveAs } from "file-saver";
import JSZip from "jszip";
import { Segments } from "@/components/page";
import { drawCertificates, type Page, type Paper } from "@/certificates";
import { apiClient } from "@/lib/api";
import { selectStyle } from "@/lib/events";
import { usePrograms, type Kind } from "@/lib/programs";

/** As many as the API prepares at once. */
const CHUNK = 40;

const TYPE_LABEL = {
  participation: "Participation",
  first: "First",
  second: "Second",
  third: "Third",
};
type Type = keyof typeof TYPE_LABEL;

const PAPER: { value: Paper; label: string; hint: string }[] = [
  {
    value: "code",
    label: "With QR code",
    hint: "Full design, with a strip below it that has a code to check the certificate.",
  },
  {
    value: "full",
    label: "Full page",
    hint: "Full design over the whole A4 page, without the code.",
  },
  {
    value: "names",
    label: "Text only",
    hint: "Only the names and details, for paper that already has the design printed on it.",
  },
];

const FINISHED = "finished";
const ALL = "all";

type Result = { url: string; name: string; size: number };

const fileName = (...parts: (string | null | undefined)[]) =>
  parts
    .filter(Boolean)
    .join(" - ")
    .replace(/[^\p{L}\p{M}\p{N} .-]+/gu, "")
    .trim()
    .slice(0, 120);

const count = (number: number) =>
  `${number} ${number === 1 ? "certificate" : "certificates"}`;

const ofProgram = ({ kind, id }: { kind: Kind; id: number }) => `${kind}-${id}`;

/** Makes certificates for many people into one PDF, drawn on this computer. */
export const PrintCertificates = ({
  eventId,
  eventName,
  program,
}: {
  eventId: number;
  eventName: string;
  /** Only those of this program. */
  program?: { kind: Kind; id: number; name: string };
}) => {
  const { data, error } = useQuery({
    queryKey: ["printable", eventId],
    queryFn: () => apiClient.getPrintable(eventId),
  });
  const { data: programs = [] } = usePrograms();
  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });
  const [off, setOff] = useState<Type[]>([]);
  const [chosen, setChosen] = useState(program ? ofProgram(program) : FINISHED);
  const [sectionId, setSectionId] = useState(0);
  const [paper, setPaper] = useState<Paper>("code");
  const [progress, setProgress] = useState("");
  const [results, setResults] = useState<Result[]>([]);

  // The files stay in memory as long as their links do.
  useEffect(
    () => () => results.forEach(({ url }) => URL.revokeObjectURL(url)),
    [results]
  );

  const finished = new Set(
    programs.filter(({ status }) => status === "finished").map(ofProgram)
  );
  const inScope = (data?.certificates ?? []).filter((row) => {
    const key = ofProgram({ kind: row.itemType, id: row.itemId });
    return (
      (chosen === ALL || (chosen === FINISHED ? finished.has(key) : chosen === key)) &&
      (!sectionId || row.sectionId === sectionId)
    );
  });
  const selected = inScope.filter(({ type }) => !off.includes(type));
  const types = (Object.keys(TYPE_LABEL) as Type[]).filter((type) =>
    data?.certificates.some((row) => row.type === type)
  );
  const own = new Map(
    (data?.certificates ?? []).map((row) => [
      ofProgram({ kind: row.itemType, id: row.itemId }),
      row.itemName,
    ])
  );

  const make = useMutation({
    mutationFn: async (isSeparate: boolean) => {
      setResults([]);
      const pages: Page[] = [];
      for (let i = 0; i < selected.length; i += CHUNK) {
        setProgress(`Getting ${i} of ${selected.length}`);
        const prepared = await apiClient.prepareCertificates(
          eventId,
          selected.slice(i, i + CHUNK)
        );
        pages.push(
          ...prepared.map(({ key, data }) => ({
            design: data,
            verifyUrl: `${import.meta.env.VITE_CERTIFICATE_URL}/cert/${key}`,
          }))
        );
      }
      if (pages.length !== selected.length) {
        throw new Error("Some certificates are missing. Try again");
      }
      setProgress(`Drawing ${count(pages.length)}`);
      const files = await drawCertificates({ pages, paper, isSeparate }, (done) =>
        setProgress(`Drawing ${done} of ${pages.length}`)
      );
      const title = fileName("Certificates", program?.name ?? eventName);

      if (isSeparate) {
        setProgress("Packing the files");
        const zip = new JSZip();
        files.forEach((file, index) => {
          const { chestNo, name, itemName, itemId, type } = selected[index];
          // Programs for men and women often have the same name.
          zip.file(`${fileName(chestNo, name, itemName, TYPE_LABEL[type], String(itemId))}.pdf`, file);
        });
        // PDFs are compressed already.
        saveAs(await zip.generateAsync({ type: "blob", compression: "STORE" }), `${title}.zip`);
        return;
      }
      setResults(
        files.map((file, index) => ({
          url: URL.createObjectURL(new Blob([file], { type: "application/pdf" })),
          name: `${title}${files.length > 1 ? ` ${index + 1}` : ""}.pdf`,
          size: file.length,
        }))
      );
    },
    onSettled: () => setProgress(""),
  });

  /** A file that was made before the choice changed isn't what it says. */
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setResults([]);
    make.reset();
  };

  if (error) return <p role="alert">The certificates could not be loaded. {error.message}</p>;
  if (!data) return <p>Loading</p>;
  if (data.types.length === 0 && data.certificates.length === 0) {
    return (
      <p className="border-y py-6">
        This event has no certificate design yet. Add one when you edit the event.
      </p>
    );
  }

  return (
    <div className="max-w-3xl">
      <fieldset disabled={make.isPending} className="divide-y border-y disabled:opacity-60">
        {!program && (
          <Row label="Programs">
            <select
              aria-label="Programs"
              value={chosen}
              onChange={(e) => change(setChosen)(e.target.value)}
              className={selectStyle}
            >
              <option value={FINISHED}>All finished programs</option>
              <option value={ALL}>All programs</option>
              {programs
                .filter((row) => own.has(ofProgram(row)) && row.eventId === eventId)
                .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))
                .map((row) => (
                  <option key={ofProgram(row)} value={ofProgram(row)}>
                    {row.name}
                    {{ male: ", men", female: ", women", any: "" }[row.gender]}
                    {row.kind === "group-item" ? ", group" : ""}
                  </option>
                ))}
            </select>
          </Row>
        )}
        <Row label="For">
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {types.map((type) => (
              <label key={type} className="flex min-h-11 items-center gap-2.5 font-semibold">
                <input
                  type="checkbox"
                  className="accent-primary size-5"
                  checked={!off.includes(type)}
                  onChange={(e) =>
                    change(setOff)(
                      e.target.checked ? off.filter((other) => other !== type) : [...off, type]
                    )
                  }
                />
                {TYPE_LABEL[type]}
                <span className="text-muted-foreground font-normal">
                  {inScope.filter((row) => row.type === type).length}
                </span>
              </label>
            ))}
          </div>
        </Row>
        <Row label="Department">
          <select
            aria-label="Department"
            value={sectionId}
            onChange={(e) => change(setSectionId)(Number(e.target.value))}
            className={selectStyle}
          >
            <option value={0}>All departments</option>
            {sections.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Paper">
          <Segments label="Paper" options={PAPER} value={paper} onChange={change(setPaper)} />
          <p className="text-muted-foreground mt-2 text-sm">
            {PAPER.find(({ value }) => value === paper)?.hint}
          </p>
        </Row>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button
          size="lg"
          disabled={selected.length === 0 || make.isPending}
          onClick={() => make.mutate(false)}
        >
          {selected.length === 0 ? "Nothing to print" : `Make PDF of ${count(selected.length)}`}
        </Button>
        {selected.length > 1 && (
          <Button
            size="lg"
            variant="outline"
            disabled={make.isPending}
            onClick={() => make.mutate(true)}
          >
            Download separate files
          </Button>
        )}
        <p role="status" className="text-muted-foreground tabular-nums">
          {progress}
        </p>
      </div>
      {make.isError && (
        <p role="alert" className="text-destructive mt-3 font-semibold">
          {make.error.message}
        </p>
      )}
      {results.map(({ url, name, size }) => (
        <div key={url} className="mt-5 rounded-lg border-2 p-4">
          <p className="font-semibold">{name} is ready</p>
          <p className="text-muted-foreground text-sm">
            {(size / 1e6).toFixed(1)} MB. Print it on A4 at actual size, or 100%.
          </p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <Button asChild>
              <a href={url} target="_blank" rel="noreferrer">
                Open to print
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={url} download={name}>
                Save
              </a>
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[130px_1fr]">
    <p className="text-muted-foreground sm:pt-2.5">{label}</p>
    <div className="min-w-0">{children}</div>
  </div>
);

