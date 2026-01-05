import { createClient } from '@supabase/supabase-js'

// Browser client - anon key for reads only
export const supabaseClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)
