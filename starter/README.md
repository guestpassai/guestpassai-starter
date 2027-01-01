# My Guest Pass

A guest page for each stay at your rental, made with the free [Guest Pass AI](https://guestpassai.com) starter.

```
npm run dev                          see it at http://localhost:3000
npm run add-rental -- "My place"     add your rental
npm run check                        what still needs you
```

The homes you see first are a demo. Delete them from `rentals/` when you don't need them.

- Your rentals: `rentals/*.json`. The file name is the rental's id.
- Your secrets: `.env.local`. It stays out of git. A rental file points at one with `"env:NAME"`.
- [Put it online](docs/deploy.md), [plugins and sensors](docs/plugins.md), [Home Assistant](docs/home-assistant.md)

Open this folder in Claude Code, Cursor, VS Code or Codex, approve the `guestpass` server, and ask "Who checks in next?" The server only reads.

Questions: support@homefield.tv
