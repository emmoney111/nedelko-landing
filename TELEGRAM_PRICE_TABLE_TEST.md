# Test table in Telegram

Run the earlier sandbox migration, then the table sandbox migration, only on the separate test project. The table migration adds the full catalogue as a demo snapshot, preserving the existing test copper price. The service-only SQL functions apply all selected prices together after confirmation or none if a row has changed. Changes never target the website tables.

The Telegram bot sends a private reply keyboard with **Таблица цен** after `/table` (or `/start`). Open the static HTTPS form served by the site. Nothing typed is sent to the website: Telegram's keyboard-button Web App passes the filled rows to the bot as a private service message. The webhook verifies its configured secret and the sender's numeric allowlist before considering a proposal. Regular browsers see a read-only submission preview. The static form and bot use the same test catalogue keys.

Text fallback: `/template` provides the full list. Fill after the colon and leave unchanged positions blank. The bot rejects unknown labels and duplicates, and confirms the batch through one inline button. The original `Медь 790` syntax is unchanged.

Test with Node 24, installing test-only dependencies with `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.1 jsdom@31.0.1`, then `node --test tests/price*.test.mjs`.
