import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from "@sports/ui";
import { SectionHeading } from "@/components/page";
import { PrintCertificates } from "@/components/print-certificates";
import { useSheet } from "@/lib/programs";
import { EmptyState } from "@/components/empty-state";
import { Award, Eye, EyeClosed } from "lucide-react";
import { SectionName } from "@/components/section-name";
import { apiClient, Certificate } from "@/lib/api";
import { flat } from "radash";
import { certificatePdf } from "@/lib/utils";
import { useParams } from "react-router-dom";
import { useGroupItem } from "@/hooks/use-item";

export function SingleGroupItemCertificatesPage() {
  const { itemId } = useParams();

  const { data: registrations = [], isLoading } = useQuery({
    queryKey: ["group-registrations", Number(itemId)],
    queryFn: () => apiClient.getGroupRegistration(Number(itemId)),
  });
  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });
  const regs = "error" in registrations ? [] : registrations;

  const data = flat(
    regs.map(({ registration, participants }) => {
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

      return users.map((user) => ({
        registration,
        participant: user,
        section,
      }));
    })
  );

  const { data: _pcerts } = useQuery({
    queryKey: ["certificates", Number(itemId), "participation"],
    queryFn: () =>
      itemId
        ? apiClient.getGroupCertificates(itemId.toString(), "participation")
        : null,
  });
  const pCerts = _pcerts ? ("error" in _pcerts ? [] : _pcerts) : [];
  const { toast } = useToast();
  const { data: sheet } = useSheet("group-item", Number(itemId));
  const { currentItem } = useGroupItem(itemId);

  const handleCopyCertificateUrls = () => {
    const links = pCerts.map((e) => ({
      link: `${import.meta.env.VITE_CERTIFICATE_URL}/cert/${e.key}`,
      reg: data?.find((k) => k.participant.id === e.ref),
    }));

    const text = `
Participation Certificates
${currentItem?.name} (${currentItem?.gender}) 
---
${links
  .map((e) => {
    const reg = e.reg;
    const participant = reg?.participant;
    return `${participant?.chestNo}-${participant?.name} : ${e.link}`;
  })
  .join("\n")}
`;
    navigator.clipboard.writeText(text).then(
      () => toast({ title: "Copied" }),
      () => toast({ title: "Copying failed", variant: "destructive" })
    );
  };
  if (isLoading) return <p>Loading</p>;

  return (
    <div >
      {sheet && (
        <section className="mb-10">
          <SectionHeading title="Print certificates" />
          <PrintCertificates
            eventId={sheet.program.eventId}
            eventName={sheet.program.eventName}
            program={{ kind: "group-item", id: Number(itemId), name: sheet.program.name }}
          />
        </section>
      )}
      <SectionHeading title="One by one" />
      <div className="mb-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={handleCopyCertificateUrls}>
          Copy participation certificate links
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Participant</TableHead>
            <TableHead>Chest No</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Participation Certificate</TableHead>
            <TableHead>Result Certificate</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.map((data) => (
            <Row
              key={`${data.registration.id}-${data.participant.id}`}
              {...data}
              pCert={pCerts.find((e) => e.ref === data.participant.id)}
            />
          ))}
          {data?.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="h-96">
                <EmptyState
                  icon={Award}
                  title="No certificates found"
                  description="Certificates will be generated when participants participate in the event."
                />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

const Row = ({
  registration,
  participant,
  pCert,
}: {
  registration: {
    id: number;
    name: string | null;
    createdAt: string;
    sectionId: number | null;
    groupItemId: number;
  };
  participant: {
    id: number;
    name: string;
    chestNo: string;
    sectionId: string;
    batch: string;
  };
  pCert: Certificate | undefined;
}) => {
  const itemId = registration.groupItemId;

  const { data: results } = useQuery({
    queryKey: ["group-results"],
    queryFn: () => apiClient.getGroupResults(),
    enabled: !!itemId,
  });

  const result = results?.find(
    (r) => r.result.groupRegistrationId === registration.id
  );

  const position = result?.result.position;

  const { data: _rcerts } = useQuery({
    queryKey: ["certificates", itemId, position],
    queryFn: () =>
      itemId && position
        ? apiClient.getGroupCertificates(itemId.toString(), position)
        : null,
  });

  const rCert = _rcerts
    ? "error" in _rcerts
      ? null
      : _rcerts.find((c) => c.ref === participant.id)
    : null;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const pCertMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.generateCertificate({
        id: participant.id,
        itemId: registration.groupItemId,
        participantId: participant.id,
        type: "participation",
        itemType: "group-item",
      });
      if ("error" in res) throw new Error(res.error);
      return res;
    },
    onSuccess: (newData) => {
      queryClient.setQueryData(
        ["certificates", itemId, "participation"],
        (d: Certificate[]) => (d ? [...d, newData] : d)
      );
    },
    onError: (e) => {
      toast({
        title: e.message,
        variant: "destructive",
      });
    },
  });

  const rCertMutation = useMutation({
    mutationFn: async () => {
      if (!result) throw new Error("Result not found");
      const res = await apiClient.generateCertificate({
        id: participant.id,
        itemId: registration.groupItemId,
        participantId: participant.id,
        type: position!,
        itemType: "group-item",
      });
      if ("error" in res) throw new Error(res.error);
      return res;
    },
    onSuccess: (newData) => {
      queryClient.setQueryData(
        ["certificates", itemId, position],
        (d: Certificate[]) => (d ? [...d, newData] : d)
      );
    },
    onError: (e) => {
      toast({
        title: e.message,
        variant: "destructive",
      });
    },
  });
  const handleClick = () => pCertMutation.mutate();
  const handleResultClick = () => rCertMutation.mutate();

  return (
    <TableRow key={registration.id}>
      <TableCell>
        {participant.name} ({participant.chestNo})
      </TableCell>
      <TableCell>{participant.chestNo}</TableCell>
      <TableCell>
        <SectionName id={Number(participant.sectionId)} />
      </TableCell>
      <TableCell>
        {!pCert ? (
          <Button
            onClick={handleClick}
            size="sm"
            disabled={pCertMutation.isPending}
          >
            Generate
          </Button>
        ) : (
          <div className="flex gap-x-2">
            <Button asChild size="icon" variant="outline">
              <a
                target="_blank"
                rel="noreferrer"
                href={certificatePdf(pCert.key)}
              >
                <Eye className="size-4" />
              </a>
            </Button>
            <Button asChild size="icon" variant="outline">
              <a
                target="_blank"
                rel="noreferrer"
                href={`${certificatePdf(pCert.key)}?bg=false`}
              >
                <EyeClosed className="size-4" />
              </a>
            </Button>
          </div>
        )}
      </TableCell>
      <TableCell>
        {result ? (
          !rCert ? (
            <Button
              onClick={handleResultClick}
              disabled={rCertMutation.isPending}
              size="sm"
              className="capitalize"
            >
              Generate {result.result.position}
            </Button>
          ) : (
            <div className="flex gap-x-2">
              <Button asChild size="icon" variant="outline">
                <a
                  target="_blank"
                rel="noreferrer"
                  href={certificatePdf(rCert.key)}
                >
                  <Eye className="size-4" />
                </a>
              </Button>
              <Button asChild size="icon" variant="outline">
                <a
                  target="_blank"
                rel="noreferrer"
                  href={`${certificatePdf(rCert.key)}?bg=false`}
                >
                  <EyeClosed className="size-4" />
                </a>
              </Button>
            </div>
          )
        ) : (
          <div />
        )}
      </TableCell>
    </TableRow>
  );
};
