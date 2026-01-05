import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase'

interface Params {
    params: Promise<{ id: string }>
}

export async function GET(request: Request, { params }: Params) {
    const { id } = await params

    const { data, error } = await supabaseServer
        .from('spreadsheets')
        .select('*')
        .eq('id', id)
        .single()

    if (error) {
        if (error.code === 'PGRST116') {
            return NextResponse.json({ error: 'Spreadsheet not found' }, { status: 404 })
        }
        return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data)
}
