import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

/** D1 constraint failures arrive wrapped by drizzle, so look through the cause chain. */
const errorText = (error: unknown): string => {
  const parts: string[] = [];
  let current: unknown = error;
  while (current instanceof Error) {
    parts.push(current.message);
    current = current.cause;
  }
  return parts.join("\n");
};

/** Every failure is returned as JSON with both keys the clients look at. */
const body = (message: string) => ({ error: message, message });

export const onError = (error: Error, c: Context) => {
  if (error instanceof HTTPException) {
    return c.json(body(error.message || "Request failed"), error.status);
  }

  const text = errorText(error);
  if (text.includes("UNIQUE constraint failed")) {
    const column = /UNIQUE constraint failed: \w+\.(\w+)/.exec(text)?.[1];
    return c.json(
      body(`A record with this ${column ?? "value"} already exists`),
      409
    );
  }
  if (text.includes("FOREIGN KEY constraint failed")) {
    return c.json(
      body("This record is used by, or refers to, another record"),
      409
    );
  }

  console.error(error);
  return c.json(body("Internal server error"), 500);
};
