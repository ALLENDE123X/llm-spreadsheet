import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase'

interface Params {
    params: Promise<{ id: string }>
}

export async function GET(request: Request, { params }: Params) {
    const { id } = await params
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')

    let query = supabaseServer
        .from('formula_runs')
        .select('*')
        .eq('spreadsheet_id', id)
        .order('created_at', { ascending: false })

    if (status) {
        query = query.eq('status', status)
    }

    const { data, error } = await query

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data)
}
