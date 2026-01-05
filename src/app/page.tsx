'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useSpreadsheets } from '@/lib/query'

export default function HomePage() {
    const router = useRouter()
    const { data: spreadsheets, isLoading, error } = useSpreadsheets()
    const [creating, setCreating] = useState(false)

    const createSpreadsheet = async () => {
        setCreating(true)
        try {
            const res = await fetch('/api/spreadsheets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: 'Untitled Spreadsheet' }),
            })
            if (!res.ok) throw new Error('Failed to create spreadsheet')
            const data = await res.json()
            router.push(`/s/${data.id}`)
        } catch (err) {
            console.error(err)
            setCreating(false)
        }
    }

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr)
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    return (
        <div className="container">
            <header className="header">
                <h1>LLM Spreadsheet</h1>
                <button
                    className="btn btn-primary"
                    onClick={createSpreadsheet}
                    disabled={creating}
                >
                    {creating ? (
                        <>
                            <span className="spinner" style={{ width: 16, height: 16, marginRight: 0 }} />
                            Creating...
                        </>
                    ) : (
                        <>+ New Spreadsheet</>
                    )}
                </button>
            </header>

            {isLoading && (
                <div className="loading">
                    <span className="spinner" />
                    Loading spreadsheets...
                </div>
            )}

            {error && (
                <div className="empty-state">
                    <h2>Error loading spreadsheets</h2>
                    <p>Please check your connection and try again.</p>
                </div>
            )}

            {spreadsheets && spreadsheets.length === 0 && (
                <div className="empty-state">
                    <h2>No spreadsheets yet</h2>
                    <p>Create your first spreadsheet to get started with LLM-powered formulas!</p>
                </div>
            )}

            {spreadsheets && spreadsheets.length > 0 && (
                <div className="spreadsheet-grid">
                    {spreadsheets.map((sheet) => (
                        <Link key={sheet.id} href={`/s/${sheet.id}`}>
                            <div className="card">
                                <h2 className="card-title">{sheet.name}</h2>
                                <p className="card-meta">
                                    Updated {formatDate(sheet.updated_at)}
                                </p>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
