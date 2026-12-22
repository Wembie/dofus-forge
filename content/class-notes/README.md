# Class notes

Notes written by a player of the class, shown in its guide (`/classes/<class>`)
under "Player notes". They cover what the game data can't: which variant to
pick and when, combos, PvP and Kolossium advice, team play, common mistakes.

A class without a file here, or without sections in a language, shows no
notes section in that language. Nothing is shown as "coming soon".

## Adding notes

Create `content/class-notes/<class>.json`, where `<class>` is the guide's id
(`cra`, `iop`, `sacrier`, … as in the URL):

```json
{
  "author": "Player name",
  "authorUrl": "https://example.com/optional-profile",
  "patch": "3.8",
  "updated": "2026-12-22",
  "sections": {
    "es": [
      { "title": "Qué variante elegir", "body": ["Primer párrafo.", "Segundo párrafo."] }
    ],
    "en": [],
    "fr": [],
    "pt": []
  }
}
```

- `author` is shown as written; `authorUrl` is optional.
- `patch` and `updated` tell readers how current the advice is. Update them
  when the notes are revised for a new patch.
- Each section is a heading and its paragraphs, plain text.
- Notes are signed opinions: keep them to first-hand play experience. Facts
  the game data already gives (numbers, unlock levels, roles) are on the
  page already.

The guides are prerendered, so new notes appear after the next deploy.
