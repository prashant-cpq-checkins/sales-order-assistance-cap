import cds from '@sap/cds'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createAgent, createMiddleware } from 'langchain'
import { AIMessage } from '@langchain/core/messages'

const require = createRequire(import.meta.url)
const pluginRoot = join(require.resolve('@cap-js/agents/package.json'), '..')
const instructionsFile = join(cds.root, 'srv', 'agent', 'AGENTS.md')
const allowedTools = new Set(['query', 'call', 'createSalesOrder'])
const emptyAnswer = 'I could not produce an answer for that request. Please rephrase it as a question about a sales order.'

const readInstructions = () => readFileSync(instructionsFile, 'utf8').replace(/^---[\s\S]*?---\s*/, '').trim()

const guaranteeAnswer = createMiddleware({
  name: 'GuaranteeAnswer',
  afterAgent: (state) => {
    const last = state.messages.at(-1)
    if (!last || last.getType?.() !== 'ai' || last.tool_calls?.length) return undefined
    const text = Array.isArray(last.content)
      ? last.content.filter((block) => block?.type === 'text').map((block) => block.text).join('')
      : last.content
    if (text && String(text).trim()) return undefined
    return { messages: [new AIMessage({ id: last.id, content: emptyAnswer })] }
  }
})

export default function registerAgentGraph(srv) {
  srv.on('buildGraph', async () => {
    const { CdsCheckpointSaver } = await import(
      pathToFileURL(join(pluginRoot, 'lib', 'protocol', 'persistence', 'checkpoint-saver.js')).href
    )
    const tools = (await srv.send('buildTools')).filter((tool) => allowedTools.has(tool.name))
    const model = await srv.send('buildModel', { tools })
    const middleware = await srv.send('buildMiddleware', { tools, model })

    return createAgent({
      model,
      tools,
      systemPrompt: readInstructions(),
      middleware: [...middleware, guaranteeAnswer],
      checkpointer: new CdsCheckpointSaver()
    }).withConfig({ recursionLimit: cds.env.agents?.recursionLimit ?? 100 })
  })
}
