import "dotenv/config";
import pg from "pg";

let url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is missing. Create backend/.env with DATABASE_URL=postgresql://...");
  process.exit(1);
}
const local = /localhost|127\.0\.0\.1/.test(url);
try {
  const u = new URL(url);
  u.searchParams.delete("sslmode"); // we set ssl ourselves below
  url = u.toString();
} catch {}

export const pool = new pg.Pool({
  connectionString: url,
  ssl: local ? false : { rejectUnauthorized: false },
  max: 3,
  idleTimeoutMillis: 10000, // drop idle connections before Neon / Vercel kills them
  connectionTimeoutMillis: 20000, // give a sleeping Neon database time to wake up
});
pool.on("error", (e) => console.error("pg pool error", e.message)); // never crash on a dropped idle connection

export async function initDb() {
  await pool.query(`
    create table if not exists buildings (
      id serial primary key,
      name text not null,
      easypaisa_number text not null default '0300-0000000',
      jazzcash_number text not null default '0301-0000000',
      cash_note text not null default 'Pay cash at the society office'
    );
    create unique index if not exists buildings_name_uq on buildings (lower(name));
    -- registration fee (old buildings default to 'paid', new ones are inserted as 'unpaid')
    alter table buildings add column if not exists fee_amount int not null default 0;
    alter table buildings add column if not exists fee_status text not null default 'paid';
    alter table buildings add column if not exists fee_method text;
    alter table buildings add column if not exists fee_reference text;
    alter table buildings add column if not exists fee_receipt_no text;
    alter table buildings add column if not exists fee_submitted_at timestamptz;
    alter table buildings add column if not exists fee_paid_at timestamptz;
    alter table buildings add column if not exists created_at timestamptz not null default now();

    create table if not exists platform_settings (key text primary key, value text not null);
    create sequence if not exists fee_receipt_seq;

    create table if not exists users (
      id serial primary key,
      name text not null,
      email text not null unique,
      password_hash text not null,
      flat text not null,
      role text not null default 'resident'
    );
    alter table users add column if not exists building_id int references buildings(id) on delete cascade;
    -- goes up when the password is reset, which signs out every old session
    alter table users add column if not exists token_version int not null default 0;
    -- forgot password: set when the person asks for a new password, cleared when it is handled
    alter table users add column if not exists reset_requested_at timestamptz;
    create sequence if not exists receipt_seq;
    create table if not exists invoices (
      id serial primary key,
      user_id int not null references users(id) on delete cascade,
      month text not null,
      amount int not null,
      due_date text,
      status text not null default 'unpaid',
      method text,
      reference text,
      receipt_no text,
      created_at timestamptz not null default now(),
      submitted_at timestamptz,
      paid_at timestamptz
    );
    create table if not exists complaints (
      id serial primary key,
      user_id int not null references users(id) on delete cascade,
      title text not null,
      description text not null,
      image_data text,
      status text not null default 'open',
      note text not null default '',
      received_at timestamptz not null default now()
    );
    create table if not exists parking (
      id serial primary key,
      label text not null,
      user_id int references users(id) on delete set null
    );
    alter table parking add column if not exists building_id int references buildings(id) on delete cascade;
    alter table parking drop constraint if exists parking_label_key;
    create unique index if not exists parking_building_label_uq on parking (building_id, lower(label));
  `);
}
