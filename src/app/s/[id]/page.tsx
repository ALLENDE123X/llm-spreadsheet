'use client'

import { useParams } from 'next/navigation'
import Link from 'next/link'
import { useSpreadsheet } from '@/lib/query'
import SpreadsheetEditor from '@/components/SpreadsheetEditor'

export default function SpreadsheetPage() {
    const params = useParams()
    const id = params.id as string
    const { data: spreadsheet, isLoading, error } = useSpreadsheet(id)

    if (isLoading) {
        return (
            <div className="container">
                <div className="loading">
                    <span className="spinner" />
                    Loading spreadsheet...
                </div>
            </div>
        )
    }

    if (error || !spreadsheet) {
        return (
            <div className="container">
                <Link href="/" className="back-link">
                    ← Back to spreadsheets
                </Link>
                <div className="empty-state">
                    <h2>Spreadsheet not found</h2>
                    <p>This spreadsheet may have been deleted or doesn&apos;t exist.</p>
                </div>
            </div>
        )
    }

    return (
        <div className="container">
            <Link href="/" className="back-link">
                ← Back to spreadsheets
            </Link>
            <SpreadsheetEditor spreadsheetId={id} spreadsheetName={spreadsheet.name} />
        </div>
    )
}
