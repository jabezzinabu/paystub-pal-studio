import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-setup-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const setupKey = req.headers.get('x-setup-key')
    const expectedKey = Deno.env.get('INTERNAL_SETUP_KEY')
    
    // The key lives only in the function's secrets, never in the code.
    if (!expectedKey) {
      console.error('INTERNAL_SETUP_KEY is not set')
      return new Response(JSON.stringify({ error: 'Company setup is not switched on yet' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    if (setupKey !== expectedKey) {
      console.log('Unauthorized: Invalid setup key')
      return new Response(JSON.stringify({ error: 'Unauthorized - Invalid setup key' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // Use service role to bypass RLS
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // The company goes to whoever is signed in, never to an id sent in the request.
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '')
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Please sign in again' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }
    const userId = user.id

    const { data: existingProfile } = await supabaseAdmin
      .from('profiles')
      .select('company_id')
      .eq('user_id', userId)
      .maybeSingle()
    if (existingProfile?.company_id) {
      return new Response(JSON.stringify({ error: 'This account already has a company' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const { companyData: input } = await req.json()
    const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
    const companyData = {
      name: text(input?.name),
      address_line1: text(input?.address_line1),
      address_line2: text(input?.address_line2),
      city: text(input?.city),
      state: text(input?.state),
      zip_code: text(input?.zip_code),
      ein: text(input?.ein),
    }
    if (!companyData.name) {
      return new Response(JSON.stringify({ error: 'Company name is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 1. Create company
    const { data: company, error: companyError } = await supabaseAdmin
      .from('companies')
      .insert(companyData)
      .select()
      .single()

    if (companyError) {
      console.error('Error creating company:', companyError.code)
      return new Response(JSON.stringify({ error: companyError.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 2. Link the user to it, then 3. make them its admin. Without both, the account can't be
    // used and the user can no longer repair it themselves, so take the company back out.
    const { data: linked, error: profileError } = await supabaseAdmin
      .from('profiles')
      .update({ company_id: company.id })
      .eq('user_id', userId)
      .select('id')

    const { error: roleError } = profileError || !linked?.length
      ? { error: null }
      : await supabaseAdmin
          .from('user_roles')
          .insert({ user_id: userId, company_id: company.id, role: 'admin' })

    if (profileError || !linked?.length || roleError) {
      console.error('Error linking company:', profileError?.code || roleError?.code || 'no profile')
      await supabaseAdmin.from('profiles').update({ company_id: null }).eq('user_id', userId)
      await supabaseAdmin.from('companies').delete().eq('id', company.id)
      return new Response(JSON.stringify({ error: 'The company could not be set up. Please try again.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    return new Response(JSON.stringify({ company }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  } catch (error: unknown) {
    console.error('Internal setup error:', error instanceof Error ? error.name : 'unknown')
    return new Response(JSON.stringify({ error: 'The company could not be set up' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
