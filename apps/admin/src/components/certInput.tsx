import { Button } from "@sports/ui";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@sports/ui";
import { useFormContext } from "react-hook-form";
import * as z from "zod";
import { FileUpload } from "@/components/file-upload";
import { Editor } from "@monaco-editor/react";

export const singleCertTemplate = z
  .object({
    certificateElements: z.array(
      z.object({
        text: z.string().optional(),
        styles: z.looseObject({}),
        variable: z.enum([
          "name",
          "eventName",
          "itemName",
          "position",
          "points",
          "date",
          "id",
          "sectionName",
        ]).optional(),
      })
    ),
    height: z.number(),
    width: z.number(),
    fonts: z.array(z.string()),
    certificateBackground: z.string().optional(),
    issuer: z.string().optional(),
    issuerDescription: z.string().optional(),
  })
  .optional();

type CertificateField =
  | "participationCertificate"
  | "firstPrizeCertificate"
  | "secondPrizeCertificate"
  | "thirdPrizeCertificate";
type BackgroundField =
  | "participationBg"
  | "firstPrizeCertificateBg"
  | "secondPrizeCertificateBg"
  | "thirdPrizeCertificateBg";

export const CertificateInput = ({
  label,
  name,
  bgName,
}: {
  label: string;
  name: CertificateField;
  bgName: BackgroundField;
}) => {
  const form = useFormContext<Partial<Record<CertificateField | BackgroundField, string>>>();

  return (
    <div className="grid gap-y-2 border p-4 rounded-md bg-slate-50/40">
      <FormField
        control={form.control}
        name={name}
        render={({ field }) => (
          <FormItem>
            <div className="flex justify-between">
              <FormLabel>{label}</FormLabel>

              <Button
                role="button"
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  field.onChange(`{
    "certificateElements": [
        {
            "text": "Sample Cert",
            "styles": {
                "position": "absolute",
                "top": 59
            }
        },
        {
            "variable": "name",
            "styles": {
                "position": "absolute",
                "top": 150
            }
        }
    ],
    "height": 300,
    "width": 499,
    "fonts": [
        "Roboto Condensed"
    ]
}`)
                }
              >
                Prefill Sample Data
              </Button>
            </div>
            <FormControl>
              <Editor
                height="200px"
                language="json"
                value={field.value}
                onChange={field.onChange}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={bgName}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Background</FormLabel>
            <FormControl>
              <div className="flex gap-4">
                {field.value && (
                  <img
                    src={field.value}
                    className="w-full rounded-md overflow-hidden h-[78px] object-cover"
                  />
                )}
                <FileUpload onFileUpload={({ url }) => field.onChange(url)} />
              </div>
            </FormControl>
          </FormItem>
        )}
      />
    </div>
  );
};
