# Guest Pass AI starter

MIT licensed. The app people get is in `starter/`; read `starter/AGENTS.md` before changing it. `README.md` says what the other folders are.

- Node 22.18 or newer runs the `.ts` files directly. Imports end in `.ts`.
- `starter/mcp` is the source of the `guestpassai-mcp` package. Change it there, not in `guestpassai-mcp/dist`.
- The MCP server only reads. It never returns a door code, Wi-Fi password, phone number or email.
- No real keys, names, emails, phone numbers or addresses, in code or tests. Use example.com and 555-01xx numbers.
- The product is called "Guest Pass AI, by Home Field". Where Ring is mentioned, add "Not affiliated with Ring."

Before a pull request: `npm test` and `npm run typecheck` in `starter/`, `npm run gate` here. `npm run cold` installs both packages into an empty folder and runs them.
