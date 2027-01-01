import { PageHeader } from "@/components/page";
import { PrintCertificates } from "@/components/print-certificates";
import { EventSelect, useEvents } from "@/lib/events";

export default function CertificatesPage() {
  const { events, event, error, choose } = useEvents();
  if (error) return <p role="alert">The events could not be loaded. {error.message}</p>;
  if (!events) return <p>Loading</p>;
  return (
    <>
      <PageHeader
        title="Print certificates"
        actions={<EventSelect events={events} event={event} onChoose={choose} />}
      >
        {event?.name ?? "Add an event first."}
      </PageHeader>
      {event && <PrintCertificates key={event.id} eventId={event.id} eventName={event.name} />}
    </>
  );
}
