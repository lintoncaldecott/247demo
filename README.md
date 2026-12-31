# Prayer room booking demo

A small web app for booking an hour in a week-long prayer room, where people pray one after another, day and night.
It is built around the parts that are easy to get wrong: clock changes, time zones, repeat bookings and two people wanting the same hour.

**Live: https://prayer-room-demo.linton-243.workers.dev**

Personal demo by Linton Caldecott. Not affiliated with 24-7 Prayer.

## Try these

1. **The missing hour.** In the [Holy Week room](https://prayer-room-demo.linton-243.workers.dev/rooms/holy-week), scroll to Sun 28 March. The clocks go forward, so there is no 1am.
2. **The repeated hour.** In the [autumn room](https://prayer-room-demo.linton-243.workers.dev/rooms/autumn-week), scroll to Sun 31 October. There are two 1am hours, and each can be booked separately.
3. **Another time zone.** Change "Viewing in". The labels change; the hours do not.
4. **A double booking.** Press "Send two bookings at once" under "Try to double-book". One succeeds and one is refused.

## Decisions

### Slots are computed as real elapsed hours and never stored

A room has a start and an end, and its slots are the hours between them, counted in UTC. A clock change therefore cannot leave a gap or an overlap.
**Cost:** the database does not know which slots exist, so the API has to check that a requested hour is a real one.

### Bookings store a UTC instant; the room stores a named time zone

An instant means one moment everywhere. A named zone such as `Europe/London` carries its own clock-change rules, which a fixed offset does not.
**Cost:** every label has to be worked out when it is shown.

### A repeat booking is a rule in the room's local time

"Every day at 3am" means 3am on the room's clock, not every 24 hours. If the hour does not exist one night, it is skipped. If it happens twice, the first is booked, unless you started from the second. The page says which happened.
**Cost:** more cases to handle and explain than adding 24 hours.

### The database refuses double bookings

A unique rule on room and slot start makes a second booking impossible. The app does not check first and then write, because another request could get in between. It turns the refusal into "Someone just took that hour."
**Cost:** you find out that an hour has gone only when you try to book it.

### Requests are safe to repeat

The browser sends a unique key with each booking. If the connection drops and the same request is sent again, the API returns the original result.
**Cost:** one extra query per booking.

### All time logic is one pure module

[`src/shared/time.ts`](src/shared/time.ts) has no database or screen code. The browser and the API both use it, and it can be tested on its own.
**Cost:** the browser downloads a time library that some browsers now have built in.

### Rooms are fixed in code

Three rooms are enough to show every hard case.
**Cost:** adding a room means a deployment.

### One person per slot

This keeps the unique rule simple. To allow several people, I would add a place number to each booking and make room, slot start and place unique together.
**Cost:** two people cannot share an hour.

### First names only, a daily reset and no accounts

The site is public, so it holds as little as possible. Your browser keeps a private token for each booking you make, and that token is what lets you cancel it.
**Cost:** you cannot cancel from another device.

### Tests use PGlite; a script tests the live site

PGlite is PostgreSQL running inside the test process, so the unique rule is tested for real without a server. It handles one query at a time, so `npm run race` sends two simultaneous bookings to a running site.
**Cost:** the race script has to be run by hand.

### Wrangler owns the Worker; Terraform owns the database project

Each thing has one owner, so the tools cannot undo each other's changes.
**Cost:** two tools to learn.

## What is left out, and what I would do next

- Sign-in through a shared identity service
- Tools for organisers to create and manage rooms
- Reminders
- More than one person per slot
- Translations
- Finding a room by place or date
- Remote Terraform state

## Run it yourself

You need Node 24 and a PostgreSQL database on [Neon](https://neon.com).

```sh
npm install
npm test
```

Put `DATABASE_URL` in `.env.local`. Put `DATABASE_URL` and a `RESET_SECRET` of your choice in `.dev.vars`. Git ignores both files.

```sh
npm run db:migrate   # create the table and the example bookings
npm run dev          # http://localhost:5173
npm run race -- http://localhost:5173
```

To deploy, run `npx wrangler login`, set both secrets with `npx wrangler secret put`, then run `npm run deploy`.

## How it was built

Built with a coding agent from a written design and plan, test-first.
