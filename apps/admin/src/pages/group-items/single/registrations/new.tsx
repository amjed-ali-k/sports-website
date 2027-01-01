import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import {
  Form,
  FormLabel,
  Input,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Badge,
  useToast,
  FormField,
  FormItem,
  FormControl,
  FormMessage,
  Select,
  SelectTrigger,
  SelectContent,
  SelectValue,
  FormDescription,
  SelectItem,
} from "@sports/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { apiClient } from "@/lib/api";
import { useMemo } from "react";
import { useRole } from "@/lib/auth";

const registrationSchema = z.object({
  itemId: z.number(),
  name: z.string().optional(),
  sectionId: z.number().optional(),
});
type RegistrationFormValues = z.infer<typeof registrationSchema>;

export function NewGroupItemRegistrationPage() {
  const { itemId } = useParams();

  const [selectedParticipants, setSelectedParticipants] = useState<number[]>(
    []
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const itemsPerPage = 20;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: items = [], isLoading: itemsLoading } = useQuery({
    queryKey: ["group-items"],
    queryFn: () => apiClient.getGroupItems(),
  });
  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });
  const selectedItem = items?.find((item) => item.id === Number(itemId));

  const form = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      itemId: Number(itemId),
    },
  });

  const { data: participants, isLoading: participantsLoading } = useQuery({
    queryKey: ["participants", selectedItem?.eventId],
    queryFn: () => apiClient.getParticipants(selectedItem?.eventId),
    enabled: !!selectedItem,
  });

  const mutation = useMutation({
    mutationFn: async (
      values: RegistrationFormValues & {
        participantIds: number[];
      }
    ) => {
      await apiClient.createGroupRegistration({
        groupItemId: Number(itemId),
        participantIds: values.participantIds,
        name: values.name,
        sectionId: values.sectionId
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-registrations"] });
      toast({
        title: "Success",
        description: "Registration created successfully",
      });
      navigate(-1);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const isAdmin = useRole("controller");

  const onSubmit = (values: RegistrationFormValues) => {
    if (!isAdmin && selectedItem?.canRegister === 0) {
      toast({
        title: "Error",
        description: "Registration is closed for this program",
        variant: "destructive",
      });
      return;
    }
    if (selectedParticipants.length === 0) {
      toast({
        title: "Error",
        description: "Please select at least one participant",
        variant: "destructive",
      });
      return;
    }
    mutation.mutate({
      ...values,
      participantIds: selectedParticipants,
    });
  };

  const selectedSectionId = form.watch("sectionId");

  const isLoading = itemsLoading || participantsLoading;

  const gender = selectedItem?.gender;
  const filteredAndSearchedParticipants = useMemo(() => {
    const searchStr = searchQuery.trim().toLowerCase();
    return participants?.filter(
      ({ participant }) =>
        (!selectedSectionId || participant.sectionId === selectedSectionId) &&
        (!gender || gender === "any" || participant.gender === gender) &&
        (participant.fullName.toLowerCase().includes(searchStr) ||
          participant.chestNo?.includes(searchStr) ||
          participant.batch.toLowerCase().includes(searchStr))
    );
  }, [participants, selectedSectionId, gender, searchQuery]);

  const paginatedParticipants = useMemo(() => {
    const startIndex = (page - 1) * itemsPerPage;
    return filteredAndSearchedParticipants?.slice(
      startIndex,
      startIndex + itemsPerPage
    );
  }, [filteredAndSearchedParticipants, page]);

  if (isLoading) return <p>Loading</p>;
  if (!selectedItem) return <p>Program not found</p>;

  const totalPages = Math.ceil(
    (filteredAndSearchedParticipants?.length || 0) / itemsPerPage
  );

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h2 className="display text-2xl">Add entries</h2>
        <Button variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Registration Details</CardTitle>
          <CardDescription>
            Create a new registration by choosing participants
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div>
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Group Name</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div>
                <FormField
                  control={form.control}
                  name="sectionId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Department (optional)</FormLabel>
                      <Select
                        onValueChange={(value) =>
                          field.onChange(parseInt(value))
                        }
                        value={field.value?.toString() ?? ""}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select a department" />
                        </SelectTrigger>
                        <SelectContent>
                          {sections?.map((ev) => (
                            <SelectItem key={ev.id} value={ev.id.toString()}>
                              {ev.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Only if the group belongs to one department
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="space-y-4">
                <FormLabel>Select Participants {selectedParticipants.length > 0 && <Badge className="font-bold pt-1" variant="default">{selectedParticipants.length} Selected</Badge> }</FormLabel>
                <div className="lg:flex-row flex flex-col  items-center gap-4">
                  <Input
                    placeholder="Search by name, chest no, or batch..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    className="max-w-md"
                  />
                  <p className="text-sm text-muted-foreground">
                    Showing {paginatedParticipants?.length || 0} of{" "}
                    {filteredAndSearchedParticipants?.length || 0} participants
                  </p>
                </div>
                <div className="grid lg:grid-cols-2 gap-4 max-h-[400px] overflow-y-auto">
                  {paginatedParticipants?.map(({ participant, section }) => (
                    <Card
                      key={participant.id}
                      className={`cursor-pointer transition-colors hover:bg-accent/50 ${
                        selectedParticipants.includes(participant.id)
                          ? "border-primary/25 bg-linear-to-br from-purple-200 to-orange-200"
                          : ""
                      }`}
                      onClick={() => {
                        const newSelected = selectedParticipants.includes(
                          participant.id
                        )
                          ? selectedParticipants.filter(
                              (id) => id !== participant.id
                            )
                          : [...selectedParticipants, participant.id];
                        setSelectedParticipants(newSelected);
                      }}
                    >
                      <CardHeader className="p-4">
                        <CardTitle className="text-sm font-medium">
                          {participant.fullName}
                        </CardTitle>
                        <CardDescription>
                          {participant.chestNo
                            ? `Chest number ${participant.chestNo}`
                            : "Gets a chest number when added"} {participant.no && `, ID ${participant.no}`}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="p-4 pt-0">
                        <div className="flex gap-2">
                          <Badge>{section.name}</Badge>
                          <Badge variant="outline">{participant.batch}</Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
                {totalPages > 1 && (
                  <div className="flex justify-center gap-2 mt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      Previous
                    </Button>
                    <div className="flex items-center gap-2">
                      <span className="text-sm">
                        Page {page} of {totalPages}
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={page === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(-1)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    mutation.isPending ||
                    selectedParticipants.length >
                      (selectedItem.maxParticipants || Infinity) ||
                    selectedParticipants.length < selectedItem.minParticipants
                  }
                >
                  Create Registration
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
