// Deletes the signed-in user's account. All of their rows go with it because every table
// references auth.users with ON DELETE CASCADE.
//
// Runs on Supabase Edge Functions (Deno). SUPABASE_URL, SUPABASE_ANON_KEY and
// SUPABASE_SERVICE_ROLE_KEY are provided by the platform; the service role key never reaches the browser.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return new Response('Not signed in', { status: 401, headers: cors })

  // Work out who is asking from their own token, never from anything in the request body.
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data, error } = await asUser.auth.getUser()
  if (error || !data.user) return new Response('Not signed in', { status: 401, headers: cors })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { error: delError } = await admin.auth.admin.deleteUser(data.user.id)
  if (delError) return new Response('Could not delete the account', { status: 500, headers: cors })

  return new Response(JSON.stringify({ deleted: true }), {
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
})
