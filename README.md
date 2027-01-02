# Kriti Search

Finds songs in the English kirtan songbook by title, lyric line, ragam or page number, however you spell them. A publisher can share the book and folders of songs with a group through one link and a passcode that can change.

The songbook is **not** in this repository: its lyrics are copyright Global Organization for Divinity.

## Set up the group (publisher, once, on a computer)

1. Open <https://script.google.com> with the Google account that should keep the files, and choose **New project**.
2. Replace everything in `Code.gs` with [google/Code.gs](google/Code.gs).
3. Change `change-me` near the top to your own publisher password, 10 characters or more. Save.
4. Choose **Deploy > New deployment**, then the gear and **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Deploy.
5. Google asks you to authorise it. It is your own script, so on the "hasn't verified this app" page choose **Advanced**, then **Go to (project)**.
6. Copy the web app address, which ends in `/exec`, into `docs/config.js`. The address can be public; the password and passcode must not be.
7. In the app, sign in with the publisher password, publish the PDFs from **☰ > Add songs**, and share the link and passcode from **☰ > Share the songs**.

The book and lists are kept in a "Kriti Search App" folder in that account's Drive. Don't share that folder: the script reads it for people who have the passcode.

If you change the script later, use **Deploy > Manage deployments > Edit > New version** so the address stays the same.

## Going to a verse

A song's name and a number, such as `thiruppavai 15` or `gita 2-47`, goes straight to that verse (`docs/verses.js`). It works for any song whose verses are numbered, in front (`15.`) or at the end (`|| 2-47 ||`).

A song of ten or more long verses, such as thiruppAvai, also has ▲ ▼ and an index of its verses above the words (`docs/steps.js`).

## English, Tamil and Sanskrit

The songbook comes as two PDFs: one in English letters, and one in Tamil and Devanagari letters. Choose both together in **☰ > Add songs**. Songs are matched by number, and each song then has a switch between the letters it is printed in. Search works in any of the three.

Word mislabels some letters in the second PDF, so its copied text is scrambled. `docs/glyphs.js` puts them right by glyph number. If a future edition uses different fonts, those tables need redoing.

## Custom songs

The publisher can add songs that aren't in the PDF, as text, photos or both, from **☰ > Add songs**. They are saved in the same `songbook.json`, marked `mine`, and have their own **Custom songs** button. Lyrics pasted in more than one alphabet, one version after another, get the same letter switch as the book's songs. Publishing a newer PDF keeps them.

The star on every song puts it in any folder, or takes it out. A folder can be for a day, such as a festival, or have no date, such as "My bookmarks". Everyone sees the published folders at the top of the opening screen. Only the publisher sees the stars.

Long songs can scroll by themselves (`docs/scroll.js`). The speed is in lines a minute, and each device remembers it for each song.

## Edits and notes

Songs with a YouTube link or a recording have a small player (`docs/player.js`): pause, move, loop a part, and slow down. Once open it goes along from song to song until it is closed, and videos can fill the screen. YouTube links use YouTube's own player, and nothing is loaded from YouTube until someone taps Listen.

A Google Drive link to an m4a, mp3, aac or wav file (up to 25 MB) can go in the same box, or in the note. It must be shared as "Anyone with the link" while saving. The script copies it into an "Audio" folder inside "Kriti Search App" and sends out only those copies, only to people with the passcode. Each phone keeps what it has played, up to 200 MB.

The publisher can edit any song, or give it a note or a YouTube link, from the buttons on the song. Members who can see the song see all of it. The book's own words are kept in `was` on that song in `songbook.json`, so an edit can be undone.

When a newer PDF is published, each edit is compared with the old and new book (`docs/edits.js`). Edits to parts the new book left alone are kept. Where both changed the same part, or an edited song is gone, the publisher chooses before anything is published. Before that, a summary lists the new, changed and left-out songs (`docs/compare.js`), each with a box to tick, and nothing is sent until the publisher taps **Publish to everyone**. New songs start ticked. Changed songs, and songs that gain Tamil or Sanskrit words, start ticked only if the PDF is as new as the published book. Songs that aren't in the PDF stay unless ticked. From an older PDF only the ticked songs are taken; a newer one also brings its page numbers.

Unpublished changes stay on the device through a reload. A yellow box above the songs says so, with **Publish** to save them to the server. **Discard** there, or **Discard changes on this device** in **☰ > About**, goes back to what is published.

## What members can see

Only the songs in the published folders. The script leaves the rest out, so other lyrics never reach members' phones. Adding or removing a song and publishing changes what they see the next time they open the app online. The publisher can open up the whole book in **☰ > Members**.

## Satsang QR code

**☰ > Share the songs** has the current passcode, and a link and a QR code that carry the passcode, so people who tap or scan type nothing. Anyone who has the link or the picture can get in until the passcode changes. After that, old ones still open the app but ask for the passcode, as the plain address always does. **New passcode** makes another four digits, link and QR code; the old one then stops for everyone the next time they are online. Passcodes give member access only. Every device signed in with the publisher password shows the current one. With a script from before this was added, only the device that made it does.

## What the passcode does

The script checks it before sending anything. Members are asked once per device, and the app then works offline. Changing it locks each device the next time it is online. It can't take back what someone has already copied.

## Who uses the app

**☰ > Members** shows how many people have used the app, publishers included and marked, in all, in the last 7 days and today. It counts from the day the newer script is deployed. Each device makes a random number, and the script keeps it in its own project settings with the first and last time it was used, the days it was used in the last four months and the hours of the last three days (up to 1,200 devices). Everyone is asked once on each device for a name, which publishers see here, and may add an email address, phone number and state, which go only to the sheet. All of it can be changed in **About**. It is typed above the passcode, or asked for on its own after scanning the QR code. Devices with the same name are shown as one person. What people search for or read is never sent. The app tells people all this in About.

For a Google Sheet of this, open the script, choose **makeUsageSheet** beside **Run**, and press **Run** once. It makes **Kriti Search usage** in the **Kriti Search App** folder and updates it every night:

- **Activity**: a row for each device and each hour it was used, in the time zone of the script. It only grows, so use it for your own charts and pivot tables.
- **People**: first day, last day, days used, devices and place for each person, and the state, email address and phone number they chose to give. Keep the sheet private.
- **Months**: people, new people and days used in each month.
- **Times of day**: people and use in each hour of the day.
- **Places**: people in each country, and in each time zone of the USA. It comes from the clock setting of the phone, so it follows a traveller and can't tell states apart, except Arizona, Alaska and Hawaii.
- **States**: people in each state, for those who gave it.

## Code

- `docs/`: the site, served by GitHub Pages
  - `search.js` sound matching, `groups.js` categories and ragams, `lists.js` song lists, `group.js` talks to the script, `parse.js` splits the PDF into songs, `book.js` storage on the device
  - `vendor/` PDF.js 4.10.38 (Apache 2.0) and qrcode-generator 2.0.4 (MIT)
- `google/Code.gs`: the publisher's script

Run it with `python3 -m http.server -d docs`, then open http://localhost:8000. Without an address in `docs/config.js`, people choose the PDF themselves and folders stay on their device.
Test it with `npm install`, `npm run build -- path/to/book.pdf` and `npm test`. The converted songs go in `private/`, which git ignores.

## The publishers' link

`publisher/`, after the app's own address, opens the same app in purple, and takes only the publisher password. It keeps its own sign-in, songs and folders on the device (`docs/where.js`), so a publisher can also be signed in as a member at the ordinary link. Its page and `sw.js` are made from the members' ones: after changing either, run `node tools/publisher-page.mjs`.

## Kriti Search - Master Copy

`docs/master/` is a separate app for publishers only, at the same address followed by `master/`. It searches a much larger private collection, and copies chosen songs into the everyday app as custom songs. It has its own Google script, password, Drive folder ("Kriti Master App") and storage on each device. Nothing in the everyday app links to it.

To set it up:

1. At script.google.com, make a **new project** named "Kriti Master". Don't reuse the Kriti Search one.
2. Replace everything in it with `google/master/Code.gs`, and change `change-me` to a master password of 10 characters or more, different from the Kriti Search one.
3. Deploy > New deployment > Web app. Execute as **Me**, access **Anyone**. The script refuses everyone without the password.
4. Put its address, ending in `/exec`, in `docs/master/config.js`.
5. Open the master app, sign in, choose the master PDF in the menu, look at some songs, then publish.

It shares the search, PDF and scrolling code in `docs/`. After changing any of that, raise the version in `docs/master/index.html` and `docs/master/sw.js` too.

## Srimad Bhagavatham

A page of its own at `docs/bhagavatham/`, opened from the tabs at the top of the publisher app and the Master Copy. It finds slokas by number (`10.31.5`), by the name of a well-known part (`docs/bhagavatham/names.js`), or by their words.

- **Publishing:** on that page, ☰ > **Choose the two PDFs**, one in English letters and one in Devanagari. Both must have the same chapters and slokas.
- **Where it is kept:** 12 files in a "Srimad Bhagavatham" folder in the publisher's Drive, apart from the songs. It uses the same Google script (`google/Code.gs`) and the same passwords.
- **Members** can open it only after a publisher allows it: on that page, ☰ > **Who can open the Srimad Bhagavatham**. They then see the tab too.
- **On the device:** one canto is fetched at a time and kept up to a limit. The one unused for longest is removed first.
- **Recordings of the chapters** are for publishers only, even when members can read the text. On that page, ☰ > **Recordings**, paste the link to their Google Drive folder. They are matched by names such as `SK 08 AD 03` (canto 8, chapter 3), and stay in that folder. It must be shared, as a Viewer, with the Google account the script is in. Each can be up to 45 MB; where a chapter has several, the smallest is used.
- **When each sloka starts in its recording** can be worked out on your own computer: see [tools/line-up](tools/line-up/README.md). The app then marks the sloka being chanted.
