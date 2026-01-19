# Database Structure (Riders ↔ Customer)

Target: simple, backend-ready schema that supports:

- Rider “ngetem” sessions + live location updates
- Customer tracking that can show multiple riders
- Connected chat between a customer and a rider

Below is a Postgres-friendly structure (works without PostGIS; add it if you want geo queries).

## Core entities

### `users`

Single table for auth/login identity.

- `id` (uuid / bigserial, PK)
- `role` (enum: `customer`, `rider`, `admin`)
- `username` (text, unique, nullable)
- `phone` (text, unique, nullable)
- `password_hash` (text, nullable)
- `created_at` (timestamptz)

### `riders`

Rider profile.

- `user_id` (FK -> `users.id`, PK)
- `display_name` (text)
- `company` (text) — coffee company
- `coffee_type` (text)
- `is_active` (boolean)

### `customers`

Customer profile.

- `user_id` (FK -> `users.id`, PK)
- `display_name` (text)

## Tracking / Ngetem

### `ngetem_sessions`

One “ngetem” period per rider.

- `id` (uuid / bigserial, PK)
- `rider_user_id` (FK -> `riders.user_id`)
- `started_at` (timestamptz)
- `ended_at` (timestamptz, nullable)
- `landmark` (text, nullable) — “patokan”

Indexes:

- `(rider_user_id, started_at desc)`

### `rider_location_updates`

Time-series location updates (for live pin + history).

- `id` (bigserial, PK)
- `rider_user_id` (FK -> `riders.user_id`)
- `session_id` (FK -> `ngetem_sessions.id`, nullable)
- `lat` (double precision)
- `lng` (double precision)
- `accuracy_m` (double precision, nullable)
- `address` (text, nullable)
- `created_at` (timestamptz)

Indexes:

- `(rider_user_id, created_at desc)`
- `(session_id, created_at desc)`

Optional (PostGIS): store `geom geography(Point, 4326)` and index with GIST.

## Chat

### `conversations`

A chat room. For your demo, it can be 1 conversation per (customer, rider).

- `id` (uuid / bigserial, PK)
- `created_at` (timestamptz)

### `conversation_participants`

Participants for each conversation.

- `conversation_id` (FK -> `conversations.id`)
- `user_id` (FK -> `users.id`)
- `role_in_convo` (enum: `customer`, `rider`)
- `joined_at` (timestamptz)

Composite PK:

- `(conversation_id, user_id)`

### `messages`

Chat messages.

- `id` (bigserial, PK)
- `conversation_id` (FK -> `conversations.id`)
- `sender_user_id` (FK -> `users.id`)
- `body` (text)
- `sent_at` (timestamptz)

Indexes:

- `(conversation_id, sent_at asc)`

## Minimal API mapping (for later)

- Start ngetem: `POST /riders/me/ngetem/start` → creates `ngetem_sessions`
- Stop ngetem: `POST /riders/me/ngetem/stop` → sets `ended_at`
- Push location: `POST /riders/me/location` → inserts `rider_location_updates`
- Get live riders: `GET /riders/live` → latest location per rider where session active
- Chat:
  - `GET /conversations/:id/messages`
  - `POST /conversations/:id/messages`
