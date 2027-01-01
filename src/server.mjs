import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { pathToFileURL } from "node:url"
import { readBody, send } from "./http.mjs"
import { newCall, summarize, turn } from "./receptionist.mjs"
import { openStore } from "./store.mjs"
import { sendSummary } from "./summary.mjs"
import { goodbye, listen, validSignature } from "./twilio.mjs"

export function createApp({ business, store, publicUrl, authToken, notify = sendSummary, options }) {
  const calls = new Map()
  const ENDED = ["completed", "busy", "failed", "no-answer", "canceled"]
  let queue = Promise.resolve() // one turn at a time, so two callers cannot take the last seats

  return createServer(async (request, response) => {
    try {
      if (request.method !== "POST" || !["/voice", "/voice/turn", "/voice/status"].includes(request.url)) return send(response, 404, { error: "not found" })
      const params = new URLSearchParams((await readBody(request)).toString("utf8"))
      if (!validSignature(request.headers["x-twilio-signature"], publicUrl + request.url, params, authToken)) return send(response, 403, { error: "bad signature" })
      const id = params.get("CallSid")
      const xml = (body) => send(response, 200, body, "text/xml; charset=utf-8")

      if (request.url === "/voice/status") {
        const call = calls.get(id)
        send(response, 204, "")
        if (call && ENDED.includes(params.get("CallStatus"))) {
          calls.delete(id)
          const text = summarize(business, call)
          await store.logCall(text)
          await notify(text)
        }
        return
      }
      let call = calls.get(id)
      if (!call) calls.set(id, (call = newCall(params.get("From"))))
      if (request.url === "/voice") return xml(listen(`Hello, ${business.name}. How can I help?`, business.language))

      const speech = (params.get("SpeechResult") ?? "").trim()
      if (!speech) {
        call.silences = (call.silences ?? 0) + 1
        return xml(call.silences > 2 ? goodbye("Goodbye.", business.language) : listen("Are you still there?", business.language))
      }
      call.silences = 0
      const work = queue.then(async () => {
        const result = await turn(business, store.bookings, call, speech.slice(0, 500), options)
        await store.save()
        return result
      })
      queue = work.catch(() => {})
      const { say, end } = await work
      xml(end ? goodbye(say, business.language) : listen(say, business.language))
    } catch (error) {
      console.error(error.message)
      if (!response.headersSent) send(response, error.status ?? 500, { error: "error" })
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env
  for (const name of ["PUBLIC_URL", "TWILIO_AUTH_TOKEN", "ANYROUTER_API_KEY"]) {
    if (!env[name]) throw new Error(`set ${name} (see .env.example), or try a call in your terminal: npm run chat`)
  }
  const app = createApp({ business: JSON.parse(await readFile("business.json", "utf8")), store: await openStore(), publicUrl: env.PUBLIC_URL.replace(/\/$/, ""), authToken: env.TWILIO_AUTH_TOKEN })
  const port = Number(env.PORT || 3000)
  app.listen(port, () => console.log(`Set your Twilio number to ${env.PUBLIC_URL}/voice (listening on ${port})`))
}
