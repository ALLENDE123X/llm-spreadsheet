'use client'

import { useEffect, useRef, useCallback, useState, useMemo } from 'react'
import { HotTable, HotTableClass } from '@handsontable/react'
import { registerAllModules } from 'handsontable/registry'
import Handsontable from 'handsontable'
import { useCells } from '@/lib/query'
import { useQueryClient } from '@tanstack/react-query'
import type { Cell, CellUpdate } from '@/lib/types'
import 'handsontable/dist/handsontable.full.min.css'


registerAllModules()

interface SpreadsheetEditorProps {
    spreadsheetId: string
    spreadsheetName: string
}

// Grid dimensions
const NUM_ROWS = 50
const NUM_COLS = 26 // A-Z

// Convert column index to letter
function colToLetter(col: number): string {
    return String.fromCharCode(65 + col)
}

// Generate column headers (A, B, C, ... Z)
const COL_HEADERS = Array.from({ length: NUM_COLS }, (_, i) => colToLetter(i))

// Generate row headers (1, 2, 3, ... 50)
const ROW_HEADERS = Array.from({ length: NUM_ROWS }, (_, i) => String(i + 1))

export default function SpreadsheetEditor({ spreadsheetId, spreadsheetName }: SpreadsheetEditorProps) {
    const hotRef = useRef<HotTableClass>(null)
    const queryClient = useQueryClient()
    const { data: cells } = useCells(spreadsheetId)

    const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
    const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null)
    const isEditingRef = useRef(false)
    const editingCellRef = useRef<{ row: number; col: number } | null>(null)

    // Build a map of cells for quick lookup
    const cellMap = useMemo(() => {
        const map = new Map<string, Cell>()
        if (cells) {
            for (const cell of cells) {
                map.set(`${cell.row},${cell.col}`, cell)
            }
        }
        return map
    }, [cells])

    // Initialize grid data
    const gridData = useMemo(() => {
        const data: (string | null)[][] = Array.from({ length: NUM_ROWS }, () =>
            Array.from({ length: NUM_COLS }, () => null)
        )

        // Fill in cell values
        cellMap.forEach((cell, key) => {
            const [row, col] = key.split(',').map(Number)
            if (row < NUM_ROWS && col < NUM_COLS) {
                // Show raw_text when editing, display_value otherwise
                data[row][col] = cell.display_value || cell.raw_text || null
            }
        })

        return data
    }, [cellMap])

    // Update grid when cells data changes (from polling)
    useEffect(() => {
        const hot = hotRef.current?.hotInstance
        if (!hot) return

        // Don't update if user is currently editing
        if (isEditingRef.current) return

        // Update each cell from the fetched data
        hot.batch(() => {
            for (let row = 0; row < NUM_ROWS; row++) {
                for (let col = 0; col < NUM_COLS; col++) {
                    const cell = cellMap.get(`${row},${col}`)
                    const currentValue = hot.getDataAtCell(row, col)
                    const newValue = cell?.display_value || cell?.raw_text || null

                    // Only update if value is different
                    if (currentValue !== newValue) {
                        hot.setDataAtCell(row, col, newValue, 'loadData')
                    }
                }
            }
        })
    }, [cellMap])

    // Save cell to server
    const saveCell = useCallback(async (update: CellUpdate) => {
        setSaveStatus('saving')

        try {
            const res = await fetch(`/api/spreadsheets/${spreadsheetId}/cells`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(update),
            })

            if (!res.ok) throw new Error('Failed to save cell')

            // Invalidate cache to trigger refetch
            queryClient.invalidateQueries({ queryKey: ['cells', spreadsheetId] })

            setSaveStatus('saved')

            // Clear saved status after 2 seconds
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
            saveTimeoutRef.current = setTimeout(() => setSaveStatus('idle'), 2000)
        } catch (err) {
            console.error('Save error:', err)
            setSaveStatus('error')
        }
    }, [spreadsheetId, queryClient])

    // Handle cell edit start
    const handleAfterChange = useCallback((changes: Handsontable.CellChange[] | null, source: Handsontable.ChangeSource) => {
        if (source === 'loadData') return
        if (!changes) return

        // Save each changed cell
        for (const [row, col, , newValue] of changes) {
            const colIndex = typeof col === 'number' ? col : COL_HEADERS.indexOf(String(col))
            saveCell({
                row,
                col: colIndex,
                raw_text: String(newValue ?? ''),
            })
        }
    }, [saveCell])

    // Track editing state
    const handleAfterBeginEditing = useCallback((row: number, col: number) => {
        isEditingRef.current = true
        editingCellRef.current = { row, col }

        // Show raw_text when editing
        const hot = hotRef.current?.hotInstance
        if (!hot) return

        const cell = cellMap.get(`${row},${col}`)
        if (cell?.raw_text && cell.raw_text !== cell.display_value) {
            // Temporarily show raw_text in the editor
            const editor = hot.getActiveEditor()
            if (editor) {
                editor.setValue(cell.raw_text)
            }
        }
    }, [cellMap])

    const handleAfterSelectionEnd = useCallback(() => {
        isEditingRef.current = false
        editingCellRef.current = null
    }, [])

    // Custom cell renderer for status styling
    const cellRenderer = useCallback((
        instance: Handsontable.Core,
        td: HTMLTableCellElement,
        row: number,
        col: number,
        prop: string | number,
        value: unknown,
        cellProperties: Handsontable.CellProperties
    ) => {
        // Default text renderer
        td.innerText = value != null ? String(value) : ''

        // Remove previous classes
        td.classList.remove('cell-queued', 'cell-running', 'cell-error')

        const cell = cellMap.get(`${row},${col}`)
        if (cell?.value_type === 'FORMULA' || cell?.value_type === 'STATUS') {
            if (cell.display_value === 'Queued...') {
                td.classList.add('cell-queued')
            } else if (cell.display_value === 'Running...') {
                td.classList.add('cell-running')
            }
        } else if (cell?.value_type === 'ERROR' || cell?.display_value?.startsWith('ERR')) {
            td.classList.add('cell-error')
        }

        return td
    }, [cellMap])


    const settings = useMemo(() => ({
        data: gridData,
        rowHeaders: ROW_HEADERS,
        colHeaders: COL_HEADERS,
        width: '100%',
        height: 'calc(100vh - 200px)',
        stretchH: 'all' as const,
        autoWrapRow: true,
        autoWrapCol: true,
        licenseKey: 'non-commercial-and-evaluation',
        afterChange: handleAfterChange,
        afterBeginEditing: handleAfterBeginEditing,
        afterSelectionEnd: handleAfterSelectionEnd,
        cells: () => ({
            renderer: cellRenderer,
        }),
        contextMenu: false,
        manualColumnResize: true,
        manualRowResize: true,
    }), [gridData, handleAfterChange, handleAfterBeginEditing, handleAfterSelectionEnd, cellRenderer])

    return (
        <div className="editor-container">
            <div className="editor-header">
                <h2 className="editor-title">{spreadsheetName}</h2>
                <div className={`save-indicator ${saveStatus}`}>
                    {saveStatus === 'saving' && (
                        <>
                            <span className="spinner" style={{ width: 12, height: 12, marginRight: 0 }} />
                            Saving...
                        </>
                    )}
                    {saveStatus === 'saved' && '✓ Saved'}
                    {saveStatus === 'error' && '✗ Error saving'}
                    {saveStatus === 'idle' && ''}
                </div>
            </div>
            <HotTable ref={hotRef} {...settings} />
        </div>
    )
}
