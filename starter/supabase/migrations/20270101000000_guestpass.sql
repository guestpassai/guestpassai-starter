-- What sensors sent, and which stay events already went out.
-- Row level security is on with no policies, so only the server's secret key
-- can read or write. The public (anon) key gets nothing.

create table guestpass_signals (
  rental_id text not null,
  id text not null,
  kind text not null,
  at timestamptz not null,
  device text not null,
  value double precision,
  detail jsonb,
  created_at timestamptz not null default now(),
  primary key (rental_id, id)
);
create index guestpass_signals_newest on guestpass_signals (rental_id, at desc);
alter table guestpass_signals enable row level security;
revoke all on guestpass_signals from anon, authenticated;
grant select, insert, update, delete on guestpass_signals to service_role;

create table guestpass_sent_events (
  id text primary key,
  created_at timestamptz not null default now()
);
alter table guestpass_sent_events enable row level security;
revoke all on guestpass_sent_events from anon, authenticated;
grant select, insert, update, delete on guestpass_sent_events to service_role;
