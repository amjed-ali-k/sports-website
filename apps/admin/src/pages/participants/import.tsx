import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { CSVImportForm, type CSVRow } from "@/components/participants/csv-import-form";

export const ImportParticipantsPage = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const navigate = useNavigate();

  const importParticipants = useMutation({
    mutationFn: async (rows: CSVRow[]) => {
      const failures: string[] = [];
      // One at a time: each new chest number depends on the previous ones.
      for (const row of rows) {
        try {
          await apiClient.createParticipant(row);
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
    <div className="container max-w-4xl mx-auto py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Import Participants</h1>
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
          <CSVImportForm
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
