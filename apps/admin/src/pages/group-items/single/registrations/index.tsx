import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Button,
} from "@sports/ui";
import { apiClient } from "@/lib/api";
import { EmptyState } from "@/components/empty-state";
import { Plus, Users } from "lucide-react";
import { useRole } from "@/lib/auth";

export function SingleGroupItemRegistrationsPage() {
  const navigate = useNavigate();
  const { itemId } = useParams();

  const { data: items = [], isLoading: itemsLoading } = useQuery({
    queryKey: ["group-items"],
    queryFn: () => apiClient.getGroupItems(),
  });

  const { data: registrations = [], isLoading: registrationsLoading } =
    useQuery({
      queryKey: ["group-registrations", Number(itemId)],
      queryFn: () => apiClient.getGroupRegistration(Number(itemId)),
    });

  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });

  const isAdmin = useRole("controller");

  const isLoading = itemsLoading || registrationsLoading;
  if (isLoading) return <p>Loading</p>;
  const currentItem = items?.find((item) => item.id === Number(itemId));

  if (!currentItem) return <p>Program not found</p>;

  const regs = "error" in registrations ? [] : registrations;

  return (
    <div>
      <div >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h2 className="display text-2xl">
            Entries
          </h2>
          {(currentItem.canRegister || isAdmin) && (
            <Button onClick={() => navigate("new")}>
              <Plus className="h-4 w-4 mr-2" />
              Add entries
            </Button>
          )}
        </div>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Participant</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Batch</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {regs.map(({ registration, participants }) => {
            const users = JSON.parse(participants) as {
              id: number;
              name: string;
              chestNo: string;
              sectionId: string;
              batch: string;
            }[];
            const section = sections.find(
              (section) => section.id === registration.sectionId
            );
            const user = users[0];
            return (
              <TableRow key={registration.id}>
                <TableCell>{registration.name || "N/A"}</TableCell>
                <TableCell>
                  {user.name} and {users.length - 1} others
                </TableCell>
                <TableCell>{section?.name ?? "-"}</TableCell>
                <TableCell>{user.batch}</TableCell>
              </TableRow>
            );
          })}
          {regs?.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="h-96">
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
