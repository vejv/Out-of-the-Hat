# Out of the Hat

A party game for teams of two, played from everyone's own phone. Write people, places and things, toss them in the hat, then race the clock through three rounds: describe it, one word, act it out.

Play: https://vejv.github.io/Out-of-the-Hat/

- **Host** taps "Host a game" and shares the link (iMessage, text, anything).
- **Guests** open the link, type their name, and they're in. No accounts.
- Only the describer's phone shows the slip. Everyone else sees the timer and scores.

Built as a static site on GitHub Pages with Firebase Realtime Database for live game state.
`database.rules.json` is the security rules template (the owner email is filled in only in the Firebase console).
Family photo stickers live in the database, not in this repo.
