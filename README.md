# Voice receptionist

> Picks up the phone, books a time and sends a summary.

Answers a phone number, takes table bookings by voice, and sends you a summary of
every call. [Twilio](https://www.twilio.com/voice) turns speech into text and
back; [AnyRouter](https://anyrouter.dev/?utm_source=github&utm_medium=readme&utm_campaign=anyrouter-voice-receptionist) runs the model that understands the
caller.

```
I need a table for four on Friday.
What time would you like?
7 pm.
19:00 on Friday is free for 4. Shall I book it?
```

Opening hours and free seats are checked by code, from `business.json`. A table
is booked only after a clear yes.

## Rehearse without a phone

Needs Node.js 22.13 or newer.

```bash
npm install
cp .env.example .env      # add your AnyRouter key
npm run chat
```

## Connect a number

1. Buy a voice number in Twilio.
2. "A call comes in": `https://your-server/voice` (HTTP POST).
3. "Call status changes": `https://your-server/voice/status` (HTTP POST). Summaries are sent from here.
4. Set `PUBLIC_URL`, `TWILIO_AUTH_TOKEN` and where to send summaries, then `npm start` behind HTTPS.

Bookings are kept in `data/bookings.json`, call summaries in `data/calls.log`.

## Limits

- It takes turns: the caller cannot talk over it, and a slow model means a pause. Pick a fast one with `ANYROUTER_MODEL`.
- Speech recognition mishears names and numbers. Read the summaries.
- It books into its own file, not Google Calendar.
- Twilio charges per minute and per SMS. Check which countries it can sell you a number in; you may need a local provider that forwards to it.
- For another language set `language` in `business.json`. The fixed sentences in `src/` are English: translate them too.
- Tell callers they are talking to a machine if your law asks for it. Numbers and what callers say are personal data.

## Model

The default is `z-ai/glm-4.6v-flash`, a free model on AnyRouter. Set `ANYROUTER_MODEL` to use another. Free models have daily limits and may keep what you send.

## Test

```bash
npm test
```

MIT license.
