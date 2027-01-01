import type { InferResponseType } from "hono/client";
import { useParams } from "react-router-dom";
import useSWR from "swr";
import { Icon } from "@/components/icons";
import { TopBar } from "@/components/layout";
import { Empty, LoadError, Skeleton } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";

const verify$get = api.certificates.verify[":key"].$get;
type Verified = InferResponseType<typeof verify$get, 200>;

/** Opened by the QR code on a certificate. */
export const VerifyPage = () => {
  const { t, language } = useLanguage();
  const key = useParams().key!;
  const { data, error, mutate } = useSWR(
    ["verify", key],
    async () =>
      (await (await verify$get({ param: { key } })).json()) as Verified,
    { shouldRetryOnError: false }
  );

  return (
    <main className="grow pb-8">
      <TopBar title={t.organizer} />
      {data ? (
        <>
          <div className="bg-ink text-paper px-4 py-7">
            <Icon name="check" size={48} strokeWidth={2.5} />
            <h1 className="display mt-3 text-[44px]">{t.verifyTitle}</h1>
            <p className="mt-2 text-[17px]">{t.verifyBody(data.issuer || t.organizer)}</p>
          </div>
          <div className="px-4 pt-6">
            <p className="display text-4xl break-words">{data.name}</p>
            <p className="mt-1.5 text-[17px]">{data.section}</p>
            <p className="mt-4 text-[17px]" lang="en">
              {data.description}
            </p>
            <p className="text-muted mt-4">
              {t.verifyIssued(formatDate(data.issuedAt, language))}
            </p>
          </div>
        </>
      ) : error instanceof ApiError && error.status === 404 ? (
        <Empty title={t.verifyMissing}>{t.verifyMissingHelp}</Empty>
      ) : error ? (
        <LoadError retry={() => mutate()} />
      ) : (
        <Skeleton rows={2} />
      )}
    </main>
  );
};
