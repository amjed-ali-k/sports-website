import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./api";

const EVENT_KEY = "sports_admin_event";
const DAY = 86_400_000;

/** The event that is on, else the one that starts next, else the latest. */
const pickEvent = <T extends { startDate: string; endDate: string }>(events: T[]) => {
  const now = Date.now();
  const byStart = [...events].sort(
    (a, b) => Date.parse(a.startDate) - Date.parse(b.startDate)
  );
  return (
    byStart.find((event) => Date.parse(event.endDate) + DAY > now) ?? byStart.at(-1)
  );
};

/** The events this admin works with, and the one they chose last on any page. */
export const useEvents = () => {
  const { data: events, error } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiClient.getEvents(),
  });
  const [chosen, setChosen] = useState(() => Number(localStorage.getItem(EVENT_KEY)));
  return {
    events,
    error,
    event: events?.find(({ id }) => id === chosen) ?? pickEvent(events ?? []),
    choose: (id: number) => {
      localStorage.setItem(EVENT_KEY, String(id));
      setChosen(id);
    },
  };
};

export const selectStyle =
  "border-input h-11 max-w-full rounded-lg border bg-white px-3 font-semibold";

export const EventSelect = ({
  events,
  event,
  onChoose,
}: {
  events: { id: number; name: string; startDate: string }[];
  event: { id: number } | undefined;
  onChoose: (id: number) => void;
}) =>
  events.length > 1 && (
    <select
      aria-label="Event"
      value={event?.id}
      onChange={(e) => onChoose(Number(e.target.value))}
      className={`${selectStyle} sm:max-w-60`}
    >
      {[...events]
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
        .map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
    </select>
  );
