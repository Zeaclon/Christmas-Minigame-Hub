# Christmas Live 🎄

A local-network Christmas party game show for a TV and guests' phones.

## Run locally

```bash
npm install
npm run dev
```

Open the TV/lobby screen at [http://localhost:3000](http://localhost:3000). Guests scan the QR code or open the LAN address shown in the terminal followed by `/join`.

## How it works

- The Node/Socket.IO server is authoritative for player identity, scores, turn order and countdowns.
- The TV is the shared display. It moves from the lobby to a dedicated screen for the selected game.
- Phones are player controllers. The host phone gets game selection, player management and judgement controls.
- Player profiles and scores are saved in `data/game-state.json`. This file is generated at runtime and should not be committed.
- Turns follow join order. Disconnected players are skipped until they reconnect; players joining mid-game are added to the end of the turn order.

## Current game modes

- **Christmas 5 Second Rule** — timed prompt, active-player phone countdown, host judgement and automatic next turn.
- **Christmas Family Feud** — untimed survey board with host-controlled answer reveals and scoring.
- **Christmas Trivia** — festive question rounds with host judgement.
- **How Jolly Are You?** — each player completes a festive yes/no checklist; the server calculates and awards their jolly points.

## Project structure

- `index.js` — server, persistent state, socket events and game engine
- `public/index.html` — TV lobby and QR code
- `public/join.html` — phone join and host dashboard
- `public/games/` — dedicated TV screens for each game
- `public/css/` — shared, TV and game styling
- `public/js/` — TV, phone, host and game-screen controllers

## Notes

Keep `data/`, `node_modules/` and local environment files out of Git. The app is intended to run on a trusted local network; it does not currently include internet-facing authentication or room codes.
