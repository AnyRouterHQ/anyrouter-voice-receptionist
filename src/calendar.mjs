// Opening hours and free seats. Times are local to the business.
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const clock = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`

/** "YYYY-MM-DD HH:MM" and the weekday, now, in the business timezone. */
export function localNow(timezone, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "long" }).formatToParts(now).map((p) => [p.type, p.value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, weekday: parts.weekday }
}

export const weekday = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })

/** null if the table can be booked, otherwise why not. */
export function problem(business, bookings, { date, time, party_size }, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return "not a valid date and time"
  if (!Number.isInteger(party_size) || party_size < 1) return "not a valid number of people"
  if (party_size > business.max_party) return `parties over ${business.max_party} need to speak to a person`
  const today = localNow(business.timezone, now)
  if (`${date} ${time}` <= `${today.date} ${today.time}`) return "that time has passed"
  if (business.closed_days.includes(weekday(date))) return "we are closed that day"
  const start = minutes(time)
  if (start < minutes(business.open) || start + business.booking_minutes > minutes(business.close)) return "that is outside opening hours"
  if ((start - minutes(business.open)) % business.slot_minutes) return "tables are booked on the half hour"
  for (let at = start; at < start + business.booking_minutes; at += business.slot_minutes) {
    const taken = bookings.filter((b) => b.date === date && minutes(b.time) <= at && at < minutes(b.time) + business.booking_minutes).reduce((sum, b) => sum + b.party_size, 0)
    if (taken + party_size > business.seats) return "that time is full"
  }
  return null
}

/** Up to two free times closest to the one asked for. */
export function alternatives(business, bookings, request, now) {
  const times = []
  for (let at = minutes(business.open); at + business.booking_minutes <= minutes(business.close); at += business.slot_minutes) times.push(clock(at))
  return times
    .filter((time) => !problem(business, bookings, { ...request, time }, now))
    .sort((a, b) => Math.abs(minutes(a) - minutes(request.time || business.open)) - Math.abs(minutes(b) - minutes(request.time || business.open)))
    .slice(0, 2)
}
