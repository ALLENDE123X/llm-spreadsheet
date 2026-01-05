export interface Spreadsheet {
    id: string
    name: string
    created_at: string
    updated_at: string
}

export type ValueType = 'TEXT' | 'NUMBER' | 'FORMULA' | 'STATUS' | 'ERROR'

export interface Cell {
    id: string
    spreadsheet_id: string
    row: number
    col: number
    raw_text: string
    display_value: string
    value_type: ValueType
    updated_at: string
}

export type FormulaStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'

export interface FormulaRun {
    id: string
    spreadsheet_id: string
    cell_id: string
    formula_name: string
    input_raw: string
    input_resolved: string
    input_hash: string
    status: FormulaStatus
    result_text: string | null
    confidence: number | null
    error: string | null
    created_at: string
    updated_at: string
}

export interface CellUpdate {
    row: number
    col: number
    raw_text: string
}
