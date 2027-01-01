/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  /** Site with a page for each certificate. */
  readonly VITE_CERTIFICATE_URL: string;
  /** Service that draws the certificates. */
  readonly VITE_CERT_IMAGE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
