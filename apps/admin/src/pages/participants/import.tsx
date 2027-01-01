import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  useToast,
} from "@sports/ui";
import { Button } from "@sports/ui";
import { useNavigate } from "react-router-dom";
import { EventSelect, useEvents } from "@/lib/events";
import { CSVImportForm, type CSVRow } from "@/components/participants/csv-import-form";

export const ImportParticipantsPage = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { events = [], event, choose } = useEvents();
  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });

  const navigate = useNavigate();

  const importParticipants = useMutation({
    mutationFn: async (rows: CSVRow[]) => {
      const failures: string[] = [];
      // One at a time: each new chest number depends on the previous ones.
      for (const row of rows) {
        try {
          await apiClient.createParticipant({ ...row, eventId: event?.id });
        } catch (error) {
          failures.push(
            `${row.fullName} (${row.no}): ${error instanceof Error ? error.message : "failed"}`
          );
        }
      }
      return { total: rows.length, failures };
    },
    onSuccess: ({ total, failures }) => {
      queryClient.invalidateQueries({ queryKey: ["participants"] });
      toast({
        title: failures.length ? "Some participants failed" : "Success",
        description: `Imported ${total - failures.length} of ${total} participants`,
        variant: failures.length ? "destructive" : "default",
      });
    },
  });

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="display text-4xl lg:text-[42px]">Import participants</h1>
        <Button variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Participant Details</CardTitle>
          <CardDescription>Import participants from a CSV file</CardDescription>
        </CardHeader>
        <CardContent>
          {event && (
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <p>
                Chest numbers are for <span className="font-semibold">{event.name}</span>
              </p>
              <EventSelect events={events} event={event} onChoose={choose} />
            </div>
          )}
          <CSVImportForm
            sections={sections}
            onImport={importParticipants.mutate}
            isLoading={importParticipants.isPending}
          />
          {!!importParticipants.data?.failures.length && (
            <div className="mt-4 text-sm text-destructive">
              <p className="font-medium">These were not imported:</p>
              <ul className="list-disc list-inside">
                {importParticipants.data.failures.map((failure, index) => (
                  <li key={index}>{failure}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
