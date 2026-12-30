# Languages

English, French, Arabic, Spanish, Portuguese and Simplified Chinese. Texts stay in English in the code. When something is drawn, the app looks up the same text in the chosen language. A text without a translation stays in English.

| File | What it is |
|---|---|
| `fr.json`, `ar.json`, `es.json`, `pt.json`, `zh.json` | All translations, by their English text. Change a translation here. |
| `extra.json` | Texts that come from the database, such as messages and errors. |
| `skip.json` | Texts that stay in English on purpose, such as brand names. |
| `flags.mjs` | Makes the flag pictures in `public/flags`. |
| `todo.json` | Texts without a translation. `extract.mjs` writes it. |

After you change a text in an app:

1. Run `node i18n/extract.mjs`. New texts are in `todo.json`.
2. Add each one to the five language files. Keep the gaps `{0}`, `{1}`. They may change places.
3. Run `node i18n/extract.mjs --write`. It gives each app its own translations.

The admin pages stay in English. Names that people wrote themselves are not translated: put `translate="no"` on the element.
The country comes from the internet address and decides the language, until somebody chooses one. See `src/lib/region.ts`.
Terms, privacy and the white paper say in each language that the English version applies.
