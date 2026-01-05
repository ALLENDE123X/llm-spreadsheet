import { openai } from './client'

interface CasNumberResult {
    cas: string | null
    confidence: number
    reason: string
}

interface QuantityResult {
    quantity: string | null
    confidence: number
    reason: string
}

const CAS_REGEX = /^\d{2,7}-\d{2}-\d$/

export async function findCasNumber(input: string): Promise<{ result: string; confidence: number }> {
    if (!input || input.trim() === '') {
        return { result: 'N/A', confidence: 0 }
    }

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content: `You are a chemistry expert. Given a chemical name or description, find its CAS Registry Number.
Return a JSON object with:
- cas: the CAS number in format "XXXXX-XX-X" (2-7 digits, dash, 2 digits, dash, 1 digit) or null if unknown
- confidence: 0.0 to 1.0 indicating your confidence
- reason: brief explanation of your answer

Only provide a CAS number if you are highly confident it is correct.`,
            },
            {
                role: 'user',
                content: input,
            },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
    })

    try {
        const content = response.choices[0]?.message?.content || '{}'
        const parsed = JSON.parse(content) as CasNumberResult

        if (parsed.cas && CAS_REGEX.test(parsed.cas) && parsed.confidence >= 0.85) {
            return { result: parsed.cas, confidence: parsed.confidence }
        }

        return { result: 'N/A', confidence: parsed.confidence || 0 }
    } catch {
        return { result: 'N/A', confidence: 0 }
    }
}

export async function getQuantity(input: string): Promise<{ result: string; confidence: number }> {
    if (!input || input.trim() === '') {
        return { result: 'N/A', confidence: 0 }
    }

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content: `You are an expert at parsing quantity descriptions. Given a messy quantity description, normalize it to a compact format.

Rules:
- For multipacks: "3 x 12 gallons"
- For single items: "25 kg", "500 g", "2 L", "100 mL"
- Use standard units: kg, g, mg, L, mL, gallons, oz, lb

Return a JSON object with:
- quantity: the normalized quantity string or null if cannot parse
- confidence: 0.0 to 1.0 indicating your confidence
- reason: brief explanation of your parsing`,
            },
            {
                role: 'user',
                content: input,
            },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
    })

    try {
        const content = response.choices[0]?.message?.content || '{}'
        const parsed = JSON.parse(content) as QuantityResult

        if (parsed.quantity && parsed.confidence >= 0.80) {
            return { result: parsed.quantity, confidence: parsed.confidence }
        }

        return { result: 'N/A', confidence: parsed.confidence || 0 }
    } catch {
        return { result: 'N/A', confidence: 0 }
    }
}
