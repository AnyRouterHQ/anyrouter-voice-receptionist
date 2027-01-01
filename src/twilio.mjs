import { createHmac, timingSafeEqual } from "node:crypto"

/** https://www.twilio.com/docs/usage/security#validating-requests */
export function validSignature(header, url, params, authToken) {
  if (!authToken) return false
  const data = url + [...params.keys()].sort().map((key) => key + params.getAll(key).join("")).join("")
  const expected = Buffer.from(createHmac("sha1", authToken).update(data, "utf8").digest("base64"))
  const given = Buffer.from(String(header ?? ""))
  return given.length === expected.length && timingSafeEqual(given, expected)
}

const xml = (text) => String(text).replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`)
const twiml = (body) => `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`
const say = (text, language) => `<Say language="${xml(language)}">${xml(text)}</Say>`

/** Speak, then listen. Silence comes back to the same route and is counted. */
export const listen = (text, language) =>
  twiml(`<Gather input="speech" action="/voice/turn" method="POST" language="${xml(language)}" speechTimeout="auto" actionOnEmptyResult="true">${say(text, language)}</Gather>`)
export const goodbye = (text, language) => twiml(`${say(text, language)}<Hangup/>`)

export async function sendSms(to, body, { sid, token, from }) {
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}` },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`Twilio SMS failed: HTTP ${response.status}`)
}
