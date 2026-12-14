// Minimal Node typings for the bench CLI (no @types/node: AGENTS §1 dev dependencies).
declare module 'os' {
  export function cpus(): { model: string }[];
  export function platform(): string;
  export function totalmem(): number;
}
