import { Button } from "@sports/ui";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link, useParams } from "react-router-dom";
import { PageHeader } from "@/components/page";
import { apiClient } from "@/lib/api";

const period = (from: string, to: string) =>
  `${format(new Date(from), "d MMMM yyyy")} to ${format(new Date(to), "d MMMM yyyy")}`;

export default function EventSinglePage() {
  const { data: events = [], isLoading } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiClient.getEvents(),
  });
  const eventId = Number(useParams().eventId);
  const event = events.find(({ id }) => id === eventId);

  if (isLoading) return <p>Loading</p>;
  if (!event) return <p>Event not found</p>;

  const facts = [
    ["Description", event.description],
    ["Programs per participant", event.maxRegistrationPerParticipant],
    [
      "Registration",
      event.registrationStartDate &&
        event.registrationEndDate &&
        period(event.registrationStartDate, event.registrationEndDate),
    ],
    [
      "Time",
      event.eventStartTime &&
        event.eventEndTime &&
        `${event.eventStartTime} to ${event.eventEndTime}`,
    ],
    ["Certificates", Object.keys(event.certificateTemplates ?? {}).join(", ")],
  ].filter(([, value]) => value);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={event.name}
        actions={
          <Button asChild>
            <Link to={`/events/edit/${event.id}`}>Edit</Link>
          </Button>
        }
      >
        {period(event.startDate, event.endDate)}
      </PageHeader>
      {event.image && (
        <img src={event.image} alt="" className="mb-6 max-h-80 w-full rounded-lg object-cover" />
      )}
      <dl className="divide-y border-y">
        {facts.map(([label, value]) => (
          <div key={label} className="grid gap-x-6 py-3 sm:grid-cols-[200px_1fr]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
