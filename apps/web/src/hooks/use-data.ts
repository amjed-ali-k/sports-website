import type { InferResponseType } from "hono/client";
import { useParams } from "react-router-dom";
import useSWR from "swr";
import useSWRImmutable from "swr/immutable";
import useSWRInfinite from "swr/infinite";
import { api } from "@/lib/api";
import { palette, type Palette } from "@/lib/colors";
import { shortName } from "@/lib/format";

/** How often open pages look for new results. SWR pauses it in the background. */
const LIVE = { refreshInterval: 15_000, keepPreviousData: true };

const envts = api.envts;
const byEvent = envts[":eventId"];

export type Program = InferResponseType<typeof byEvent.programs.$get, 200>[number];
export type LatestResult = InferResponseType<typeof byEvent.latest.$get, 200>[number];
export type ProgramKind = Program["kind"];
export type Place = "first" | "second" | "third";

export const useEvents = () =>
  useSWR("events", () => envts.$get().then((r) => r.json()));

/** The event of the current page. */
export const useEvent = () => {
  const eventId = Number(useParams().eventId);
  const { data, error, mutate } = useEvents();
  return {
    eventId,
    event: data?.find((event) => event.id === eventId),
    isMissing: !!data && !data.some((event) => event.id === eventId),
    error,
    retry: () => mutate(),
  };
};

export type Section = { id: number; name: string; short: string; code: string } & Palette;

const loadSections = async () => {
  const rows = await api.sections.$get().then((r) => r.json());
  return rows.map(
    (row): Section => ({
      id: row.id,
      name: row.name,
      short: shortName(row.name),
      code: row.slug || row.name.slice(0, 2).toUpperCase(),
      ...palette(row.color, row.id),
    })
  );
};

const UNKNOWN: Section = {
  id: 0,
  name: "",
  short: "",
  code: "",
  base: "#565c6b",
  deep: "#464c5a",
  text: "#ffffff",
};

export const useSections = () => {
  const { data, error } = useSWRImmutable("sections", loadSections);
  return {
    sections: data,
    error,
    sectionOf: (id: number | null | undefined) =>
      data?.find((section) => section.id === id) ?? UNKNOWN,
  };
};

const param = (eventId: number) => ({ param: { eventId: String(eventId) } });

/** All departments with their points, also those that have none yet. */
export const useStandings = (eventId: number | undefined) => {
  const { sections, error: sectionsError } = useSections();
  const { data, error, mutate } = useSWR(
    eventId ? ["standings", eventId] : null,
    ([, id]) => byEvent.results.$get(param(id)).then((r) => r.json()),
    LIVE
  );
  const standings =
    sections &&
    data &&
    sections
      .map((section) => {
        const row = data.results.find((r) => r.sectionId === section.id);
        const sum = (place: Place) =>
          (row?.individual[place] ?? 0) + (row?.group[place] ?? 0);
        return {
          section,
          points: row?.totalPoints ?? 0,
          groupPoints: row?.group.points ?? 0,
          first: sum("first"),
          second: sum("second"),
          third: sum("third"),
        };
      })
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.first - a.first ||
          a.section.name.localeCompare(b.section.name)
      );
  return { standings, error: error ?? sectionsError, retry: () => mutate() };
};

export type Standing = NonNullable<ReturnType<typeof useStandings>["standings"]>[number];

export const usePrograms = (eventId: number | undefined) =>
  useSWR(
    eventId ? ["programs", eventId] : null,
    ([, id]) => byEvent.programs.$get(param(id)).then((r) => r.json()),
    LIVE
  );

export const useLatest = (eventId: number) =>
  useSWR(
    ["latest", eventId],
    ([, id]) => byEvent.latest.$get(param(id)).then((r) => r.json()),
    LIVE
  );

const program$get = api.items.program[":kind{individual|group}"][":itemId"].$get;
export type ProgramDetail = InferResponseType<typeof program$get, 200>;

export const useProgram = (kind: ProgramKind, itemId: string) =>
  useSWR(
    ["program", kind, itemId],
    async () =>
      (await (
        await program$get({ param: { kind, itemId } })
      ).json()) as ProgramDetail,
    { refreshInterval: LIVE.refreshInterval }
  );

const PAGE_SIZE = 20;

export const useRanking = (
  eventId: number,
  filter: { search?: string; section?: number; limit?: number }
) => {
  const { search = "", section = 0, limit = PAGE_SIZE } = filter;
  const { data, error, size, setSize, isValidating, mutate } = useSWRInfinite(
    (page) => ["ranking", eventId, search, section, limit, page + 1] as const,
    ([, id, search, section, limit, page]) =>
      api.participants.ranking[":eventId"]
        .$get({
          ...param(id),
          query: {
            search,
            section: String(section),
            limit: String(limit),
            page: String(page),
          },
        })
        .then((r) => r.json()),
    { ...LIVE, revalidateFirstPage: true }
  );
  const people = data?.flatMap((page) => page.participants);
  return {
    people,
    total: data?.[0]?.total ?? 0,
    error,
    retry: () => mutate(),
    isLoadingMore: isValidating && data?.length !== size,
    loadMore: () => setSize(size + 1),
  };
};

const profile$get = api.participants.profile[":eventId"][":id"].$get;
export type Profile = InferResponseType<typeof profile$get, 200>;

export const useProfile = (eventId: number, id: string) =>
  useSWR(
    ["profile", eventId, id],
    async () =>
      (await (
        await profile$get({ param: { eventId: String(eventId), id } })
      ).json()) as Profile,
    { refreshInterval: LIVE.refreshInterval }
  );

export const useRecords = () =>
  useSWR("records", () => api.records.$get().then((r) => r.json()));

export const useChampions = () =>
  useSWR("champions", () => api.records.champions.$get().then((r) => r.json()));
