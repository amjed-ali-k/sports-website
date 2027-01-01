import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@sports/ui";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/page";
import { CopyChestNumbers } from "@/components/participants/copy-chest-numbers";
import { ParticipantList } from "@/components/participants/participant-list";
import { apiClient } from "@/lib/api";
import { ProtectedView } from "@/lib/auth";
import { EventSelect, useEvents } from "@/lib/events";

export default function ParticipantsPage() {
  const { events = [], event, choose } = useEvents();
  const { data, isLoading } = useQuery({
    queryKey: ["participants", event?.id],
    queryFn: () => apiClient.getParticipants(event?.id),
  });

  const participants = useMemo(
    () =>
      data?.map(({ participant, section }) => ({
        ...participant,
        sectionName: section.name,
      })) ?? [],
    [data]
  );

  return (
    <>
      <PageHeader
        title="Participants"
        actions={
          <ProtectedView forAllEvents>
            <Button asChild>
              <Link to="new">New participant</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="import">Import a list</Link>
            </Button>
          </ProtectedView>
        }
      />
      {event && (
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2.5 border-y py-3.5">
          <p className="grow basis-64">
            Chest numbers for <span className="font-semibold">{event.name}</span>. People without
            one get the next number of their department when you enter them in a program.
          </p>
          <EventSelect events={events} event={event} onChoose={choose} />
          {events.length > 1 && (
            <ProtectedView requiredRole="manager">
              <CopyChestNumbers key={event.id} event={event} events={events} />
            </ProtectedView>
          )}
        </div>
      )}
      <ParticipantList participants={participants} isLoading={isLoading} eventId={event?.id} />
    </>
  );
}
