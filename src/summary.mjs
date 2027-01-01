import { sendSms } from "./twilio.mjs"

/** Text the owner and post to a webhook, whichever is set. A failure in one does not stop the other. */
export async function sendSummary(text, env = process.env) {
  const jobs = []
  if (env.OWNER_PHONE && env.TWILIO_ACCOUNT_SID) jobs.push(sendSms(env.OWNER_PHONE, text, { sid: env.TWILIO_ACCOUNT_SID, token: env.TWILIO_AUTH_TOKEN, from: env.TWILIO_FROM }))
  if (env.SUMMARY_WEBHOOK_URL) {
    const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    jobs.push(
      fetch(env.SUMMARY_WEBHOOK_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: safe }), signal: AbortSignal.timeout(10_000) }).then((response) => {
        if (!response.ok) throw new Error(`summary webhook: HTTP ${response.status}`)
      }),
    )
  }
  if (jobs.length === 0) console.log(text)
  for (const job of await Promise.allSettled(jobs)) if (job.status === "rejected") console.error(job.reason.message)
}
