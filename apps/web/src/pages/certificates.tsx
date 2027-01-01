import type { InferResponseType } from "hono/client";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import useSWR from "swr";
import { Bib } from "@/components/bib";
import { Icon } from "@/components/icons";
import { TopBar } from "@/components/layout";
import { Empty, Heading, List, LoadError, primary, Skeleton } from "@/components/ui";
import { useEvent, useSections } from "@/hooks/use-data";
import { api, ApiError } from "@/lib/api";
import { fileName, save } from "@/lib/draw";
import { useLanguage } from "@/lib/i18n";

const find$get = api.certificates.find[":eventId"][":chestNo"].$get;
type Found = InferResponseType<typeof find$get, 200>;
type Certificate = Found["certificates"][number];

export const CertificatesPage = () => {
  const { t } = useLanguage();
  const { eventId, event } = useEvent();
  const { sectionOf } = useSections();
  const [params, setParams] = useSearchParams();
  const chestNo = params.get("no")?.trim() ?? "";
  const { data, error, mutate } = useSWR(
    chestNo ? ["certificates", eventId, chestNo] : null,
    async () =>
      (await find$get({ param: { eventId: String(eventId), chestNo } }).then((r) =>
        r.json()
      )) as Found,
    { shouldRetryOnError: false }
  );
  if (!event) return null;
  const isUnknown = error instanceof ApiError && error.status === 404;

  return (
    <>
      <TopBar title={event.name} />
      <div className="px-4 pt-2.5 pb-5">
        <h1 className="display text-[44px]">{t.certTitle}</h1>
        <p className="mt-2 text-[17px]">{t.certHelp}</p>
      </div>

      {data ? (
        <>
          <div className="bg-wash flex flex-col items-center gap-3.5 px-4 pt-6 pb-5">
            <Bib
              number={data.participant.chestNo}
              section={sectionOf(data.participant.sectionId)}
              size="xl"
            />
            <p className="text-xl font-semibold">{data.participant.name}</p>
            <button
              type="button"
              onClick={() => setParams({})}
              className="bg-paper hover:bg-line min-h-11 rounded-lg px-4.5 font-semibold"
            >
              {t.changeNumber}
            </button>
          </div>
          {data.certificates.length === 0 ? (
            <Empty title={t.noCerts}>{t.noCertsHelp}</Empty>
          ) : (
            <>
              <Heading aside={data.certificates.length}>{t.ready}</Heading>
              <List>
                {data.certificates.map((certificate) => (
                  <CertificateRow
                    key={`${certificate.itemType}-${certificate.itemId}-${certificate.type}`}
                    certificate={certificate}
                    eventId={eventId}
                    chestNo={chestNo}
                    name={data.participant.name}
                  />
                ))}
              </List>
              <p className="text-muted px-4 pt-4 text-[15px]">{t.certNote}</p>
            </>
          )}
        </>
      ) : (
        <>
          <form
            key={chestNo}
            className="bg-wash flex flex-col items-center gap-4 px-4 py-6"
            onSubmit={(e) => {
              e.preventDefault();
              const no = String(new FormData(e.currentTarget).get("no")).trim();
              if (no) setParams({ no });
            }}
          >
            {/* A blank bib to write the number on. */}
            <label className="border-ink bg-paper focus-within:outline-ink flex h-[196px] w-[270px] flex-col overflow-hidden rounded-lg border-2 focus-within:outline-3 focus-within:outline-offset-2">
              <span className="display bg-ink text-paper flex h-[38px] shrink-0 items-center justify-center text-base">
                {t.chestNumber}
              </span>
              <input
                name="no"
                defaultValue={chestNo}
                required
                maxLength={12}
                inputMode="numeric"
                autoComplete="off"
                enterKeyHint="search"
                className="display w-full grow text-center text-[120px] font-extrabold outline-none"
              />
            </label>
            {isUnknown && (
              <p role="alert" className="text-center">
                {t.certNotFound(chestNo)}
              </p>
            )}
            <button type="submit" className={`${primary} w-[270px]`}>
              {t.find}
            </button>
          </form>
          {error && !isUnknown && <LoadError retry={() => mutate()} />}
          {chestNo && !error && <Skeleton rows={3} />}
        </>
      )}
    </>
  );
};

const CertificateRow = ({
  certificate,
  eventId,
  chestNo,
  name,
}: {
  certificate: Certificate;
  eventId: number;
  chestNo: string;
  name: string;
}) => {
  const { t } = useLanguage();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const { itemType, itemId, itemName, type } = certificate;
  const label = t.placeCert[type];

  const download = async () => {
    setState("busy");
    try {
      const response = await api.certificates.issue.$post({
        json: { eventId, chestNo, itemType, itemId, type },
      });
      const { key } = (await response.json()) as { key: string };
      const pdf = await fetch(
        `${import.meta.env.VITE_CERT_IMAGE_URL}/cert/${key}/certificate.pdf`
      );
      if (!pdf.ok) throw new Error(`Status ${pdf.status}`);
      save(await pdf.blob(), `${fileName(name, itemName, type)}.pdf`);
      setState("idle");
    } catch (error) {
      console.error(error);
      setState("failed");
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="min-w-0 grow basis-0">
        <span className="display block text-[25px] break-words">{itemName}</span>
        <span className="text-muted mt-1 block text-sm leading-tight">{label}</span>
      </span>
      <button
        type="button"
        onClick={download}
        disabled={state === "busy"}
        aria-label={`PDF: ${itemName}, ${label}`}
        className="bg-wash hover:bg-line flex min-h-11 items-center gap-1.5 rounded-lg pr-3.5 pl-2.5 font-semibold disabled:opacity-60"
      >
        <Icon name="download" />
        {state === "busy" ? t.preparing : "PDF"}
      </button>
      {state === "failed" && (
        <p role="alert" className="w-full text-sm">
          {t.certFailed}
        </p>
      )}
    </li>
  );
};
