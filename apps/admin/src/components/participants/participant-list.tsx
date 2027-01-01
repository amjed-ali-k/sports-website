import { ProtectedView } from "@/lib/auth";
import { Avatar, AvatarFallback, AvatarImage, Button } from "@sports/ui";
import {
  DataTable,
  DataTableColumnHeader,
  type DataTableColumnDef,
} from "@sports/ui";

import type { Participant } from "@sports/api";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Edit } from "lucide-react";

export type ParticipantRow = Participant & { sectionName: string };

interface ParticipantListProps {
  /** Keep this stable between renders. */
  participants: ParticipantRow[];
  isLoading?: boolean;
}

export function ParticipantList({
  participants,
  isLoading,
}: ParticipantListProps) {
  const columns = useMemo<DataTableColumnDef<ParticipantRow>[]>(
    () => [
      {
        accessorKey: "fullName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Name" />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-x-2 ">
            <Avatar>
              <AvatarImage src={row.original.avatar || ""} />
              <AvatarFallback>
                {row.original.fullName.substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <p className="font-semibold">{row.original.fullName}</p>
          </div>
        ),
      },
      {
        accessorKey: "no",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="ID No" />
        ),
      },
      {
        accessorKey: "chestNo",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Chest No" />
        ),
      },
      {
        accessorKey: "batch",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Batch" />
        ),
      },
      {
        accessorKey: "gender",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Gender" />
        ),
      },
      {
        accessorKey: "sectionName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Department" />
        ),
      },
      {
        id: "actions",
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <ProtectedView forAllEvents>
            <Button size="icon" variant="ghost" asChild>
              <Link to={`edit/${row.original.id}`} aria-label={`Edit ${row.original.fullName}`}>
                <Edit className="size-4" />
              </Link>
            </Button>
          </ProtectedView>
        ),
        header: "",
      },
    ],
    []
  );

  return (
    <div >
      <DataTable filterPlaceholder="Search Participants" columns={columns} data={participants} isLoading={isLoading} />
    </div>
  );
}
