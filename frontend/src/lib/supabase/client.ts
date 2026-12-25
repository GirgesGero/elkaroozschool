import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';

export type TypedSupabaseClient = SupabaseClient<Database>;

/**
 * Lazily-initialised browser Supabase client.
 */
let sharedBrowserInstance: TypedSupabaseClient | null = null;
let sharedProxyInstance: TypedSupabaseClient | null = null;

export function createClient(): TypedSupabaseClient {
  if (typeof window !== 'undefined' && sharedProxyInstance) {
    return sharedProxyInstance;
  }

  let real: TypedSupabaseClient | null = null;

  const resolve = (): TypedSupabaseClient => {
    if (typeof window !== 'undefined' && sharedBrowserInstance) {
      return sharedBrowserInstance;
    }
    if (!real) {
      // @supabase/ssr@0.5.2 ships an older bundled SupabaseClient generic arity than @supabase/supabase-js@2.49+;
      // bridge at the constructor boundary so every caller retains full typed Database tables & RPCs.
      real = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ) as unknown as TypedSupabaseClient;
      if (typeof window !== 'undefined') {
        sharedBrowserInstance = real;
      }
    }
    return real;
  };

  const proxy = new Proxy({} as TypedSupabaseClient, {
    get(_target, prop, receiver) {
      const value = Reflect.get(resolve() as object, prop, receiver);
      return typeof value === 'function' ? value.bind(resolve()) : value;
    },
  });

  if (typeof window !== 'undefined') {
    sharedProxyInstance = proxy;
  }

  return proxy;
}
