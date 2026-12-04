# Telegram price bot: isolated test

Do not deploy the earlier production-price migration for this trial. The trial's SQL creates an isolated demo table, seeded with copper at 785 ₽/kg. The edge function only calls the two `*_bot_test_price` RPCs. It cannot change the site price through a bot command. No announcements are posted.

## Deploying the demo

1. Use a disposable Supabase project where available. Apply **only** `supabase/migrations/20261204123800_telegram_price_sandbox.sql` as project owner via SQL Editor. Do not push all migrations to the project.
2. Deploy `price-telegram-test` from its `index.ts`. If using the CLI, initialize local config as necessary and pass `--project-ref <test-project-ref> --no-verify-jwt`. Telegram cannot send a Supabase JWT; every incoming bot update is checked against an independent secret.
3. Save these values through **Edge Functions → Secrets**, not GitHub or chat:
   - `PRICE_TEST_TELEGRAM_TOKEN`: token received from Telegram BotFather.
   - `PRICE_TEST_TELEGRAM_USERNAME`: public handle of that exact bot.
   - `PRICE_TEST_WEBHOOK_URL`: HTTPS URL of this edge function, without a trailing slash.
   - `PRICE_TEST_WEBHOOK_SECRET` and `PRICE_TEST_SETUP_SECRET`: separate strong randomly generated secrets, at least 32 characters composed of letters, digits, hyphens or underscores.
   - `PRICE_TEST_ALLOWED_IDS`: initially empty unless the owner already knows their verified numeric Telegram ID. Otherwise the owner messages the bot `/id` and enters that ID here. For the trial authorize only the owner. Never authorize a display name or username in place of a numeric ID.
4. Via a trusted operator environment with secrets provided securely, send a POST to the function URL plus `/setup` with `x-price-test-setup-secret` set to the setup secret. It will verify the bot handle and refuse to replace a different existing webhook. Disable setup by removing `PRICE_TEST_SETUP_SECRET` after verification.
5. In a private chat, send `Медь 790` and check for the test label and the old/new values. Test cancel, then send another update and confirm. Verify the public price stayed unchanged before considering any production rollout.

The token is never returned, printed or committed. Keep production enablement separate: first review the existing administrative permissions and agree which prices and operators the production bot can manage.

## Local verification

From repo root with Node 24, install the ephemeral test dependency (`npm install --no-save --package-lock=false @electric-sql/pglite@0.6.1`), then run `node --test tests/price-telegram-test.test.mjs`. The test exercises actual Postgres behavior in PGlite with mocked Telegram and verifies that the public price is untouched.
