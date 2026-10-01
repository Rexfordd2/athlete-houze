/**
 * Cloudflare Worker environment types for OpenNext.
 * Augments the CloudflareEnv interface declared by @opennextjs/cloudflare.
 *
 * AI binding is configured only on athlete-houze-football-beta-preview
 * (wrangler.preview.jsonc). Production wrangler.jsonc does not declare AI.
 */

declare global {
  interface CloudflareEnv {
    /** Workers AI binding — present on preview Worker only. */
    AI?: {
      run(
        model: string,
        inputs: Record<string, unknown>,
        options?: Record<string, unknown>,
      ): Promise<unknown>;
    };
  }
}

export {};
