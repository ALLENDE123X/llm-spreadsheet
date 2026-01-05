import { Inngest } from 'inngest'

export const inngest = new Inngest({
    id: 'llm-spreadsheet',
    eventKey: process.env.INNGEST_EVENT_KEY
})
