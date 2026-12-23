/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Signalling server for the public screen link. Defaults to the PeerJS cloud. */
  readonly VITE_PEER_HOST?: string;
  readonly VITE_PEER_PORT?: string;
  readonly VITE_PEER_PATH?: string;
  readonly VITE_PEER_SECURE?: string;
}

interface Window {
  /** Set up in index.html, before anything else can fail to load. */
  belfry?: {
    /** A page is on screen, so earlier failures no longer count. */
    loaded: () => void;
    /** Reloads in a moment. False once that has been tried often enough. */
    again: () => boolean;
    /** Someone asked for another try, so start counting afresh. */
    retry: () => void;
  };
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
