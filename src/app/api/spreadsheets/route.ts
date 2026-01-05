import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase'

export async function GET() {
    const { data, error } = await supabaseServer
        .from('spreadsheets')
        .select('*')
        .order('created_at', { ascending: false })

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data)
}

export async function POST(request: Request) {
    const body = await request.json().catch(() => ({}))
    const name = body.name || 'Untitled Spreadsheet'

    const { data, error } = await supabaseServer
        .from('spreadsheets')
        .insert({ name })
        .select()
        .single()

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data, { status: 201 })
}
