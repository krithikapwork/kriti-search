# Kirtan search

Finds songs in the English kirtan songbook by title, lyric line, ragam or page number, however you spell them.

The songbook is **not** in this repository: its lyrics are copyright Global Organization for Divinity. Each person gets the PDF from Google Drive (or picks it from their device), and the app saves the songs in that browser. After that it opens offline, with no sign-in. Sign-in happens only when you ask for the latest book.

## Put it online

On GitHub, open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/docs`. The address will be `https://<owner>.github.io/<repo>/`.

## Turn on Google Drive

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Drive API**.
2. Set up the **OAuth consent screen**: External, in Testing. Add the scope `drive.readonly`, and add each person's Google account as a test user (up to 100).
3. Under **Credentials**, create an **OAuth client ID** of type **Web application**. Under Authorised JavaScript origins add `https://<owner>.github.io` (no path) and `http://localhost:8000`.
4. Paste the client ID into `docs/config.js`. It is meant to be public. Never add the client *secret*; the app doesn't use one.

Google shows an "unverified app" notice while the project is in Testing. The app asks for read-only Drive access, because the book is a new file each month. The token stays in memory and is sent only to Google.

## Code

- `docs/search.js`: sound matching and ranking
- `docs/groups.js`: categories, ragams and other lists, and searches such as "utsavam kirtanai" or "canto 10"
- `docs/parse.js`: splits the PDF into songs
- `docs/drive.js`: sign-in and download
- `docs/book.js`: saves the book on the device
- `docs/vendor/`: PDF.js 4.10.38 (Apache 2.0)

Run it with `python3 -m http.server -d docs`, then open http://localhost:8000.
Test it with `npm install`, `npm run build -- path/to/book.pdf` and `npm test`. The converted songs go in `private/`, which git ignores.
