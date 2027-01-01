import { hc } from "hono/client";
import type { AppType } from "@sports/api";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** Rejects on error statuses, so that SWR doesn't treat an error body as data. */
const apiFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (!response.ok) {
    throw new ApiError(response.status, `Request failed (${response.status})`);
  }
  return response;
};

export const api = hc<AppType>(import.meta.env.VITE_API_URL, {
  fetch: apiFetch,
}).public;
