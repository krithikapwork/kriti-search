# Kirtan search

Finds songs in the English kirtan songbook by title, lyric line, ragam or page number, however you spell them. A publisher can share the book and song lists with a group that uses one passcode.

The songbook is **not** in this repository: its lyrics are copyright Global Organization for Divinity.

## Set up the group (publisher, once, on a computer)

1. Open <https://script.google.com> with the Google account that should keep the files, and choose **New project**.
2. Replace everything in `Code.gs` with [google/Code.gs](google/Code.gs).
3. Change `change-me` near the top to your own publisher password, 10 characters or more. Save.
4. Choose **Deploy > New deployment**, then the gear and **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Deploy.
5. Google asks you to authorise it. It is your own script, so on the "hasn't verified this app" page choose **Advanced**, then **Go to (project)**.
6. Copy the web app address, which ends in `/exec`, into `docs/config.js`. The address can be public; the password and passcode must not be.
7. In the app, open **Settings**, enter the publisher password, choose the PDF to publish it, and set the group passcode.

The book and lists are kept in a "Kirtan App" folder in that account's Drive. Don't share that folder: the script reads it for people who have the passcode.

If you change the script later, use **Deploy > Manage deployments > Edit > New version** so the address stays the same.

## English, Tamil and Sanskrit

The songbook comes as two PDFs: one in English letters, and one in Tamil and Devanagari letters. Choose both together in **Settings > Publish the books**. Songs are matched by number, and each song then has a switch between the letters it is printed in. Search works in any of the three.

Word mislabels some letters in the second PDF, so its copied text is scrambled. `docs/glyphs.js` puts them right by glyph number. If a future edition uses different fonts, those tables need redoing.

## Custom songs

The publisher can add songs that aren't in the PDF, as text, photos or both, from **Settings > Add a custom song**. They are saved in the same `songbook.json`, marked `mine`, and have their own **Custom songs** button. Lyrics pasted in more than one alphabet, one version after another, get the same letter switch as the book's songs. Publishing a newer PDF keeps them.

## Edits and notes

The publisher can edit any song or put a note on it, from the buttons on the song. Members see the edited words and the note. The book's own words are kept in `was` on that song in `songbook.json`, so an edit can be undone.

When a newer PDF is published, each edit is compared with the old and new book (`docs/edits.js`). Edits to parts the new book left alone are kept. Where both changed the same part, or an edited song is gone, the publisher chooses before anything is published.

## What members can see

Only the songs in the published song lists. The script leaves the rest out, so other lyrics never reach members' phones. Adding or removing a song and publishing changes what they see the next time they open the app online. The publisher can open up the whole book in **Settings > Members can see**.

## Satsang QR code

In **Settings**, the publisher can open **QR code for satsang**. Whoever scans it, or taps the link from **Copy link**, gets in without typing. It works until the publisher makes a new one or changes the passcode; then people who came in with it are locked out the next time they are online. It gives member access only.

## What the passcode does

The script checks it before sending anything. Members are asked once per device, and the app then works offline. Changing it locks each device the next time it is online. It can't take back what someone has already copied.

## Code

- `docs/`: the site, served by GitHub Pages
  - `search.js` sound matching, `groups.js` categories and ragams, `lists.js` song lists, `group.js` talks to the script, `parse.js` splits the PDF into songs, `book.js` storage on the device
  - `vendor/` PDF.js 4.10.38 (Apache 2.0) and qrcode-generator 2.0.4 (MIT)
- `google/Code.gs`: the publisher's script

Run it with `python3 -m http.server -d docs`, then open http://localhost:8000. Without an address in `docs/config.js`, people choose the PDF themselves and song lists stay on their device.
Test it with `npm install`, `npm run build -- path/to/book.pdf` and `npm test`. The converted songs go in `private/`, which git ignores.
