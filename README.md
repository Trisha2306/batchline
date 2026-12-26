# Batchline

[Interactive demo](https://trisha2306.github.io/batchline/) · [Passing integration run](https://github.com/Trisha2306/batchline/actions/runs/51983399017)

A supplier calls a bakery about a particular lot of almond flour. Which products used it, where did they go, and who still needs to respond? Batchline follows that lot from receipt through baking to each dispatch.

## Try the recall drill

In the practice kitchen, select **AL-041**. Its 5 kg of almond flour went into two batches, leaving 3,050 g unused. Of 78 baked units, 24 remain on site. Three dispatches went to two destinations.

1. Choose **Place on hold** and enter a reason. The app blocks new use of the lot and dispatch of both affected batches.
2. Record a response for the 20 croissants sent to Park Street. Two dispatches still need responses, including a separate shipment to the same counter.
3. Open **Recipe lots** under Almond croissants and select **BT-219** (butter). The croissants stay blocked because they contain the held flour. Milk rolls can still be dispatched.

Staff can receive lots, search by ingredient, supplier or lot code, record multi-ingredient bakes, and log partial dispatches. Each record has a timestamp. Stock is calculated from quantities used and dispatched.

## Run the full application

Use Node.js 22.12 or later, npm and MongoDB 8. Run these commands from the repository root.

```sh
npm ci
cp .env.example .env
docker compose up -d mongo
npm run build
npm start
```

Open http://127.0.0.1:3036. If MongoDB is already running, skip Docker and set `MONGODB_URI` in `.env`. Set `SAMPLE=0` before first start for an empty ledger. Startup never replaces existing records. For development, run `npm run dev:api` and `npm run dev` in separate terminals.

The practice kitchen uses the same React interface and rules. Run `npm run build:demo` followed by `npx vite preview --mode demo --outDir docs --port 4184`. Choose **Practice kitchen → Restart practice** to restore the original records.

## How a change is saved

- **React 19 and Vite** render the lot list, trace and forms in `src/`. The client sends a single action and the revision it last read.
- **Node.js and Express 4** expose `GET /api/ledger` and `POST /api/ledger`. The API reads the current state and validates the action with `shared/ledger.js`.
- **MongoDB 8** stores one bakery document with arrays for lots, batches and deliveries. A batch links to its input lot IDs and each delivery links to a batch ID. The revision also supplies unique record IDs.
- **Concurrency** is handled in `server/mongo.js`. The database replaces the document only if its revision still matches. If a hold wins a race against a dispatch, the dispatch receives HTTP 409. After refresh, attempting that dispatch returns 422 because the batch is now held.

A valid request returns the updated ledger. Invalid JSON returns 400, missing records 404, oversized bodies 413, unsupported media 415, failed business rules 422 and storage errors 503.

## Tests

```sh
npm test
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
npx playwright install chromium
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm run test:browser
```

Eight local checks passed for stock, trace totals, holds, counter responses, HTTP validation and concurrent requests. The MongoDB test requires a running database and is skipped without the environment variable. Both database tests use temporary databases.

The first GitHub Actions run passed with MongoDB 8, including the persistence test, production build and 390 px browser workflow. The browser test receives a lot, rejects excessive consumption, records a bake, dispatches units, places a hold, logs a response and reloads to verify persistence.

## Code0 development review

During assisted development, the Code0 VS Code extension reviewed three supplied Batchline code excerpts in a fresh chat. The review used the pasted code because the extension still pointed to another workspace. The findings were checked against the implementation and tests.

| Activity | Code0 observation | Verification and outcome |
| --- | --- | --- |
| Count affected destinations | A raw set treats Park Street and park street as different counters. | Collapsed whitespace on entry and compared names in lowercase. The regression test adds a fourth dispatch and still counts two destinations. |
| Validate ingredient usage | A failed second input could leave a partial debit if stock were updated during validation. | Checked that the reducer constructs a new ledger and derives stock from completed bakes. Tested duplicate inputs and an excessive second weight. Both leave the original ledger unchanged. |
| Review concurrent holds | A separate hold write could bypass the revision check. Code0 suggested testing a stale dispatch and a retry. | Verified that both actions use the same conditional write. The HTTP race test accepts one request and rejects the other with 409. A fresh dispatch after the hold returns 422. |

## Limitations

This is a single-bakery prototype. The full ledger is read and replaced on each change, so it suits small datasets. There is no login, automatic notification or hold release. Responses are notes entered by staff. The demo stores data on one browser and is intended for single-tab use. Use fictional data for the drill.
