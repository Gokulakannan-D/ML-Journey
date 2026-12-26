# ML Engineer Journey

A personal dashboard for a learning path to machine learning engineer.

- Fourteen skills drawn as one path down a 3D valley (the land is shaped like a loss surface: high ground is far from the goal).
- A topic checklist for every skill.
- A plan that works out its dates again every day from what is really finished.
- A training curve: topics left to learn, falling like a loss curve.
- A study calendar, a streak, and a study log.
- A focus timer with a full-screen session view.
- Interview flash cards with spaced repetition.
- A revision book for every finished skill: read it in the page, or download it as a PDF.
- Dark and daylight themes, four accent colours.
- Installs on a phone like an app and opens offline.

Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies.

## Run it on your computer

```
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Put it online

Any static host works, because there is nothing to build.

- **Netlify**: Add new site, Import an existing project, pick this repository. `netlify.toml` already sets the folder and the security headers.
- **GitHub Pages**: repository Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
- **Cloudflare Pages**: Create a project, connect this repository, no build command, output folder `/`.

## Install it on a phone

1. Open the site in Chrome on the phone.
2. Menu, then **Add to Home screen** (or **Install app**).
3. Press and hold the icon for the shortcuts: Log today, Start a study session, Interview cards.

## Where the progress is kept

- Each browser keeps its own copy (in its local storage).
- `data/progress.json` is the shared copy. Every device reads it when the page opens.
- What you change on a device after the date inside that file stays on that device. Everything else follows the file.

To make every device show the same progress:

1. On the device with the newest progress: Settings, **Save as a file**. It saves `progress.json`.
2. Put that file in the `data` folder (replace the old one).
3. Commit and push. The other devices pick it up the next time they open the page.

## Change the plan

Everything about the plan is in `js/data.js`: the skills, their topics, the time caps, the target date and the flash cards.

## Skill books

A finished skill gets a short revision book: its topics, compare tables, common errors, practice and interview answers.

- `books/index.js` lists the books that exist. A skill without a book shows a locked card on the shelf.
- `books/<id>.js` holds the words of one book. The page loads it when the book is opened.
- `books/*.pdf` is the same book as a PDF, for download.
- `book.html?id=git` shows a book as print pages (A5). Printed to PDF, that page is the file in `books/`.

After the first visit the books are kept on the device, so they open and download with no connection.

## AI helper (optional)

It is off until you turn it on in Settings. It can use the model built into Chrome, or your own key for Gemini, Claude, or any OpenAI-compatible service (a local Ollama also works). The key stays in that browser only and is sent only to the service you picked.

## Folders

```
index.html              the page
book.html               a skill book as print pages
css/                    tokens (colours, type), base, sections, motion, ai, book
js/data.js              the plan: skills, topics, cards
js/model.js             works out progress, dates, streaks from the data
js/store.js             saves and loads progress
js/terrain.js           the 3D land (WebGL2, no library)
js/stage.js, map.js     the path in 3D and as a flat map
js/curve.js             the training curve
js/sections.js, panel.js, cards.js, deck.js   the parts of the page
js/ai.js, ai-ui.js      the optional AI helper
js/book.js, shelf.js    the skill books: how a book is drawn, the shelf, the reader
books/                  the list of books, and the words and the PDF of each
js/app.js, motion.js    start-up, search, shortcuts, animation
sw.js, manifest.webmanifest, icons/   install and offline
data/progress.json      the shared progress file
```

## Keys

`L` log today, `S` start or stop a study session, `D` dark or daylight, `Ctrl K` or `/` search.
