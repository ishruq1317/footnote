import { supabase } from './supabase'

/**
 * One click into the demo: an anonymous session plus a private copy of the sample company,
 * so one visitor cannot break the demo for the next. Sandboxes are purged after 24 hours.
 */
export async function startDemo() {
  const { data } = await supabase.auth.getSession()
  if (!data.session) {
    const { error } = await supabase.auth.signInAnonymously()
    if (error) throw error
  } else if (!data.session.user.is_anonymous) {
    return // a real account: just open the app
  }
  const { error } = await supabase.rpc('create_demo_sandbox')
  if (error) throw error
}
