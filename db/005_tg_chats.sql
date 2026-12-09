-- Telegram bot (update 29): the Hub kit a chat picked with /kit. chat_hash is the SHA-256 of "tg:<chat id>"; the chat
-- id itself is never stored. src/server/hub/store.ts also creates this on first use.
create table if not exists lumeo_tg_chats (
  chat_hash text primary key,
  slug text not null,
  updated_at timestamptz not null default now()
);
