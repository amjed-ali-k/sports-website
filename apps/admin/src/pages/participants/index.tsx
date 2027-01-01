import { ProtectedView } from "@/lib/auth";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@sports/ui";
import { ParticipantList } from "@/components/participants/participant-list";
import { apiClient } from "@/lib/api";
import { Import, Plus } from "lucide-react";
import { Link } from "react-router-dom";

export default function ParticipantsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["participants"],
    queryFn: () => apiClient.getParticipants(),
  });

  const participants = useMemo(
    () => data?.map(({ participant, section }) => ({
        ...participant,
        sectionName: section.name,
      })) ?? [],
    [data]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-4xl lg:text-[42px]">Participants</h1>
        <ProtectedView forAllEvents>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="new">
              <Plus className="mr-2 h-4 w-4" />
              New participant
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="import">
              <Import className="mr-2 h-4 w-4" />
              Import a list
            </Link>
          </Button>
        </div>
        </ProtectedView>
      </div>
      <ParticipantList participants={participants} isLoading={isLoading} />
    </div>
  );
}
