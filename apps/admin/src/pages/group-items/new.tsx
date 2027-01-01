import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@sports/ui";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@sports/ui";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@sports/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sports/ui";
import { Input } from "@sports/ui";
import { useToast } from "@sports/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { apiClient } from "@/lib/api";
import { cn } from "@/lib/utils";
import { iconsList } from "@/components/icon";

const itemSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(1, "Name is required"),
  eventId: z.number(),
  gender: z.enum(["male", "female", "any"]),
  pointsFirst: z.number().min(0),
  pointsSecond: z.number().min(0),
  pointsThird: z.number().min(0),
  minParticipants: z.number().min(1),
  maxParticipants: z.number().min(1),
  iconName: z.string().optional().nullable(),
});

export type ItemFormValues = z.infer<typeof itemSchema>;

export const NewItemFormDialog = ({ eventId }: { eventId?: number }) => {
  const [isOpen, setIsOpen] = useState(false);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      name: "",
      gender: "any",
      pointsFirst: 5,
      pointsSecond: 3,
      pointsThird: 1,
    },
  });

  const { setValue } = form;
  useEffect(() => {
    if (isOpen && eventId) setValue("eventId", eventId);
  }, [isOpen, eventId, setValue]);

  const { data: events } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiClient.getEvents(),
  });

  const mutation = useMutation({
    mutationFn: async (values: ItemFormValues) => {
      const res = await apiClient.createGroupItem({ ...values });
      if ("error" in res) {
        throw new Error("The program was not saved");
      } else {
        return res;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-items"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      setIsOpen(false);
      form.reset();
      toast({
        title: "Saved",
        description: "The program was added",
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

  const onSubmit = (values: ItemFormValues) => {
    mutation.mutate(values);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">New group program</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            New group program
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="eventId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Event</FormLabel>
                  <Select
                    onValueChange={(value) => field.onChange(parseInt(value))}
                    value={field.value?.toString() ?? ""}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select event" />
                    </SelectTrigger>
                    <SelectContent>
                      {events?.map((ev: any) => (
                        <SelectItem key={ev.id} value={ev.id.toString()}>
                          {ev.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="gender"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Gender</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value ?? ""}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="any">Any</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid sm:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="pointsFirst"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Points for first</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                        onChange={(e) =>
                          field.onChange(parseInt(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="pointsSecond"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Points for second</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                        onChange={(e) =>
                          field.onChange(parseInt(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="pointsThird"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Points for third</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                        onChange={(e) =>
                          field.onChange(parseInt(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="minParticipants"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Min Participants</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                        onChange={(e) =>
                          field.onChange(parseInt(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="maxParticipants"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Max Participants</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                        onChange={(e) =>
                          field.onChange(parseInt(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="iconName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Icon</FormLabel>
                  <FormControl>
                    <div className="flex gap-2 flex-wrap">
                      {iconsList.map(({ name, icon: Icon }) => (
                        <Button
                          key={name}
                          variant="outline"
                          type="button"
                          role="button"
                          className={cn("p-2", {
                            "bg-slate-200 ring-slate-500 ring-2":
                              field.value === name,
                          })}
                          onClick={() => field.onChange(name)}
                          aria-pressed={field.value === name}
                        >
                          <Icon className="size-6" />
                        </Button>
                      ))}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {/* <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Status</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value ?? ""}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yet_to_begin">
                      Yet to Begin
                    </SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                    <SelectItem value="hidden">Hidden</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          /> */}

            <Button
              type="submit"
              className="w-full"
              disabled={mutation.isPending}
            >
              Add program
            </Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
