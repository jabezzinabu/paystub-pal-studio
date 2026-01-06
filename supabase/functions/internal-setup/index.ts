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
    const expectedKey = Deno.env.get('INTERNAL_SETUP_KEY') || 'paystub-internal-2025'
    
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

    const { companyData, userId } = await req.json()
    
    console.log('Creating company for user:', userId)
    console.log('Company data:', companyData)

    // 1. Create company
    const { data: company, error: companyError } = await supabaseAdmin
      .from('companies')
      .insert(companyData)
      .select()
      .single()

    if (companyError) {
      console.error('Error creating company:', companyError)
      return new Response(JSON.stringify({ error: companyError.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    console.log('Company created:', company.id)

    // 2. Update profile with company_id
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .update({ company_id: company.id })
      .eq('user_id', userId)

    if (profileError) {
      console.error('Error updating profile:', profileError)
      // Don't fail completely, company was created
    } else {
      console.log('Profile updated with company_id')
    }

    // 3. Assign admin role
    const { error: roleError } = await supabaseAdmin
      .from('user_roles')
      .insert({ user_id: userId, company_id: company.id, role: 'admin' })

    if (roleError) {
      console.error('Error assigning admin role:', roleError)
      // Don't fail completely, company was created
    } else {
      console.log('Admin role assigned')
    }

    return new Response(JSON.stringify({ company }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('Internal setup error:', errorMessage)
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
