# Kendro: air ticket booking demo

An online travel agency demo: flight search, fare families, seats and bags, checkout, 24 hour hold, e-ticket, refund, and the agency console behind it.

Next.js (App Router), React, TypeScript, three.js with react-three-fiber.

## Run it

    npm install
    npm run dev      # http://localhost:3000
    npm test         # fare, booking and wallet rules
    npm run build && npm start

## What is real and what is sample

| Real | Sample |
| --- | --- |
| Airports, distances, time zones, day and night on the globe | Airlines, flight numbers, schedules, fares, seat availability |
| Search, filters, fare rules, margin, hold, issue, refund and wallet logic | Payment (no gateway is called) and ticket numbers |

Nothing is sent to a server. Bookings live in the visitor's own browser (localStorage). There is no login on the agency console because it only shows that browser's own demo data.

## Before this could sell a real ticket

1. Replace `src/lib/engine.ts` with calls from a server to a flight supplier (GDS, NDC or consolidator API).
2. Move `src/lib/store.ts` to a database, with accounts, roles and one tenant's data kept apart from another's.
3. Connect a payment gateway and confirm payment on the server, never in the browser.
4. Add login and access control to the console, audit logs, email and SMS, and the licences the agency needs.
5. Remove the "sample" marks only once tickets are issued by a real supplier.

Photo and map credits are in the site footer. Earth textures: NASA Blue Marble and Black Marble, through the MIT licensed `three-globe` package.
