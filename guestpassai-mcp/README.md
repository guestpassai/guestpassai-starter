# guestpassai-mcp

A read-only MCP server for short-term rental hosts, by Home Field. Ask Claude, Cursor, VS Code or Codex who checks in Friday, what the house guide says about the hot tub, or whether a sensor needs a look.

It can't message a guest, change a booking or touch a lock. It never returns a door code, Wi-Fi password, phone or email.

```json
{ "mcpServers": { "guestpass": { "command": "npx", "args": ["-y", "guestpassai-mcp"] } } }
```

That answers from a made-up demo house. To read your own, set one of these in `env`:

- `GUESTPASS_DIR`: a folder made with `npx create-guestpassai`
- `GUESTPASS_URL` and `GUESTPASS_TOKEN`: a Guest Pass you have put online

Tools: `guestpass_list_rentals`, `guestpass_list_stays`, `guestpass_get_day`, `guestpass_get_guide`, `guestpass_get_house_status`.

Needs Node 22.18 or newer. MIT licensed. Questions: support@homefield.tv
