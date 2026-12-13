export const SDK_URL: string;
export const LIMITS: { maxFiles: number; targetFiles: number; maxBytes: number; targetBytes: number };
export function checkBundle(files: { name: string; data: Uint8Array }[]): { errors: string[]; warnings: string[]; totalBytes: number };
