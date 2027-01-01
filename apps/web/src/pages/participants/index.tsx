import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { TopBar } from "@/components/layout";
import { PersonRow } from "@/components/people";
import { SearchField } from "@/components/search-field";
import {
  Chip,
  Empty,
  Flag,
  Heading,
  List,
  LoadError,
  MoreButton,
  Skeleton,
} from "@/components/ui";
import { useEvent, useRanking, useSections } from "@/hooks/use-data";
import { useLanguage } from "@/lib/i18n";

export const ParticipantsPage = () => {
  const { t } = useLanguage();
  const { eventId, event } = useEvent();
  const { sections, sectionOf } = useSections();
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const section = Number(params.get("section")) || undefined;
  const [typed, setTyped] = useState(search);

  const set = (key: string, value: string) =>
    setParams(
      (now) => {
        if (value) now.set(key, value);
        else now.delete(key);
        return now;
      },
      { replace: true, preventScrollReset: true }
    );

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    if (typed.trim() === search) return;
    const timer = setTimeout(
      () =>
        setParams(
          (now) => {
            if (typed.trim()) now.set("search", typed.trim());
            else now.delete("search");
            return now;
          },
          { replace: true, preventScrollReset: true }
        ),
      300
    );
    return () => clearTimeout(timer);
  }, [typed, search, setParams]);

  const { people, total, error, retry, loadMore, isLoadingMore } = useRanking(
    eventId,
    { search, section }
  );
  if (!event) return null;

  return (
    <>
      <TopBar title={event.name} />
      <h1 className="sr-only">{t.participants}</h1>
      <div className="px-4 pt-1.5">
        <SearchField value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
      <div className="flex gap-2 overflow-x-auto px-4 pt-3 pb-1">
        <Chip selected={!section} onClick={() => set("section", "")}>
          {t.all}
        </Chip>
        {sections?.map(({ id, short, base }) => (
          <Chip
            key={id}
            selected={section === id}
            onClick={() => set("section", String(id))}
          >
            <Flag color={base} />
            {short}
          </Chip>
        ))}
      </div>

      {!people ? (
        error ? (
          <LoadError retry={retry} />
        ) : (
          <div className="pt-6">
            <Skeleton rows={8} />
          </div>
        )
      ) : people.length === 0 ? (
        <Empty title={t.noPeople}>{t.noPeopleHelp}</Empty>
      ) : (
        <>
          <Heading aside={t.peopleCount(total)}>{t.mostPoints}</Heading>
          <List>
            {people.map((person) => (
              <PersonRow
                key={person.id}
                to={`/${eventId}/participants/${person.id}`}
                rank={person.rank}
                number={person.chestNo}
                section={sectionOf(person.sectionId)}
                name={person.name}
                detail={`${sectionOf(person.sectionId).short}, ${t.batch(person.batch)}`}
                value={person.points}
              />
            ))}
          </List>
          {people.length < total && (
            <MoreButton onClick={loadMore} disabled={isLoadingMore}>
              {t.showMore(Math.min(20, total - people.length))}
            </MoreButton>
          )}
        </>
      )}
    </>
  );
};
