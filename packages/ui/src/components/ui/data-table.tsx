"use client";

import * as React from "react";
import { rankItem } from "@tanstack/match-sorter-utils";
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type Column,
  type ColumnDef,
  type ColumnSort,
  type RowData,
} from "@tanstack/react-table";
import { ChevronDown, ChevronsUpDown, ChevronUp, Search } from "lucide-react";
import { title } from "radash";

import { cn } from "../../lib/utils";
import { Button } from "./button";
import { Input } from "./input";
import { ScrollArea } from "./scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

/** Column definition for `DataTable`. */
export type DataTableColumnDef<TData extends RowData> = ColumnDef<
  typeof features,
  TData,
  any
>;

interface DataTableProps<TData extends RowData> {
  /** Keep this stable between renders, like `data`. */
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  filterPlaceholder?: string;
  stripped?: boolean;
  isLoading?: boolean;
  defaultSort?: ColumnSort;
  endComponent?: React.ReactNode;
  startComponent?: React.ReactNode;
  pageSize?: number;
  hidePagination?: boolean;
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  filterPlaceholder,
  isLoading,
  stripped = false,
  defaultSort,
  endComponent,
  startComponent,
  pageSize = 30,
  hidePagination = false,
}: DataTableProps<TData>) {
  const table = useTable({
    features,
    data,
    columns,
    initialState: {
      sorting: defaultSort ? [defaultSort] : [],
      pagination: {
        pageIndex: 0,
        // Without paging controls every row has to be on the first page.
        pageSize: hidePagination ? Number.MAX_SAFE_INTEGER : pageSize,
      },
    },
    globalFilterFn: (row, columnId, value) =>
      rankItem(row.getValue(columnId), String(value)).passed,
    // By default a column is searchable only if its first row holds a value.
    getColumnCanGlobalFilter: () => true,
  });
  const { rows } = table.getRowModel();

  const handleSearch = React.useCallback(
    (value: string) => table.setGlobalFilter(value),
    [table]
  );

  return (
    <div className="w-full overflow-x-auto">
      {(filterPlaceholder || startComponent || endComponent) && (
        <div className="flex items-center justify-between py-4">
          <div className="flex items-center space-x-2">
            {filterPlaceholder && (
              <DebouncedInput
                placeholder={title(filterPlaceholder)}
                onChange={handleSearch}
              />
            )}
            {startComponent}
          </div>
          <div>{endComponent}</div>
        </div>
      )}

      <ScrollArea className="rounded-md border relative">
        <Table className="w-full">
          <TableHeader className="sticky top-0 bg-background z-10">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length ? (
              rows.map((row) => (
                <TableRow
                  className={cn("group/row", {
                    "even:bg-slate-200/70": stripped,
                  })}
                  key={row.id}
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  {isLoading ? "Loading..." : "No results."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </ScrollArea>
      {!hidePagination &&
        (table.getCanPreviousPage() || table.getCanNextPage()) && (
          <div className="flex items-center justify-end space-x-2 py-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
            </Button>
          </div>
        )}
    </div>
  );
}

// An input that reports its value once typing pauses.
function DebouncedInput({
  onChange,
  debounce = 300,
  ...props
}: {
  onChange: (value: string) => void;
  debounce?: number;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const [value, setValue] = React.useState("");

  React.useEffect(() => {
    const timeout = setTimeout(() => onChange(value), debounce);
    return () => clearTimeout(timeout);
  }, [value, debounce, onChange]);

  return (
    <div className="flex">
      <div className="flex justify-center items-center bg-muted px-3 border border-r-0 rounded-l-md">
        <Search className="size-4" />
      </div>
      <Input
        {...props}
        value={value}
        className="rounded-l-none!"
        onChange={(e) => setValue(e.target.value)}
      />
    </div>
  );
}

interface DataTableColumnHeaderProps<TData extends RowData>
  extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<typeof features, TData, any>;
  title: string;
}

export function DataTableColumnHeader<TData extends RowData>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData>) {
  if (!column.getCanSort()) {
    return <div className={cn(className)}>{title}</div>;
  }

  return (
    <div className={cn("flex items-center space-x-2", className)}>
      <Button
        variant="ghost"
        size="sm"
        className="-ml-3 h-8 data-[state=open]:bg-accent"
        onClick={() => column.toggleSorting()}
      >
        <span>{title}</span>
        {column.getIsSorted() === "desc" ? (
          <ChevronDown className="ml-2 size-4" />
        ) : column.getIsSorted() === "asc" ? (
          <ChevronUp className="ml-2 size-4" />
        ) : (
          <ChevronsUpDown className="ml-2 size-4" />
        )}
      </Button>
    </div>
  );
}
