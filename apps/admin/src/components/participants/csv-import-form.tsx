import { useRef, useState } from "react";
import { Button } from "@sports/ui";
import { Input } from "@sports/ui";
import { Alert, AlertDescription } from "@sports/ui";
import { Upload } from "lucide-react";
import Papa from "papaparse";

export interface CSVRow {
  fullName: string;
  sectionId: number;
  batch: string;
  gender: "male" | "female";
  no: string;
  avatar?: string;
  chestNo?: string;
}

const REQUIRED_FIELDS = ["fullName", "department", "batch", "gender", "no"];

type Section = { id: number; name: string; slug: string | null };

/** By name or short name, or by the ID that older lists have. */
const findSection = (sections: Section[], text: string) => {
  const wanted = text.toLowerCase();
  return sections.find(
    ({ id, name, slug }) =>
      name.trim().toLowerCase() === wanted ||
      slug?.trim().toLowerCase() === wanted ||
      String(id) === wanted
  );
};

const parseRow = (
  row: Record<string, string | undefined>,
  sections: Section[]
): CSVRow | null => {
  const text = (field: string) => row[field]?.trim() ?? "";
  const sectionId = findSection(sections, text("department"))?.id;
  const gender = text("gender").toLowerCase();
  if (
    REQUIRED_FIELDS.some((field) => !text(field)) ||
    !sectionId ||
    (gender !== "male" && gender !== "female")
  ) {
    return null;
  }
  return {
    fullName: text("fullName"),
    sectionId,
    batch: text("batch"),
    gender,
    no: text("no"),
    avatar: text("avatar") || undefined,
    chestNo: text("chestNo") || undefined,
  };
};

interface CSVImportFormProps {
  onImport: (data: CSVRow[]) => void;
  isLoading: boolean;
  sections: Section[];
}

export function CSVImportForm({ onImport, isLoading, sections }: CSVImportFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>("");

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Lets the same file be picked again once it has been corrected.
    event.target.value = "";

    Papa.parse<Record<string, string | undefined>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      // Older lists have the department's ID in this column.
      transformHeader: (header) =>
        header.trim() === "sectionId" ? "department" : header.trim(),
      complete: ({ data, meta }) => {
        const missingFields = REQUIRED_FIELDS.filter(
          (field) => !meta.fields?.includes(field)
        );
        if (missingFields.length > 0) {
          setError(`Missing required fields: ${missingFields.join(", ")}`);
          return;
        }

        const rows = data.map((row) => parseRow(row, sections));
        // +2: rows are counted from 1 and the first line holds the headers.
        const invalidLines = rows.flatMap((row, i) => (row ? [] : [i + 2]));
        if (invalidLines.length > 0) {
          setError(
            `Nothing was imported. Fix the data on line ${invalidLines.join(", ")}`
          );
          return;
        }
        const validRows = rows.filter((row) => row !== null);
        if (validRows.length === 0) {
          setError("No data found in CSV");
          return;
        }

        setError("");
        onImport(validRows);
      },
      error: () => {
        setError("Failed to parse CSV file");
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <Input
          type="file"
          accept=".csv"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
        />
        <Button
          onClick={() => fileInputRef.current?.click()}
          disabled={isLoading}
        >
          <Upload className="mr-2 h-4 w-4" />
          {isLoading ? "Importing..." : "Select CSV File"}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="text-sm text-muted-foreground">
        <p>CSV file should contain the following columns:</p>
        <ul className="list-disc list-inside mt-2">
          <li>fullName (required)</li>
          <li>
            department (required, its name or short name:{" "}
            {sections.map(({ name, slug }) => slug || name).join(", ")})
          </li>
          <li>batch (required)</li>
          <li>gender (required, 'male' or 'female')</li>
          <li>
            no (required, unique identification number like registration no or
            admission number)
          </li>
          <li>avatar (optional, URL)</li>
          <li>
            chestNo (optional, for the event above; the next number of the department if left
            blank)
          </li>
        </ul>
      </div>
    </div>
  );
}
