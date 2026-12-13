export interface ZipEntry { name: string; data: Uint8Array }
export function crc32(buf: Uint8Array): number;
export function makeZip(entries: ZipEntry[]): Uint8Array;
export function readZip(buf: Uint8Array): ZipEntry[];
