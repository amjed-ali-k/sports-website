/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  /** Service that draws the certificates. */
  readonly VITE_CERT_IMAGE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
