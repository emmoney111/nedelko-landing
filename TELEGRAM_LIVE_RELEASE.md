# Production Telegram prices

1. Deploy admin price mutations using the existing authenticated admin client (read-only public site client stays unchanged). Verify the frontend deployment **before** tightening database rights. Refresh old admin tabs after the deployment.
2. Apply the guarded live migration in the site's Supabase project. Verify the public catalogue before and after without writing any real price. The old customers' SELECT path, triggers, and MAX draft must remain. The migration is deliberately kept away from the public frontend PR.
3. Deploy the production `telegram-live-price-bridge` edge function, allowing incoming requests without a Supabase JWT because write operations use timestamped HMAC from the bot server. Add a new randomly generated `PRICE_LIVE_BRIDGE_SECRET` to the live and sandbox projects through their secret stores. Public GET returns only the same prices and labels already public on the site.
4. Verify the stable URL and read-only catalogue; verify an unsigned backend POST is denied. Then deploy the live router code to the same webhook function slot (`price-telegram-test`) in the sandbox project. The Telegram bot token, allowlist, and webhook remain in place. Old test callbacks cannot mutate the live system.
5. The first owner `/table` (or `/start`) replaces the old test button with a stable URL. It rereads the live price list each time. There is no expiring link. Make no real price writes on behalf of the owner to verify the switch.
6. Rollback: redeploy the last sandbox handler from `feature/telegram-price-prefill-sandbox` to the same slot. Do not restore anonymous write access; the site admin continues to use its authenticated client.

Tests (Node 24): `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.1 jsdom@31.0.1`, then `node --test tests/telegram-live-price.test.mjs`.
