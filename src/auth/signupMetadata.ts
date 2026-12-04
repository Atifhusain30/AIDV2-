import { supabase } from './supabase'

/** The signed-in account's sign-up metadata (only used to carry the sign-up consent tick). */
export async function readSignupMetadata(): Promise<Record<string, unknown> | null> {
  try {
    const { data } = await supabase.auth.getSession()
    return (data.session?.user?.user_metadata as Record<string, unknown> | undefined) ?? null
  } catch {
    return null
  }
}
