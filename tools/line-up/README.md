# Lining up the recordings with the slokas

Finds when each sloka of the Srimad Bhagavatham starts in its recording, and makes small copies that open quickly on phones. It runs on your own computer: the recordings, the PDF and the results never leave it, and git leaves the results out.

You need [Python](https://www.python.org/downloads/) 3.11 or newer and [Node](https://nodejs.org).

**Set up, once**

```
git clone https://github.com/krithikapwork/kriti-search
cd kriti-search/tools/line-up
python3 -m venv env
source env/bin/activate        # on Windows: env\Scripts\activate
pip install -r requirements.txt
```

**Try one chapter**, with the places of your own folder and PDF:

```
python line_up.py --recordings "/path/to/Bagavatham-Moolam" --pdf "/path/to/SBM-English.pdf" --only 10.31
```

The first time it also gets the speech model, about 320 MB.

**Listen to it:** run `jupyter notebook listen.ipynb`. It plays the start of every sloka beside its text.

**Then a canto, or all of them:** use `--only 10`, or leave `--only` out. Ctrl+C stops it; the same line carries on with what is left. A new recording of a chapter already done needs `--again`.

Results are in `private/line-up` at the top of the repository: `small` has the small copies, and `times.json` has when each sloka starts. Recordings are matched by names such as `SK 08 AD 03`. When a chapter has several, the smallest is used.

The speech model is Meta's MMS, [made ready for lining up text](https://huggingface.co/MahmoudAshraf/mms-300m-1130-forced-aligner). Its licence, CC BY-NC 4.0, is for non-commercial use only.
