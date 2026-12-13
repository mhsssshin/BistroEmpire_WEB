export const PURE_DIRS: string[];
export function stripComments(src: string): string;
export function checkSource(file: string, text: string, pureRoots?: string[]): string[];
export function checkTree(dirs?: string[]): string[];
