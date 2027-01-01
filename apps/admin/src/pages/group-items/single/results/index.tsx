import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  SelectGroup,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sports/ui";
import { Button } from "@sports/ui";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@sports/ui";
import { Form, FormField, FormItem, FormLabel, FormMessage } from "@sports/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sports/ui";
import { useToast } from "@sports/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { apiClient } from "@/lib/api";
import { formatMark, parseMark } from "@/lib/mark";
import { MarkInput } from "@/components/mark-input";
import { EmptyState } from "@/components/empty-state";
import { Award, Trash } from "lucide-react";
import { useParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useRole } from "@/lib/auth";

const resultSchema = z.object({
  position: z.enum(["first", "second", "third"]),
  registrationId: z.number(),
});

type ResultFormValues = z.infer<typeof resultSchema>;

export function GroupItemResultsPage() {
  const [isOpen, setIsOpen] = useState(false);
  const [mark, setMark] = useState("");
  const { itemId } = useParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<ResultFormValues>({
    resolver: zodResolver(resultSchema),
  });

  const { data: items = [], isLoading: itemsLoading } = useQuery({
    queryKey: ["group-items"],
    queryFn: () => apiClient.getGroupItems(),
  });
  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });
  const currentItem = items?.find((item) => item.id === Number(itemId));
  const { data: _registrations = [] } = useQuery({
    queryKey: ["group-registrations", Number(itemId)],
    queryFn: () => {
      if (!currentItem) return [];
      return apiClient.getGroupRegistration(currentItem.id);
    },
    enabled: !!currentItem,
  });

  const registrations = "error" in _registrations ? [] : _registrations;

  const { data: results, isLoading: resultsLoading } = useQuery({
    queryKey: ["group-results"],
    queryFn: () => apiClient.getGroupResults(),
    enabled: !!currentItem,
  });

  const markType = currentItem?.markType;
  const markValue = mark.trim() && markType ? parseMark(mark, markType) : null;
  const markIsInvalid = markValue === undefined;

  const mutation = useMutation({
    mutationFn: async (values: ResultFormValues) => {
      const res = await apiClient.createGroupResult({
        ...values,
        groupRegistrationId: Number(values.registrationId),
        mark: markValue,
      });
      if ("error" in res) {
        throw new Error(res.error);
      } else {
        return res;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-results"] });
      setIsOpen(false);
      form.reset();
      setMark("");
      toast({
        title: "Success",
        description: "Result added successfully",
      });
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

  const onSubmit = (values: ResultFormValues) => {
    if (!isAdmin) {
      toast({
        title: "Error",
        description: "You don't have permission to perform this action",
        variant: "destructive",
      });
      return;
    }
    if (markIsInvalid) return;
    mutation.mutate(values);
  };

  const isManager = useRole("manager");
  const deletion = useMutation({
    mutationFn: (id: number) => apiClient.deleteGroupResult(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-results"] });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
  const handleDelete = (id: number) => {
    if (window.confirm("Delete this result?")) deletion.mutate(id);
  };

  const itemResults =
    results?.filter(({ item }) => item.id === Number(itemId)) ?? [];

  const isLoading = itemsLoading;
  if (isLoading) return <div>Loading...</div>;

  return (
    <div className="container mx-auto py-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Results Management</h1>
        {isAdmin && (
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button>Add Result</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Result</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  className="space-y-4"
                >
                  <FormField
                    control={form.control}
                    name="position"
                    render={({ field }) => (
                      <FormItem className="space-y-3">
                        <FormLabel>Position</FormLabel>
                        <div className="grid grid-cols-3 gap-4">
                          {["first", "second", "third"].map((position) => (
                            <label
                              key={position}
                              className={cn(
                                "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 p-4 text-center hover:bg-accent",
                                {
                                  "border-primary bg-primary/10":
                                    field.value === position,
                                  "border-muted": field.value !== position,
                                  "bg-amber-100 hover:bg-amber-100":
                                    position === "first",
                                  "bg-gray-100 hover:bg-gray-100":
                                    position === "second",
                                  "bg-rose-50 hover:bg-rose-100":
                                    position === "third",
                                }
                              )}
                            >
                              <input
                                type="radio"
                                className="sr-only"
                                {...field}
                                value={position}
                                checked={field.value === position}
                              />
                              <span className="text-lg font-semibold capitalize">
                                {position}
                              </span>
                              <span className="text-sm text-muted-foreground">
                                {position === "first"
                                  ? "Gold"
                                  : position === "second"
                                    ? "Silver"
                                    : "Bronze"}
                              </span>
                            </label>
                          ))}
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="registrationId"
                    render={({ field }) => {
                      return (
                        <FormItem>
                          <FormLabel>Participant</FormLabel>
                          <Select
                            onValueChange={(value) =>
                              field.onChange(parseInt(value))
                            }
                            value={field.value?.toString() ?? ""}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select participant" />
                            </SelectTrigger>
                            <SelectContent className="overflow-y-auto max-h-[10rem]">
                              <SelectGroup>
                                {registrations
                                  ?.filter(
                                    ({ registration: reg }) =>
                                      reg.groupItemId === Number(itemId) &&
                                      !results?.find(
                                        (e) =>
                                          e.result.groupRegistrationId ===
                                          reg.id
                                      )
                                  )
                                  .map(
                                    ({ registration: reg, participants }) => {
                                      const users = JSON.parse(
                                        participants
                                      ) as {
                                        id: number;
                                        name: string;
                                        chestNo: string;
                                        sectionId: string;
                                        batch: string;
                                      }[];

                                      const user = users[0];

                                      return (
                                        <SelectItem
                                          key={reg.id}
                                          value={reg.id.toString()}
                                        >
                                          {reg.name ?? "-"} {" | "}
                                          {user.name} ({user.chestNo}) and{" "}
                                          {users.length - 1} others
                                        </SelectItem>
                                      );
                                    }
                                  )}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />

                  <MarkInput
                    type={markType}
                    value={mark}
                    onChange={setMark}
                    invalid={markIsInvalid}
                  />

                  <Button type="submit" className="w-full" disabled={mutation.isPending}>
                    Add Result
                  </Button>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Position</TableHead>
            <TableHead>Participant</TableHead>
            <TableHead>Section</TableHead>
            <TableHead>Points</TableHead>
            {markType && <TableHead>Result</TableHead>}
            {isManager && <TableHead>Action</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {resultsLoading ? (
            <>
              {Array.from({ length: 5 }).map((_, index) => (
                <TableRow key={index}>
                  <TableCell>
                    <div className="h-4 w-16 animate-pulse rounded-sm bg-muted"></div>
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-32 animate-pulse rounded-sm bg-muted"></div>
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-24 animate-pulse rounded-sm bg-muted"></div>
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-12 animate-pulse rounded-sm bg-muted"></div>
                  </TableCell>
                </TableRow>
              ))}
            </>
          ) : itemResults.length ? (
            itemResults.map(({ result, participants }) => {
                const users = JSON.parse(participants) as {
                  id: number;
                  name: string;
                  chestNo: string;
                  sectionId: string;
                  batch: string;
                }[];

                const user = users[0];
                return (
                  <TableRow key={result.id}>
                    <TableCell className="capitalize">
                      {result.position}
                    </TableCell>
                    <TableCell>
                      {user.name} ({user.chestNo}) and {users.length - 1} others
                    </TableCell>

                    <TableCell>
                      {
                        sections.find(
                          (section) => section.id === Number(user.sectionId)
                        )?.name
                      }
                    </TableCell>
                    <TableCell>{result.points}</TableCell>
                  {markType && (
                    <TableCell>{formatMark(result.mark, markType)}</TableCell>
                  )}
                    {isManager && (
                      <TableCell>
                        <Button
                          variant="destructive"
                          aria-label="Delete result"
                          onClick={() => handleDelete(result.id)}
                          disabled={deletion.isPending}
                        >
                          <Trash className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
          ) : (
            <TableRow>
              <TableCell colSpan={5} className="h-96">
                <EmptyState
                  icon={Award}
                  title="No results found"
                  description="Results will be listed here once they are added."
                />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
