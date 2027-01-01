/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  /** Site that serves the generated certificates. */
  readonly VITE_CERTIFICATE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
