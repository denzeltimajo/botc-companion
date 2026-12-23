/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Signalling server for the public screen link. Defaults to the PeerJS cloud. */
  readonly VITE_PEER_HOST?: string;
  readonly VITE_PEER_PORT?: string;
  readonly VITE_PEER_PATH?: string;
  readonly VITE_PEER_SECURE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
