// Type declarations for the Supabase Edge Function when the repository's
// browser TypeScript check scans this Deno-only source directory.
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

declare module 'npm:@supabase/supabase-js@2' {
  export function createClient(...args: any[]): any;
}
