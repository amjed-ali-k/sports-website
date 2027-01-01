import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@sports/ui";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@sports/ui";
import { Input } from "@sports/ui";
import { useToast } from "@sports/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { apiClient } from "@/lib/api";
import { FileUpload } from "@/components/file-upload";
import { useNavigate, useParams } from "react-router-dom";
import { CertificateInput, singleCertTemplate } from "@/components/certInput";

const eventSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(1),
  startDate: z.string().min(1, "Date is required"),
  endDate: z.string().min(1, "Date is required"),
  description: z.string().optional(),
  eventStartTime: z.string().nullish(),
  eventEndTime: z.string().nullish(),
  issuer: z.string().optional(),
  issuerDescription: z.string().optional(),
  registrationStartDate: z.string().nullish(),
  registrationEndDate: z.string().nullish(),
  image: z.string().nullish(),
  maxRegistrationPerParticipant: z.number().int().min(1),
  participationCertificate: z.string().optional(),
  participationBg: z.string().optional(),
  firstPrizeCertificate: z.string().optional(),
  firstPrizeCertificateBg: z.string().optional(),
  secondPrizeCertificate: z.string().optional(),
  secondPrizeCertificateBg: z.string().optional(),
  thirdPrizeCertificate: z.string().optional(),
  thirdPrizeCertificateBg: z.string().optional(),
});

const certificatesSchema = z
  .object({
    participation: singleCertTemplate,
    first: singleCertTemplate,
    second: singleCertTemplate,
    third: singleCertTemplate,
  })
  .nullish();

type EventFormValues = z.infer<typeof eventSchema>;

export default function EditEventsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      id: undefined,
    },
  });

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiClient.getEvents(),
  });

  const eventId = useParams().eventId;

  const editingEvent = events.find((event) => event.id === Number(eventId));

  const { reset } = form;
  useEffect(() => {
    if (editingEvent)
      reset({
        ...editingEvent,
        startDate: new Date(editingEvent.startDate).toISOString().split("T")[0],
        endDate: new Date(editingEvent.endDate).toISOString().split("T")[0],
        participationCertificate: JSON.stringify(
          editingEvent.certificateTemplates?.participation
        ),
        firstPrizeCertificate: JSON.stringify(
          editingEvent.certificateTemplates?.first
        ),
        secondPrizeCertificate: JSON.stringify(
          editingEvent.certificateTemplates?.second
        ),
        thirdPrizeCertificate: JSON.stringify(
          editingEvent.certificateTemplates?.third
        ),
        participationBg:
          editingEvent.certificateTemplates?.participation
            ?.certificateBackground,
        firstPrizeCertificateBg:
          editingEvent.certificateTemplates?.first?.certificateBackground,
        secondPrizeCertificateBg:
          editingEvent.certificateTemplates?.second?.certificateBackground,
        thirdPrizeCertificateBg:
          editingEvent.certificateTemplates?.third?.certificateBackground,
        description: editingEvent.description ?? "",
        issuer: editingEvent.issuer ?? "",
        issuerDescription: editingEvent.issuerDescription ?? "",
      });
  }, [editingEvent, reset]);

  const mutation = useMutation({
    mutationFn: async (values: EventFormValues) => {
      if (!editingEvent) return;

      const certificates = certificatesSchema.parse({
        participation: values.participationCertificate
          ? JSON.parse(values.participationCertificate)
          : undefined,
        first: values.firstPrizeCertificate
          ? JSON.parse(values.firstPrizeCertificate)
          : undefined,
        second: values.secondPrizeCertificate
          ? JSON.parse(values.secondPrizeCertificate)
          : undefined,
        third: values.thirdPrizeCertificate
          ? JSON.parse(values.thirdPrizeCertificate)
          : undefined,
      });

      if (certificates?.first && values.firstPrizeCertificateBg) {
        certificates.first.certificateBackground =
          values.firstPrizeCertificateBg;
      }
      if (certificates?.second && values.secondPrizeCertificateBg) {
        certificates.second.certificateBackground =
          values.secondPrizeCertificateBg;
      }
      if (certificates?.third && values.thirdPrizeCertificateBg) {
        certificates.third.certificateBackground =
          values.thirdPrizeCertificateBg;
      }
      if (certificates?.participation && values.participationBg) {
        certificates.participation.certificateBackground =
          values.participationBg;
      }

      if (values.endDate < values.startDate) {
        throw new Error("End date can't be before the start date");
      }

      const res = await apiClient.updateEvent(editingEvent.id, {
        ...values,
        startDate: new Date(values.startDate).toISOString(),
        endDate: new Date(values.endDate).toISOString(),
        certificateTemplates: certificates,
      });
      if ("error" in res) {
        throw new Error(res.error);
      } else {
        return res;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      toast({
        title: "Success",
        description: "Event updated successfully",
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

  const onSubmit = (values: EventFormValues) => {
    mutation.mutate(values);
  };
  const navigate = useNavigate();
  if (isLoading) return <p>Loading</p>;

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="display text-4xl lg:text-[42px]">
          Edit event - {editingEvent?.name}
        </h1>
        <Button variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Event Details</CardTitle>
          <CardDescription>
            Update event by filling the following form
          </CardDescription>
        </CardHeader>
        <CardContent>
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
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
  <FormField
                control={form.control}
                name="issuer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Certificate Issuer</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="issuerDescription"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Certificate Issuer Description</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid sm:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="maxRegistrationPerParticipant"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Registration per Participant</FormLabel>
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
                  name="startDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start Date</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value ?? ""} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="endDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>End Date</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value ?? ""} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="image"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cover Image</FormLabel>
                    <FormControl>
                      <div className="flex gap-4">
                        {field.value && (
                          <img
                            src={field.value}
                            className="w-full rounded-md overflow-hidden h-[78px] object-cover"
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
              <CertificateInput
                label="Participation Certificate Config"
                name="participationCertificate"
                bgName="participationBg"
              />
              <CertificateInput
                label="First Prize Certificate Config"
                name="firstPrizeCertificate"
                bgName="firstPrizeCertificateBg"
              />
              <CertificateInput
                label="Second Prize Certificate Config"
                name="secondPrizeCertificate"
                bgName="secondPrizeCertificateBg"
              />
              <CertificateInput
                label="Third Prize Certificate Config"
                name="thirdPrizeCertificate"
                bgName="thirdPrizeCertificateBg"
              />

              <Button
                type="submit"
                className="w-full"
                disabled={mutation.isPending}
              >
                Update event
              </Button>
            </form>
        
        </Form>
        </CardContent>
      </Card>
    </div>
  );
}
