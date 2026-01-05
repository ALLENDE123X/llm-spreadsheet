'use client'

import { useQuery } from '@tanstack/react-query'
import type { Spreadsheet, Cell, FormulaRun } from '@/lib/types'

export function useSpreadsheets() {
    return useQuery<Spreadsheet[]>({
        queryKey: ['spreadsheets'],
        queryFn: async () => {
            const res = await fetch('/api/spreadsheets')
            if (!res.ok) throw new Error('Failed to fetch spreadsheets')
            return res.json()
        },
    })
}

export function useSpreadsheet(id: string) {
    return useQuery<Spreadsheet>({
        queryKey: ['spreadsheet', id],
        queryFn: async () => {
            const res = await fetch(`/api/spreadsheets/${id}`)
            if (!res.ok) throw new Error('Failed to fetch spreadsheet')
            return res.json()
        },
        enabled: !!id,
    })
}

export function useCells(spreadsheetId: string) {
    return useQuery<Cell[]>({
        queryKey: ['cells', spreadsheetId],
        queryFn: async () => {
            const res = await fetch(`/api/spreadsheets/${spreadsheetId}/cells`)
            if (!res.ok) throw new Error('Failed to fetch cells')
            return res.json()
        },
        enabled: !!spreadsheetId,
        refetchInterval: 2000,
    })
}

export function useFormulaRuns(spreadsheetId: string) {
    return useQuery<FormulaRun[]>({
        queryKey: ['formula-runs', spreadsheetId],
        queryFn: async () => {
            const res = await fetch(`/api/spreadsheets/${spreadsheetId}/runs`)
            if (!res.ok) throw new Error('Failed to fetch formula runs')
            return res.json()
        },
        enabled: !!spreadsheetId,
        refetchInterval: 2000,
    })
}
