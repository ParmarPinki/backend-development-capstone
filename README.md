# Storefront API

AlmaBetter Module 4 Capstone Project — Backend Development. This REST API stores a product catalog and keeps separate shopping carts and favorites for each guest. The included browser demo makes the complete workflow testable from one URL.

## Live deployment

- [Live application](https://backend-development-capstone.onrender.com)
- [Swagger API documentation](https://backend-development-capstone.onrender.com/docs/)
- [Health check](https://backend-development-capstone.onrender.com/health)

## Project documentation

- [Architecture diagram](docs/architecture-diagram.png)
- [Database design document](docs/database-design.pdf)

## Run locally

Use Node.js 24 and either Docker Desktop, a running MongoDB Community server, or an Atlas connection string.

1. Extract the project and open a terminal in its root. Run `npm ci`.
2. Start local MongoDB with `docker compose up -d`, or use your existing MongoDB instance.
3. Copy `.env.example` to `.env`. Set `MONGODB_URI` and paste the output of the following command into `SESSION_SECRET`.
   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
4. Set `PROJECT_NAME` to your Module 3 project name. The demo and Swagger read this setting. Keep `SEED_CATALOG=true` to load the nine original sample products.
5. Run `npm start`. Open [the demo](http://localhost:3000/), [Swagger UI](http://localhost:3000/docs/), or [database readiness](http://localhost:3000/health).

To connect an existing Module 3 storefront, point its requests at this service, allow its full origin in `CORS_ORIGINS`, and follow the contract below. If you have its original product data, map that data to the Product schema and unique SKUs in `src/catalog.json` before seeding a new database.

## API contract

The brief shows two local ports. This project uses one service and one configurable port for all routes. The default is 3000.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/products` | Lists products as an array. |
| GET | `/products/:category` | Lists products in a normalized category such as `electronics`. |
| POST | `/api/session` | Returns a signed seven-day guest token. |
| GET | `/cart` or `/api/cart` | Lists a guest's cart items as an array. |
| POST | `/api/cart` | Adds a product using `{"productId":"…","quantity":2}`. Quantity defaults to 1. |
| PATCH | `/api/cart/:productId` | Replaces an item's quantity using `{"quantity":3}`. |
| DELETE | `/api/cart/:productId` | Removes an item. |
| GET | `/favorites` or `/api/favorites` | Lists a guest's favorites as an array. |
| POST | `/api/favorites` | Adds a favorite using `{"productId":"…"}`. |
| DELETE | `/api/favorites/:productId` | Removes a favorite. |
| GET | `/health` | Pings MongoDB. Returns 503 when the database is unavailable. |

For cart and favorite operations, send `Authorization: Bearer <token>`. In Swagger, execute `POST /api/session`, copy the token from the response, then paste it into **Authorize**. Use a real product's `_id` from the catalog. Successful writes return 201 for a new item, 200 for an existing item or quantity update, and 204 for deletion. Retrying an add preserves the original quantity. Quantity changes use PATCH. Valid categories without matches return an empty array.

Validation errors, missing credentials, missing data, oversized bodies, unsupported types, and rate limits return an `error` object with `code`, `message`, and `requestId`. The same ID appears in the `X-Request-Id` response header and JSON request log. Download or import `/openapi.json` into an API client.

## Architecture and data

![Storefront API architecture](docs/architecture-diagram.png)

- `index.js` validates runtime configuration, connects to MongoDB, initializes indexes, optionally seeds the catalog, and starts HTTP. `app.js` configures Express request handling and can be imported by tests independently.
- `src/routes.js` maps HTTP verbs and paths to middleware and controllers. The controllers query models and build explicit response objects. Middleware owns request IDs, logging, session checks, input allowlists, and error formatting.
- The Product collection uses a unique SKU, a category, a name, a description, and a price in integer paise. The category and name indexes align with the catalog's filter and sort.
- CartItem and Favorite reference Product by MongoDB ObjectId. They store the guest owner and timestamps. CartItem also stores quantity. The unique `(owner, product)` index and an atomic upsert enforce one item per guest and product. Each guest record is eligible for MongoDB TTL cleanup when the token expires.
- Cart and favorite reads use the owner from the verified token. The browser sends a product ID and quantity. The controller uses the MongoDB product price to compute the cart line total. It returns selected fields without exposing the guest owner.
- Guest tokens are bearer credentials. The demo stores the token in the browser to survive reloads. Route-specific validation limits fields and values before any query. Helmet, an origin allowlist, request size limits, and per-process IP rate limits provide basic safeguards. Request logs omit tokens, bodies, and connection strings.

## Verification

Run `npm test`. The tests use a temporary real MongoDB server through MongoDB Memory Server. Its first run downloads the platform's MongoDB binary, which can take several minutes. To reuse a development MongoDB instance, set `TEST_MONGODB_URI` to a test server with permission to create and drop test databases. Each run uses its own randomly named database and removes it afterward.

The tests cover catalog filtering, seed idempotence, cart persistence, parallel additions, favorite removal, guest isolation, malformed input, stale and invalid guest tokens, rate limits, Swagger validity, and the health endpoint. The included GitHub Actions workflow runs the same suite after pushes and on pull requests.

## Deployment on Render

The production service is available at [backend-development-capstone.onrender.com](https://backend-development-capstone.onrender.com).

1. Push the project root and lockfile to a **public** GitHub repository. The included ignore rules exclude local dependencies and secrets.
2. Create an Atlas database user with read/write permission on the app database. Allow the Render service's outbound IP ranges in Atlas Network Access and use the Atlas Node.js connection URI. Store it in the host's environment settings.
3. In Render, connect that repository via **New → Blueprint** and use `render.yaml`. Enter `MONGODB_URI` and `PROJECT_NAME`. Render generates `SESSION_SECRET`. Alternatively, use a GitHub-connected Node web service with build `npm ci --omit=dev`, start `npm start`, health path `/health`, and the environment settings from the blueprint.
4. Keep automatic deploys enabled for the connected branch. After deployment, open the public root, Swagger, and readiness endpoint. Test category filtering, add a cart item and a favorite, reload to confirm persistence, then update and delete. Open the links from a signed-out browser.

Official references — [Render Express quickstart](https://render.com/docs/deploy-node-express-app), [MongoDB Atlas connection guide](https://www.mongodb.com/docs/atlas/driver-connection/), and [Swagger OpenAPI guide](https://swagger.io/docs/specification/v3_0/about/).

