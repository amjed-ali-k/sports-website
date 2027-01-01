import type { Page, Paper } from "./draw";
import type { DrawRequest, DrawResponse } from "./worker";

export type { Design, Page, Paper } from "./draw";

/** Draws on this computer, in a thread of its own so that the page stays usable. */
export const drawCertificates = (
  request: { pages: Page[]; paper: Paper; isSeparate: boolean },
  onProgress: (done: number) => void
) =>
  new Promise<Uint8Array<ArrayBuffer>[]>((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const finish = () => worker.terminate();
    worker.onmessage = ({ data }: MessageEvent<DrawResponse>) => {
      if (data.type === "progress") return onProgress(data.done);
      finish();
      if (data.type === "done") resolve(data.files);
      else reject(new Error(data.message));
    };
    worker.onerror = () => {
      finish();
      reject(new Error("This browser could not draw the certificates"));
    };
    worker.postMessage(request satisfies DrawRequest);
  });
