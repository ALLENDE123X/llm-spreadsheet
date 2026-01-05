export type FormulaName = 'findCasNumber' | 'getQuantity'

export interface ParsedFormula {
    formulaName: FormulaName
    argument: string
    isReference: boolean
    refRow?: number
    refCol?: number
}

// Parse formula string like =findCasNumber("text") or =getQuantity(A1)
export function parseFormula(rawText: string): ParsedFormula | null {
    const trimmed = rawText.trim()

    if (!trimmed.startsWith('=')) return null

    const formulaMatch = trimmed.match(/^=(\w+)\((.+)\)$/i)
    if (!formulaMatch) return null

    const [, name, argRaw] = formulaMatch
    const formulaName = name as FormulaName

    if (formulaName !== 'findCasNumber' && formulaName !== 'getQuantity') {
        return null
    }

    const argument = argRaw.trim()

    // Check if argument is a quoted string literal
    const stringMatch = argument.match(/^["'](.*)["']$/)
    if (stringMatch) {
        return {
            formulaName,
            argument: stringMatch[1],
            isReference: false
        }
    }

    // Check if argument is a cell reference (A1, B2, AA1, etc.)
    const refMatch = argument.match(/^([A-Z]+)(\d+)$/i)
    if (refMatch) {
        const [, colLetters, rowNum] = refMatch
        const col = parseColumnLetters(colLetters.toUpperCase())
        const row = parseInt(rowNum, 10) - 1

        if (row >= 0 && col >= 0) {
            return {
                formulaName,
                argument,
                isReference: true,
                refRow: row,
                refCol: col
            }
        }
    }

    return {
        formulaName,
        argument,
        isReference: false
    }
}

// Convert column letters to 0-based index (A=0, B=1, ..., Z=25, AA=26)
export function parseColumnLetters(letters: string): number {
    let col = 0
    for (let i = 0; i < letters.length; i++) {
        col = col * 26 + (letters.charCodeAt(i) - 64)
    }
    return col - 1
}

// Convert 0-based column index to letters
export function columnToLetters(col: number): string {
    let result = ''
    let c = col + 1
    while (c > 0) {
        const remainder = (c - 1) % 26
        result = String.fromCharCode(65 + remainder) + result
        c = Math.floor((c - 1) / 26)
    }
    return result
}

export function isFormula(rawText: string): boolean {
    return rawText.trim().startsWith('=')
}
