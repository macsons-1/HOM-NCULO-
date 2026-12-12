export type DeletionMode = 'system_trash' | 'permanent';

export interface NativeFileItem {
  uri: string;
  metadata?: {
    name: string;
    sizeBytes?: number;
    mimeType?: string;
  };
}

export interface DeleteResult {
  deletedUris: string[];
  failedUris: string[];
  mode: DeletionMode;
  userDenied?: boolean;
}

interface HomunculusFilesPlugin {
  pickFiles?: () => Promise<{ files: NativeFileItem[] }>;
  deleteFiles?: (options: { uris: string[]; mode: DeletionMode }) => Promise<DeleteResult>;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        HomunculusFiles?: HomunculusFilesPlugin;
      };
    };
  }
}

export function isNativeDeletionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) {
    return false;
  }
  const plugin = cap.Plugins?.HomunculusFiles;
  return Boolean(plugin && typeof plugin.deleteFiles === 'function');
}

export async function pickFilesNative(): Promise<NativeFileItem[]> {
  if (!isNativeDeletionAvailable()) return [];
  const plugin = window.Capacitor?.Plugins?.HomunculusFiles;
  if (!plugin || typeof plugin.pickFiles !== 'function') return [];
  try {
    const res = await plugin.pickFiles();
    return Array.isArray(res?.files) ? res.files : [];
  } catch {
    return [];
  }
}

export async function deleteOriginals(uris: string[], mode: DeletionMode): Promise<DeleteResult> {
  if (!isNativeDeletionAvailable() || uris.length === 0) {
    return {
      deletedUris: [],
      failedUris: uris,
      mode,
    };
  }

  const plugin = window.Capacitor?.Plugins?.HomunculusFiles;
  if (!plugin || typeof plugin.deleteFiles !== 'function') {
    return {
      deletedUris: [],
      failedUris: uris,
      mode,
    };
  }

  try {
    const result = await plugin.deleteFiles({ uris, mode });
    return {
      deletedUris: Array.isArray(result?.deletedUris) ? result.deletedUris : [],
      failedUris: Array.isArray(result?.failedUris) ? result.failedUris : uris,
      mode: result?.mode || mode,
      userDenied: Boolean(result?.userDenied),
    };
  } catch {
    return {
      deletedUris: [],
      failedUris: uris,
      mode,
    };
  }
}
