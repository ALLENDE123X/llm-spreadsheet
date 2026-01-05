import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase'
import { parseFormula, isFormula, computeInputHash } from '@/lib/formula'
import { inngest } from '@/inngest/client'
import type { CellUpdate } from '@/lib/types'

interface Params {
    params: Promise<{ id: string }>
}

export async function GET(request: Request, { params }: Params) {
    const { id } = await params

    const { data, error } = await supabaseServer
        .from('cells')
        .select('*')
        .eq('spreadsheet_id', id)
        .order('row', { ascending: true })
        .order('col', { ascending: true })

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data)
}

export async function POST(request: Request, { params }: Params) {
    const { id: spreadsheetId } = await params
    const body: CellUpdate = await request.json()
    const { row, col, raw_text } = body

    let valueType = 'TEXT'
    let displayValue = raw_text

    if (raw_text && !isNaN(Number(raw_text)) && raw_text.trim() !== '') {
        valueType = 'NUMBER'
        displayValue = raw_text
    }

    const parsedFormula = isFormula(raw_text) ? parseFormula(raw_text) : null

    if (parsedFormula) {
        valueType = 'FORMULA'
        displayValue = 'Queued...'
    }

    const { data: cell, error: cellError } = await supabaseServer
        .from('cells')
        .upsert(
            {
                spreadsheet_id: spreadsheetId,
                row,
                col,
                raw_text,
                display_value: displayValue,
                value_type: valueType,
            },
            {
                onConflict: 'spreadsheet_id,row,col',
            }
        )
        .select()
        .single()

    if (cellError) {
        return NextResponse.json({ error: cellError.message }, { status: 500 })
    }

    if (parsedFormula) {
        let inputResolved = parsedFormula.argument

        if (parsedFormula.isReference && parsedFormula.refRow !== undefined && parsedFormula.refCol !== undefined) {
            const { data: refCell } = await supabaseServer
                .from('cells')
                .select('display_value, raw_text')
                .eq('spreadsheet_id', spreadsheetId)
                .eq('row', parsedFormula.refRow)
                .eq('col', parsedFormula.refCol)
                .single()

            if (refCell) {
                inputResolved = refCell.display_value || refCell.raw_text || ''
            } else {
                inputResolved = ''
            }
        }

        const inputHash = computeInputHash(parsedFormula.formulaName, inputResolved)

        const { data: existingRun } = await supabaseServer
            .from('formula_runs')
            .select('*')
            .eq('spreadsheet_id', spreadsheetId)
            .eq('cell_id', cell.id)
            .eq('input_hash', inputHash)
            .single()

        if (existingRun) {
            if (existingRun.status === 'SUCCEEDED') {
                await supabaseServer
                    .from('cells')
                    .update({
                        display_value: existingRun.result_text || 'N/A',
                        value_type: 'FORMULA',
                    })
                    .eq('id', cell.id)

                const { data: updatedCell } = await supabaseServer
                    .from('cells')
                    .select('*')
                    .eq('id', cell.id)
                    .single()

                return NextResponse.json(updatedCell)
            } else if (existingRun.status === 'QUEUED' || existingRun.status === 'RUNNING') {
                return NextResponse.json(cell)
            }
        }

        const { data: formulaRun, error: runError } = await supabaseServer
            .from('formula_runs')
            .upsert(
                {
                    spreadsheet_id: spreadsheetId,
                    cell_id: cell.id,
                    formula_name: parsedFormula.formulaName,
                    input_raw: parsedFormula.argument,
                    input_resolved: inputResolved,
                    input_hash: inputHash,
                    status: 'QUEUED',
                    result_text: null,
                    confidence: null,
                    error: null,
                },
                {
                    onConflict: 'spreadsheet_id,cell_id,input_hash',
                }
            )
            .select()
            .single()

        if (runError) {
            return NextResponse.json({ error: runError.message }, { status: 500 })
        }

        await inngest.send({
            name: 'formula/run.requested',
            data: {
                formulaRunId: formulaRun.id,
            },
        })
    }

    return NextResponse.json(cell)
}
