// Rehearse a phone call by typing. No Twilio account needed. Nothing is saved.
import { readFile } from "node:fs/promises"
import { createInterface } from "node:readline/promises"
import { newCall, summarize, turn } from "./receptionist.mjs"

const business = JSON.parse(await readFile("business.json", "utf8"))
const bookings = []
const call = newCall("+10000000000")
const lines = createInterface({ input: process.stdin, output: process.stdout, prompt: "Caller: " })
console.log(`Phone: Hello, ${business.name}. How can I help?`)
lines.prompt()
for await (const speech of lines) {
  if (speech.trim()) {
    const { say, end } = await turn(business, bookings, call, speech)
    console.log(`Phone: ${say}`)
    if (end) break
  }
  lines.prompt()
}
lines.close()
console.log(`\nSummary: ${summarize(business, call)}`)
