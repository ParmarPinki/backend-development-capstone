# Backend Development Capstone Recording Guide

Aim for 16 minutes and 30 seconds. The supplied section durations total 15 minutes. This schedule allows more time for the API demonstration and clears the minimum. Record your own explanation and show what you can verify on screen. Use the deployed URL when available.

| Time | Section | What to show and explain |
| --- | --- | --- |
| 0:00–1:30 | Introduction | Open the store. State the Module 3 storefront name and Module 4 project title. Identify the consumer as a storefront browser. Explain the role of Node.js, Express, Mongoose, MongoDB, and Swagger. |
| 1:30–3:30 | Problem understanding | Browse the category menu. Explain why the server stores shared products and separate guest lists, validates writes, and determines the price used in calculations. Refresh to show the cart persists. |
| 3:30–5:30 | Architecture | Open `index.js`, `app.js`, and `src/routes.js`. Trace initialization through database connection, index creation, and HTTP startup. Then trace a request from route to middleware and controller. |
| 5:30–8:30 | API design | Use Swagger to fetch `/products/electronics`. Create a guest session, open Authorize, and use the token off-camera or obscure it in editing. Copy a real product ID, add it with POST, get the cart, update quantity with PATCH, and remove with DELETE. Point to 201, 200, and 204. Demonstrate saving a favorite. |
| 8:30–10:45 | Database design | Show the Product, CartItem, and Favorite schemas. Trace one POST through the product lookup, indexed upsert, and response. Explain that prices use integer paise, list collections store references, and list reads are filtered by verified owner. |
| 10:45–13:00 | Validation and security | Show a quantity of 0 returning 400, and access without authorization returning 401. Identify the correlation ID. Discuss input allowlists, the signed guest token, request size/rate limits, environment variables, and the configured origin policy. Keep secrets out of view. |
| 13:00–15:00 | Testing, logging, and deployment | Open the completed test output and show a JSON request log with a matching request ID. If the service is deployed, show the public URL, /health, the Render GitHub connection and a successful deploy. Discuss the configured CI workflow and show a real run if available. |
| 15:00–16:30 | Challenges and improvements | Explain the retry behavior for duplicate adds and how the unique index enforces it. Discuss pagination, load tests, authenticated accounts and shared rate limiting as future scale work. Close with a working browser workflow. |

## Interview practice

- **What would change for millions of users?** Measure request and query latency under load. Paginate and cache catalog reads, add stateless API replicas and a shared rate limiter, and tune MongoDB indexes and capacity based on measured traffic.
- **Why MongoDB?** Product and list records fit naturally in documents. The catalog uses flexible documents, while a unique compound index enforces the list invariant. A relational model would also suit future order and payment workflows with heavier transaction requirements.
- **How would you secure production APIs?** Use TLS, managed secrets, least-privilege credentials, production authentication with a revocation strategy, abuse monitoring, and shared rate limits. This demo signs and expires guest credentials and scopes every private list query.
- **What happens with concurrent adds or edits?** A concurrent add is an atomic upsert on the owner and product key. The database enforces one row per pair. PATCH directly sets the requested quantity. Concurrent quantity replacements use the last write, so a future cart requiring conflict detection could use versions and conditional updates.
- **How could this become microservices?** Start by isolating catalog and cart/favorites as domain modules. Extract a service when traffic or ownership justifies it. Keep the catalog's product data authoritative and use an explicit API or versioned events across the service boundary.
