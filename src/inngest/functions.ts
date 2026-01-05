import { inngest } from './client'
import { supabaseServer } from '@/lib/supabase'
import { findCasNumber, getQuantity } from '@/lib/openai'
import type { FormulaRun } from '@/lib/types'

const RATE_LIMIT = 30
const MAX_RATE_LIMIT_RETRIES = 5

export const runFormula = inngest.createFunction(
    { id: 'run-formula', retries: 3 },
    { event: 'formula/run.requested' },
    async ({ event, step }) => {
        const { formulaRunId } = event.data

        const formulaRun = await step.run('load-formula-run', async () => {
            const { data, error } = await supabaseServer
                .from('formula_runs')
                .select('*')
                .eq('id', formulaRunId)
                .single()

            if (error || !data) {
                throw new Error(`Formula run not found: ${formulaRunId}`)
            }

            return data as FormulaRun
        })

        if (formulaRun.status === 'SUCCEEDED' || formulaRun.status === 'FAILED') {
            return { status: 'skipped', reason: 'already completed' }
        }

        let rateLimitPassed = false
        for (let attempt = 0; attempt < MAX_RATE_LIMIT_RETRIES; attempt++) {
            rateLimitPassed = await step.run(`check-rate-limit-${attempt}`, async () => {
                const { data, error } = await supabaseServer.rpc('check_and_increment_rate_limit', {
                    limit_count: RATE_LIMIT,
                })

                if (error) {
                    console.error('Rate limit check error:', error)
                    return false
                }

                return data === true
            })

            if (rateLimitPassed) break
            await step.sleep(`rate-limit-backoff-${attempt}`, '10s')
        }

        if (!rateLimitPassed) {
            await step.run('mark-rate-limit-failed', async () => {
                await supabaseServer
                    .from('formula_runs')
                    .update({
                        status: 'FAILED',
                        error: 'Rate limit exceeded after max retries',
                    })
                    .eq('id', formulaRunId)

                await supabaseServer
                    .from('cells')
                    .update({
                        display_value: 'ERR: Rate limit',
                        value_type: 'ERROR',
                    })
                    .eq('id', formulaRun.cell_id)
            })

            return { status: 'failed', reason: 'rate limit exceeded' }
        }

        await step.run('mark-running', async () => {
            await supabaseServer
                .from('formula_runs')
                .update({ status: 'RUNNING' })
                .eq('id', formulaRunId)

            await supabaseServer
                .from('cells')
                .update({ display_value: 'Running...' })
                .eq('id', formulaRun.cell_id)
        })

        const result = await step.run('execute-llm', async () => {
            if (formulaRun.formula_name === 'findCasNumber') {
                return await findCasNumber(formulaRun.input_resolved)
            } else if (formulaRun.formula_name === 'getQuantity') {
                return await getQuantity(formulaRun.input_resolved)
            } else {
                throw new Error(`Unknown formula: ${formulaRun.formula_name}`)
            }
        })

        await step.run('persist-result', async () => {
            await supabaseServer
                .from('formula_runs')
                .update({
                    status: 'SUCCEEDED',
                    result_text: result.result,
                    confidence: result.confidence,
                })
                .eq('id', formulaRunId)

            await supabaseServer
                .from('cells')
                .update({
                    display_value: result.result,
                    value_type: 'FORMULA',
                })
                .eq('id', formulaRun.cell_id)
        })

        return { status: 'succeeded', result: result.result, confidence: result.confidence }
    }
)

export const functions = [runFormula]
