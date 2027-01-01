import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Button,
  useToast,
} from "@sports/ui";
import { apiClient } from "@/lib/api";
import { EmptyState } from "@/components/empty-state";
import { Plus, Trash, Users } from "lucide-react";
import { SectionName } from "@/components/section-name";
import { useRegistrations } from "@/hooks/use-registrations";
import { useRole } from "@/lib/auth";
import { useItem } from "@/hooks/use-item";

export function SingleItemRegistrationsPage() {
  const navigate = useNavigate();
  const { registrations, isLoading } = useRegistrations();
  const { currentItem } = useItem();
  const isAdmin = useRole("controller");
  const isManager = useRole("manager");

  if (isLoading) return <p>Loading</p>;

  return (
    <div >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h2 className="display text-2xl">Entries</h2>
        {(currentItem?.canRegister || isAdmin) && (
          <Button onClick={() => navigate("new")}>
            <Plus className="h-4 w-4 mr-2" />
            Add entries
          </Button>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Participant</TableHead>
            <TableHead>Chest No</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Attendance</TableHead>
            {isManager && <TableHead><span className="sr-only">Remove</span></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {registrations?.map((data) => (
            <Row key={data.registration.id} {...data} />
          ))}
          {registrations?.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="h-96">
                <EmptyState
                  icon={Users}
                  title="No registrations found"
                  description="Get started by adding your first registration."
                />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

type RowProps = NonNullable<
  ReturnType<typeof useRegistrations>["registrations"]
>[number];

const ATTENDANCE = {
  registered: "Not marked",
  participated: "Took part",
  not_participated: "Absent",
};

const Row = ({ registration, participant }: RowProps) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isManager = useRole("manager");

  const deletion = useMutation({
    mutationFn: () => apiClient.deleteRegistration(registration.id),
    onSuccess: () => {
      for (const key of ["registrations-item", "registrations", "sheet", "programs"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (error) => {
      toast({
        title: "Not removed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  return (
    <TableRow>
      <TableCell className="font-semibold">{participant.fullName}</TableCell>
      <TableCell>{participant.chestNo}</TableCell>
      <TableCell>
        <SectionName id={participant.sectionId} />
      </TableCell>
      <TableCell>{ATTENDANCE[registration.status]}</TableCell>
      {isManager && (
        <TableCell className="text-right">
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Remove ${participant.fullName}`}
            onClick={() => {
              if (window.confirm(`Remove ${participant.fullName} from this program?`)) {
                deletion.mutate();
              }
            }}
            disabled={deletion.isPending}
          >
            <Trash className="size-4" />
          </Button>
        </TableCell>
      )}
    </TableRow>
  );
};
