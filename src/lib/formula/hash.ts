import { createHash } from 'crypto'

// SHA-256 hash of (formulaName + '|' + inputResolved) for idempotency
export function computeInputHash(formulaName: string, inputResolved: string): string {
    const data = `${formulaName}|${inputResolved}`
    return createHash('sha256').update(data).digest('hex')
}
