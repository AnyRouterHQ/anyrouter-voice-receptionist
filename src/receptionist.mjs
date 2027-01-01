// The model understands the caller. Code checks the calendar and books only after a yes.
import { chatJson } from "./anyrouter.mjs"
import { alternatives, localNow, problem, weekday } from "./calendar.mjs"

const YES = /^(yes|yeah|yep|sure|ok|okay|please|please do|go ahead|book it|do it|correct|that's right|thats right|vâng|dạ|có|đúng|đúng rồi)([\s,.!]+(yes|please|thanks|thank you|book it|do it|go ahead|that's fine|ạ|nhé))*[\s.!]*$/iu

const when = (b) => `${weekday(b.date)} ${b.date} at ${b.time}`

export const newCall = (from) => ({ from, history: [], pending: null, booking: null, said: [] })

/** One thing the caller said -> what to say back. `bookings` gets the new booking. */
export async function turn(business, bookings, call, speech, { now = new Date(), ...options } = {}) {
  call.said.push(speech)
  const answer = (say, end = false) => {
    call.history.push({ role: "user", content: speech }, { role: "assistant", content: say })
    call.history = call.history.slice(-10)
    return { say, end }
  }
  if (call.pending && YES.test(speech.trim())) {
    const request = call.pending
    call.pending = null
    const why = problem(business, bookings, request, now)
    if (why) return answer(`Sorry, ${why}. Would another time work?`)
    call.booking = { ...request, phone: call.from, made_at: now.toISOString() }
    bookings.push(call.booking)
    return answer(`Done. A table for ${request.party_size} on ${when(request)} is booked. Anything else?`)
  }

  const today = localNow(business.timezone, now)
  let out
  try {
    out = await chatJson({
      timeoutMs: 9000, // Twilio gives up after 15 seconds
      ...options,
      messages: [
        {
          role: "system",
          content: `You answer the phone for ${business.name}. Speak in ${business.language}, in one or two short sentences, with no lists or symbols.
Today is ${today.weekday} ${today.date}, ${today.time}. Open ${business.open} to ${business.close}. Closed days: ${business.closed_days.join(", ") || "none"}. Notes: ${business.notes}
Never say a table is free or booked: the system checks and says that.
Reply with JSON: {"say": string, "booking": null or {"date": "YYYY-MM-DD" or null, "time": "HH:MM" 24h or null, "party_size": number or null, "name": string or null}, "end": boolean}.
Fill "booking" while the caller is arranging a table, keeping details already given. Dinner times are in the evening. Ask for what is missing. Set "end" true only when the caller says goodbye.
Offer to pass a message on for anything you cannot answer.
Booking waiting for a yes: ${JSON.stringify(call.pending)}`,
        },
        ...call.history,
        { role: "user", content: speech },
      ],
    })
  } catch (error) {
    console.error(error.message)
    return answer("Sorry, I did not catch that. Could you say it again?")
  }

  const b = out.booking
  if (b?.date && b.time && b.party_size) {
    const request = { date: b.date, time: b.time, party_size: Number(b.party_size), name: b.name ?? null }
    const why = problem(business, bookings, request, now)
    call.pending = why ? null : request
    if (!why) return answer(`${request.time} on ${weekday(request.date)} is free for ${request.party_size}. Shall I book it?`)
    const other = alternatives(business, bookings, request, now)
    return answer(`Sorry, ${why}.${other.length ? ` I have ${other.join(" or ")}. Would one of those work?` : " Would another day work?"}`)
  }
  call.pending = null
  return answer(String(out.say || "How can I help?"), out.end === true)
}

export function summarize(business, call) {
  const head = `${business.name}: call from ${call.from || "unknown number"}.`
  const booked = call.booking ? ` Booked ${call.booking.party_size} people, ${when(call.booking)}${call.booking.name ? `, name ${call.booking.name}` : ""}.` : " No booking."
  const said = call.said.length ? ` Caller said: ${call.said.join(" / ")}` : " Caller said nothing."
  return `${head}${booked}${said}`.slice(0, 1500)
}
