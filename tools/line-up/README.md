# Lining up the recordings with the slokas

Finds when each sloka of the Srimad Bhagavatham starts in its recording, and makes small copies that open quickly on phones. It runs on your own computer: the recordings, the PDF and the results never leave it, and git leaves the results out.

You need [Python](https://www.python.org/downloads/) 3.9 or newer and [Node](https://nodejs.org).

**Set up, once**

```
git clone https://github.com/krithikapwork/kriti-search
cd kriti-search/tools/line-up
python3 -m venv env
source env/bin/activate        # on Windows: env\Scripts\activate
pip install -r requirements.txt
```

A folder named `downloads` at the top of the repository is a good place for the recordings and the PDF: git leaves it out.

**Try one chapter**, with the places of your own folder and PDF:

```
python line_up.py --recordings "/path/to/Bagavatham-Moolam" --pdf "/path/to/SBM-English.pdf" --only 10.31
```

The first time it also gets the speech model, about 320 MB.

**Listen to it:** run `jupyter notebook listen.ipynb`. It plays the start of every sloka beside its text.

**Then a canto, or all of them:** use `--only 10`, or leave `--only` out. Ctrl+C stops it; the same line carries on with what is left. A new recording of a chapter already done needs `--again`.

Results are in `private/line-up` at the top of the repository: `small` has the small copies, and `times.json` has when each sloka starts. Recordings are matched by names such as `SK 08 AD 03`. When a chapter has several, the smallest is used.

**Put the times into the app**

```
node to-app.mjs
```

This writes `docs/bhagavatham/times.js`, which holds only numbers. Raise the version in `docs/bhagavatham/index.html` and `docs/bhagavatham/sw.js` by one, then commit and push. The times fit only the recording they were found in, so the app leaves them out if a chapter's recording has another length.

## Trying another song

```
python song.py ../../downloads/song.mp3 ../../downloads/song.txt
```

The text file has the words in English letters, a line for each line, once each and in order. Lines sung again (marked ↻ on the page), and going back to the pallavi, are found by themselves. Writing the repeats out as they are sung is surer still: a faintly heard line is then only marked "worth checking" if its length is odd too. Headings such as *pallavi* are passed over. It opens a page where tapping a line plays it. One voice without loud instruments works best.

## How it works

1. **Text.** `text.mjs` reads the slokas from the PDF with the app's own reader.
2. **Listening.** The model says, 50 times a second, how likely each letter is. Long recordings go through 20 seconds at a time, with 2 more on either side.
3. **Lining up.** The chapter's text, as plain letters, is laid along the recording in the likeliest way, in order. Anything may be heard between slokas: a title, a breath, a repeat.
4. **Checking.** A sloka is marked "worth checking" when its letters were heard poorly (a score under -1.6) or it is much longer or shorter than the others for its number of letters.
5. **Small copies.** Mono, 32 kbps mp3.

Nothing is trained. The model is used as it comes.

## The speech model

It isn't in this repository, because GitHub takes no file over 100 MB and this is 317 MB. `line_up.py` gets one fixed version and checks that it arrived unchanged, so everyone uses the same one. It is kept as `private/line-up/model.onnx`, and works without the internet from then on.

The speech model is Meta's MMS, [made ready for lining up text](https://huggingface.co/MahmoudAshraf/mms-300m-1130-forced-aligner). Its licence, CC BY-NC 4.0, is for non-commercial use only.
