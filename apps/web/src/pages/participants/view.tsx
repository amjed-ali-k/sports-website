import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Bib } from "@/components/bib";
import { FollowButton } from "@/components/follow-button";
import { Icon } from "@/components/icons";
import { NotFound, TopBar } from "@/components/layout";
import { ShareDialog } from "@/components/share-dialog";
import { Empty, Heading, List, LoadError, primary, Skeleton } from "@/components/ui";
import { useEvent, useProfile, useSections, type Profile } from "@/hooks/use-data";
import { ApiError } from "@/lib/api";
import { formatMark, formatMonth } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { genderLabel, programLabel, programPath } from "@/lib/labels";

type Entry = Profile["entries"][number];

const PLACES = ["first", "second", "third"] as const;
const order = (entry: Entry) => (entry.position ? PLACES.indexOf(entry.position) : 3);

export const ParticipantPage = () => {
  const { t, language } = useLanguage();
  const participantId = useParams().participantId!;
  const { eventId, event } = useEvent();
  const { data, error, mutate } = useProfile(eventId, participantId);
  const { sectionOf } = useSections();
  const [sharing, setSharing] = useState(false);
  if (!event) return null;
  if (error instanceof ApiError && error.status < 500) return <NotFound />;

  const back = `/${eventId}/participants`;
  if (!data) {
    return (
      <>
        <TopBar title={event.name} back={back} />
        {error ? <LoadError retry={() => mutate()} /> : <Skeleton />}
      </>
    );
  }

  const { participant } = data;
  const section = sectionOf(participant.sectionId);
  const entries = data.entries.toSorted((a, b) => order(a) - order(b));
  const own = entries.filter((entry) => entry.kind === "individual");
  const best = own.find((entry) => entry.position);
  const places = (place: (typeof PLACES)[number]) =>
    own.filter((entry) => entry.position === place).length;

  return (
    <>
      <TopBar
        title={event.name}
        back={back}
        action={
          best && { icon: "share", label: t.shareResult, onClick: () => setSharing(true) }
        }
      />
      <div style={{ background: section.base, color: section.text }}>
        <div className="flex flex-col items-center px-4 pt-7 pb-6 text-center">
          <Bib number={participant.chestNo} section={section} size="xl" />
          <h1 className="display mt-5 max-w-full text-5xl font-extrabold break-words">
            {participant.name}
          </h1>
          <p className="mt-1.5">
            {t.batch(participant.batch)}. {genderLabel(t, participant.gender)}.
          </p>
        </div>
        <dl
          className="grid grid-cols-4 gap-2 px-4 pt-3.5 pb-4"
          style={{ background: section.deep }}
        >
          {(
            [
              [own.reduce((sum, entry) => sum + (entry.points ?? 0), 0), t.points],
              [places("first"), t.firstPlaces],
              [places("second"), t.secondPlaces],
              [places("third"), t.thirdPlaces],
            ] as const
          ).map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="mt-0.5 text-sm leading-tight">{label}</dt>
              <dd className="display text-[44px] font-extrabold">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-wrap gap-2 px-4 pt-4">
        <FollowButton
          subject="participant"
          id={participant.id}
          className="min-h-13 grow justify-center text-[17px]"
        />
      </div>

      {entries.length === 0 ? (
        <Empty title={t.noEntries} />
      ) : (
        <>
          <Heading aside={t.count(entries.length)}>{t.programs}</Heading>
          <List>
            {entries.map((entry) => (
              <EntryRow key={entry.kind + entry.itemId} entry={entry} eventId={eventId} />
            ))}
          </List>
        </>
      )}

      {participant.chestNo && (
        <div className="flex flex-col px-4 pt-6">
          <Link
            to={`/${eventId}/certificates?no=${encodeURIComponent(participant.chestNo)}`}
            className={primary}
          >
            <Icon name="certificate" />
            {t.getCertificates}
          </Link>
        </div>
      )}

      {sharing && best?.position && (
        <ShareDialog
          onClose={() => setSharing(false)}
          card={{
            section,
            bib: participant.chestNo ?? "-",
            name: participant.name,
            headline: `${t.cardPlace[best.position]} ${best.name}`,
            eventName: event.name,
            date: formatMonth(event.endDate, language),
            organizer: t.organizer,
            footer: t.forDepartment(best.points ?? 0, section.short),
          }}
        />
      )}
    </>
  );
};

const EntryRow = ({ entry, eventId }: { entry: Entry; eventId: number }) => {
  const { t } = useLanguage();
  const mark = formatMark(entry.mark, entry.markType);
  const outcome = entry.position
    ? t[entry.position]
    : entry.status === "participated"
      ? t.tookPart
      : entry.status === "not_participated"
        ? t.absent
        : t.enteredShort;
  return (
    <li>
      <Link
        to={programPath(eventId, { kind: entry.kind, id: entry.itemId })}
        className="hover:bg-wash flex min-h-[66px] items-center gap-3 px-4 py-3"
      >
        <span className="min-w-0 grow">
          <span className="display block text-[25px] break-words">{entry.name}</span>
          <span className="text-muted mt-1 block text-sm leading-tight">
            {programLabel(t, entry)}
            {mark && `. ${mark}`}
          </span>
        </span>
        <span
          className={`shrink-0 text-right leading-tight ${entry.position ? "font-semibold" : "text-muted"}`}
        >
          {outcome}
          {entry.position && entry.kind === "group" && (
            <span className="text-muted block text-[13px] font-medium">
              {t.forTeam}
            </span>
          )}
        </span>
        {entry.points !== null && (
          <span className="display min-w-10 shrink-0 text-right text-3xl font-extrabold">
            +{entry.points}
          </span>
        )}
      </Link>
    </li>
  );
};
