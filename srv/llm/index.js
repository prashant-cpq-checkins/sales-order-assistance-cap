import ChatOpenAIService from '@cap-js/agents/lib/models/openai'

const isTextBlocks = (content) =>
  Array.isArray(content) && content.length > 0 && content.every((part) => part?.type === 'text')

const flattenMessage = (message) =>
  isTextBlocks(message.content)
    ? { ...message, content: message.content.map((part) => part.text).join('\n\n') }
    : message

const acceptsArray = (definition) =>
  definition?.type === 'array' ||
  (Array.isArray(definition?.type) && definition.type.includes('array')) ||
  (Array.isArray(definition?.anyOf) && definition.anyOf.some((option) => option?.type === 'array'))

const toArray = (value) => {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed
    } catch {
      return [value]
    }
  }
  return [value]
}

const coerceArguments = (rawArguments, schema) => {
  let args
  try {
    args = JSON.parse(rawArguments)
  } catch {
    return rawArguments
  }
  if (!args || typeof args !== 'object') return rawArguments
  for (const [name, definition] of Object.entries(schema?.properties ?? {})) {
    if (acceptsArray(definition) && args[name] != null && !Array.isArray(args[name])) {
      args[name] = toArray(args[name])
    }
  }
  return JSON.stringify(args)
}

const schemasByName = (tools = []) =>
  new Map(tools.map((tool) => [tool.function?.name, tool.function?.parameters]))

const normalizeToolCalls = (toolCalls = [], schemas) =>
  toolCalls.map((call, index) => ({
    index,
    id: call.id,
    type: 'function',
    function: {
      name: call.function?.name,
      arguments: coerceArguments(call.function?.arguments ?? '{}', schemas.get(call.function?.name))
    }
  }))

const frame = (data) => `data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`

const toEventStream = (completion, schemas, includeUsage) => {
  const choice = completion.choices?.[0] ?? {}
  const message = choice.message ?? {}
  const base = {
    id: completion.id,
    object: 'chat.completion.chunk',
    created: completion.created,
    model: completion.model
  }
  const delta = { role: 'assistant', content: message.content ?? '' }
  if (message.reasoning_content) delta.reasoning_content = message.reasoning_content
  if (message.tool_calls?.length) delta.tool_calls = normalizeToolCalls(message.tool_calls, schemas)
  const frames = [
    frame({ ...base, choices: [{ index: 0, delta, finish_reason: null }] }),
    frame({ ...base, choices: [{ index: 0, delta: {}, finish_reason: choice.finish_reason ?? 'stop' }] })
  ]
  if (includeUsage && completion.usage) frames.push(frame({ ...base, choices: [], usage: completion.usage }))
  frames.push(frame('[DONE]'))
  return new Response(frames.join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

const DEFAULT_MAX_TOKENS = 4096

const completionsFetch = async (input, init = {}) => {
  if (typeof init.body !== 'string') return fetch(input, init)
  const payload = JSON.parse(init.body)
  if (!Array.isArray(payload.messages)) return fetch(input, init)
  const wantsStream = payload.stream === true
  const includeUsage = payload.stream_options?.include_usage === true
  const { stream_options: ignored, ...rest } = payload
  const body = JSON.stringify({
    ...rest,
    max_tokens: payload.max_tokens ?? payload.max_completion_tokens ?? DEFAULT_MAX_TOKENS,
    stream: false,
    messages: payload.messages.map(flattenMessage)
  })
  const headers = new Headers(init.headers)
  headers.delete('content-length')
  const response = await fetch(input, { ...init, headers, body })
  if (!wantsStream || !response.ok) return response
  return toEventStream(await response.json(), schemasByName(payload.tools), includeUsage)
}

export default class CloudflareChatService extends ChatOpenAIService {
  constructor(name, options = {}) {
    super(name, {
      ...options,
      credentials: { ...options.credentials, fetch: completionsFetch }
    })
  }
}
