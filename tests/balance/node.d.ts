// Minimal Node typings for the balance CLI (no @types/node: AGENTS §1 dev dependencies).
declare const process: { env: Record<string, string | undefined>; exit(code: number): never };
declare module 'fs' { export function writeFileSync(path: string, data: string): void }
