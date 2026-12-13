// The two node:fs calls the i18n lint test uses (no @types/node: dev dependencies are limited, AGENTS §1).
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readdirSync(path: string): string[];
}
