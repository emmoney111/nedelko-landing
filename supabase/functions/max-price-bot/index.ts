import { createHandler } from './bot.mjs';
Deno.serve(createHandler({
  token: Deno.env.get('MAX_BOT_TOKEN'),
  secret: Deno.env.get('MAX_WEBHOOK_SECRET'),
  owners: Deno.env.get('MAX_OWNER_IDS'),
  live: Deno.env.get('MAX_PRICE_WRITE_ENABLED'),
  dbUrl: Deno.env.get('SUPABASE_URL'),
  dbKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
}));
