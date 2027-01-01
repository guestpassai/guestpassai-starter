# Home Assistant

Two halves. Use either one by itself.

## Stay events to your house

Make an automation with a webhook trigger. Pick a long random id, because the id is the only lock on it.

```yaml
alias: Guest Pass stays
triggers:
  - trigger: webhook
    webhook_id: "PUT-A-LONG-RANDOM-ID-HERE"
    allowed_methods: [POST]
    local_only: true   # false if Guest Pass runs outside your home network
actions:
  - choose:
      - conditions: "{{ trigger.json.type == 'stay.arrival_day' }}"
        sequence:
          - action: climate.set_temperature
            target: { entity_id: climate.cabin }
            data: { temperature: 70 }
      - conditions: "{{ trigger.json.type == 'stay.ended' }}"
        sequence:
          - action: climate.set_temperature
            target: { entity_id: climate.cabin }
            data: { temperature: 60 }
```

In `.env.local`: `HA_WEBHOOK=https://your-home-assistant.example.com/api/webhook/PUT-A-LONG-RANDOM-ID-HERE`

In the rental file: `"send": [{ "plug": "home_assistant", "url": "env:HA_WEBHOOK" }]`

`trigger.json` has `id`, `type`, `at`, `rental`, `guests`, `check_in` and `check_out`.

Then set up the tick in [deploy.md](deploy.md). `stay.started` means check-in time has come, not that someone walked in, and a guest may check out late. Don't lock a door on the clock alone.

## Sensors to Guest Pass

In `secrets.yaml`, with the value of `GUESTPASS_SIGNAL_SECRET`:

```yaml
guestpass_auth: "Bearer YOUR-SIGNAL-SECRET"
```

In `configuration.yaml`, then restart:

```yaml
rest_command:
  guestpass_signal:
    url: "https://your-guest-pass.example.com/api/signals/lakeside-cabin"
    method: POST
    content_type: "application/json"
    headers:
      authorization: !secret guestpass_auth
    payload: >-
      {{ {"id": id, "kind": kind, "at": now().isoformat(), "device": device} | to_json }}
```

An automation that uses it:

```yaml
alias: Tell Guest Pass about the front door
triggers:
  - trigger: state
    entity_id: binary_sensor.front_door
    from: ["on", "off"]
    to: ["on", "off"]
actions:
  - action: rest_command.guestpass_signal
    data:
      id: "{{ trigger.to_state.context.id }}"
      kind: "{{ 'door_opened' if trigger.to_state.state == 'on' else 'door_closed' }}"
      device: Front door
```
