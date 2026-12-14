import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

const TRANSIENT_STATUSES = new Set([502, 503, 504, 520, 521, 522, 523, 524]);

async function retryFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const delays = [350, 900];
  let lastError: unknown;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const res = await fetch(input, init);
      if (!TRANSIENT_STATUSES.has(res.status) || attempt === delays.length) {
        return res;
      }
    } catch (err) {
      lastError = err;
      if (attempt === delays.length) {
        throw err;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
  }

  throw lastError;
}

/**
 * Returns the singleton server-side Supabase client using the service role key.
 * Automatically retries transient cold-start/network errors.
 * Never import this module from client components.
 */
export function getServerSupabase(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: retryFetch,
    },
  });

  return cachedClient;
}

export function getPhotoBucket(): string {
  return process.env.SUPABASE_PHOTO_BUCKET || "kapsul-photos";
}
