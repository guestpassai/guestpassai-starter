# Guest Pass AI starter

A guest page for your short-term rental, and a read-only MCP server so Claude, Cursor, VS Code and Codex can answer questions about your bookings. Free, MIT licensed, by Home Field.

```
npx create-guestpassai
```

It starts with a demo house, so there are no keys to get first. When you are ready, paste in your Airbnb or Vrbo calendar link.

## What you get

- **A page for each stay.** A private link with the guest's name, dates, door code, Wi-Fi, checkout list, house rules and how things work. English and Spanish. The code and Wi-Fi password show from 9 AM on arrival day until an hour after checkout.
- **Three texts, written for you.** Welcome, arrival and checkout. You copy and send them. The starter can't text anyone by itself.
- **Plugins.** Any iCal calendar in. Stay events out to Home Assistant or a signed webhook. Any sensor that can send a web request.
- **A read-only MCP server.** "Who checks in Friday?" "What does the guide say about the hot tub?" It can't message a guest, change a booking or touch a lock, and it never sees a door code, password, phone or email.
- **Files that help AI build with it.** `AGENTS.md`, `llms.txt` and an Agent Skill.

You need [Node](https://nodejs.org) 22.18 or newer.

## The MCP server

Inside a folder the installer made, Claude Code, Cursor, VS Code and Codex find the server by themselves. Each one asks you to approve it the first time.

To use it from anywhere else, or against a Guest Pass you have put online:

```json
{
  "mcpServers": {
    "guestpass": {
      "command": "npx",
      "args": ["-y", "guestpassai-mcp"],
      "env": {
        "GUESTPASS_URL": "https://your-guest-pass.example.com",
        "GUESTPASS_TOKEN": "the GUESTPASS_API_TOKEN from your server"
      }
    }
  }
}
```

With no settings it answers from the demo house. Set `GUESTPASS_DIR` instead to read a Guest Pass folder on your computer.

| Tool | Answers |
| --- | --- |
| `guestpass_list_rentals` | Which rentals there are, with check-in and checkout times |
| `guestpass_list_stays` | Who is staying between two dates |
| `guestpass_get_day` | Arrivals, departures and same-day turnovers on one day |
| `guestpass_get_guide` | House rules, checkout steps and how things work, by topic |
| `guestpass_get_house_status` | What each sensor last said, and what needs a look |

## More

- [Put it online](starter/docs/deploy.md)
- [Plugins, sensors and webhooks](starter/docs/plugins.md)
- [Home Assistant recipe](starter/docs/home-assistant.md)

## In this repo

| Folder | What it is |
| --- | --- |
| `starter/` | The app people get: pages, plugins, MCP server, schemas, docs |
| `create-guestpassai/` | The installer |
| `guestpassai-mcp/` | The MCP server as its own package, built from `starter/mcp` |
| `scripts/` | Packaging and the checks that run on every change |

To work on it: `cd starter && npm install && npm run dev`. Before a pull request, run `npm test` and `npm run typecheck` there, and `npm run gate` here.

Booking sites and brands named here belong to their owners. No partnership is implied. Not affiliated with Ring. Not affiliated with Airbnb or Vrbo.

Questions: support@homefield.tv
