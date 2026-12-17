import { send } from './run-prompts.js'

const request = process.argv[2] ?? 'Create a sales order for customer 9000000002, material KAVITHA123, quantity 1.'
const decision = process.argv[3] ?? 'approve'
const maxDecisions = 2

let outcome = await send(request)
console.log(`state: ${outcome.state}`)
console.log(outcome.answer)

if (outcome.state !== 'input-required') {
  console.log('\nNo approval was requested.')
  process.exit(1)
}

for (let round = 1; round <= maxDecisions && outcome.state === 'input-required'; round += 1) {
  const taskId = outcome.taskId
  outcome = await send(decision, taskId)
  console.log(`\nafter "${decision}" (${round}) -> state: ${outcome.state}`)
  console.log(outcome.answer)
}
