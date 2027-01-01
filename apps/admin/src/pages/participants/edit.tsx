import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormControl,
  FormDescription,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
} from "@sports/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Form, FormField, FormItem, FormLabel, FormMessage } from "@sports/ui";
import { Input } from "@sports/ui";
import { Button } from "@sports/ui";
import { FileUpload } from "@/components/file-upload";
import { useNavigate, useParams } from "react-router-dom";
import { useEffect } from "react";

const formSchema = z.object({
  fullName: z.string().min(1, "Full name is required"),
  sectionId: z.number().min(1, "Section is required"),
  batch: z.string().min(1, "Batch is required"),
  gender: z.enum(["male", "female"]),
  avatar: z.string().nullish(),
  no: z.string().nullish(),
  chestNo: z.string().nullish(),
});

type ParticipantFormValues = z.infer<typeof formSchema>;

export const EditParticipantsPage = () => {
  const participantId = useParams().participantId;
  const queryClient = useQueryClient();

  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });

  const { data: participants = [] } = useQuery({
    queryKey: ["participants"],
    queryFn: () => apiClient.getParticipants(),
  });

  const participant = participants.find(
    (participant) => participant.participant.id === Number(participantId)
  )?.participant;

  const form = useForm<ParticipantFormValues>({
    resolver: zodResolver(formSchema),
  });

  const { reset } = form;
  useEffect(() => {
    if (participant) reset(participant);
  }, [participant, reset]);

  const { toast } = useToast();

  const updateParticipant = useMutation({
    mutationFn: (data: ParticipantFormValues) =>
      apiClient.updateParticipant(Number(participantId), data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["participants"] });
      toast({
        title: "Success",
        description: "participant has been updated successfully.",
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

  const navigate = useNavigate();

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="display text-4xl lg:text-[42px]">
          Edit Participant - {participant?.fullName}
        </h1>
        <Button variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Participant Details</CardTitle>
          <CardDescription>
            Edit participant by filling the following form
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((data) =>
                updateParticipant.mutate(data)
              )}
              className="space-y-6"
            >
              <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="John Doe"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="no"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>No</FormLabel>
                    <FormControl>
                      <Input placeholder="23424" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Enter the unique identification number. Eg. Admission no,
                      Registration No etc. It can be used to identify
                      participants in later events.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="chestNo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Chest No</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="42"
                        {...field}
                        value={field.value || ""}
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Optional Chest No
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="sectionId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Department</FormLabel>
                    <Select
                      onValueChange={(value) => field.onChange(Number(value))}
                      value={field.value?.toString() ?? ""}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a department" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {sections.map((section) => (
                          <SelectItem
                            key={section.id}
                            value={section.id?.toString() || ""}
                          >
                            {section.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription className="text-xs">
                      {sections.length === 0
                        ? "No departments yet!. Add new section first"
                        : "Select a section/department/branch/trade for the participant."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="batch"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Batch</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="EL2024"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Enter the code of batch. Using codes with{" "}
                      <span className="font-bold">passout year </span>
                      will better. It can be used to identify participants in
                      later events.
                    </FormDescription>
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
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select gender" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="avatar"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Photo</FormLabel>
                    <FormControl>
                      <div>
                        {field.value && (
                          <img
                            src={field.value}
                            className="w-full h-24 object-cover"
                          />
                        )}
                        <FileUpload
                          onFileUpload={({ url }) => field.onChange(url)}
                        />
                      </div>
                    </FormControl>
                  </FormItem>
                )}
              />

              <Button
                type="submit"
                className="w-full"
                disabled={updateParticipant.isPending}
              >
                {updateParticipant.isPending
                  ? "Editing..."
                  : "Edit participant"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
};
