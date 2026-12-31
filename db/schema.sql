create table if not exists bookings (
  id              bigint generated always as identity primary key,
  room_id         text        not null,
  slot_start      timestamptz not null,
  first_name      text        not null check (char_length(first_name) between 1 and 20),
  idempotency_key text        not null,
  cancel_token    text        not null unique,
  seeded          boolean     not null default false,
  created_at      timestamptz not null default now(),
  -- The rule that makes double booking impossible, whatever the application does.
  constraint one_person_per_slot unique (room_id, slot_start)
);
create index if not exists bookings_idempotency_key on bookings (idempotency_key);
