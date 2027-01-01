import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { mkdtemp, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { alternatives, problem } from "../src/calendar.mjs"
import { newCall, turn } from "../src/receptionist.mjs"
import { createApp } from "../src/server.mjs"
import { openStore } from "../src/store.mjs"

const business = JSON.parse(await readFile(new URL("../business.json", import.meta.url), "utf8"))
const now = new Date("2027-01-04T03:00:00Z") // Monday 10:00 in Vietnam
const friday = { date: "2027-01-08", time: "19:00", party_size: 4 }
const answer = (body) => async () => Response.json({ choices: [{ message: { content: JSON.stringify(body) } }] })

test("checks hours, past times and seats", () => {
  assert.equal(problem(business, [], friday, now), null)
  assert.match(problem(business, [], { ...friday, time: "21:30" }, now), /opening hours/)
  assert.match(problem(business, [], { ...friday, date: "2027-01-01" }, now), /passed/)
  const full = [{ ...friday, time: "18:00", party_size: 18 }]
  assert.match(problem(business, full, friday, now), /full/)
  assert.deepEqual(alternatives(business, full, friday, now), ["19:30", "20:00"])
})

test("books only after a clear yes", async (t) => {
  t.mock.method(globalThis, "fetch", answer({ say: "Booked!", booking: friday }))
  const bookings = []
  const call = newCall("+1")
  const first = await turn(business, bookings, call, "A table for four on Friday at 7", { now, apiKey: "k" })
  assert.equal(first.say, "19:00 on Friday is free for 4. Shall I book it?")
  await turn(business, bookings, call, "yes but is there parking", { now, apiKey: "k" })
  assert.equal(bookings.length, 0)
  assert.match((await turn(business, bookings, call, "Yes, please.", { now, apiKey: "k" })).say, /is booked/)
  assert.equal(bookings.length, 1)
})

test("the webhook is signed, and a finished call sends one summary", async (t) => {
  const real = globalThis.fetch
  const sent = []
  const store = await openStore(await mkdtemp(join(tmpdir(), "voice-")))
  const app = createApp({ business, store, publicUrl: "https://example.com", authToken: "t", notify: async (text) => sent.push(text) })
  await new Promise((done) => app.listen(0, "127.0.0.1", done))
  t.after(() => app.close())
  const post = (path, fields, token = "t") => {
    const data = `https://example.com${path}` + Object.keys(fields).sort().map((k) => k + fields[k]).join("")
    const signature = createHmac("sha1", token).update(data).digest("base64")
    return real(`http://127.0.0.1:${app.address().port}${path}`, { method: "POST", headers: { "x-twilio-signature": signature }, body: new URLSearchParams(fields) })
  }
  assert.equal((await post("/voice", { CallSid: "c" }, "wrong")).status, 403)
  assert.match(await (await post("/voice", { CallSid: "c", From: "+84900000000" })).text(), /<Gather input="speech"/)
  await post("/voice/status", { CallSid: "c", CallStatus: "completed" })
  await post("/voice/status", { CallSid: "c", CallStatus: "completed" })
  await new Promise((done) => setTimeout(done, 50))
  assert.equal(sent.length, 1)
  assert.match(sent[0], /\+84900000000\. No booking/)
})
