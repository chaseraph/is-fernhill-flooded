# Is Fern Hill Flooded?

https://isfernhillflooded.newsinthegrove.com: GitHub Pages, from the `main` branch of `chaseraph/is-fernhill-flooded`. A push to `main` is live within a minute or two.

## Changing the status

```
python flip.py yes --push     # flooded, as of now
python flip.py no --push      # dry, as of now
python flip.py yes --at "2026-12-14 05:30" --push   # a specific Pacific time
```

`flip.py` changes these together: `isFlooded` and `statusSince` in `config.js`, and in `index.html` the YES/NO with its photo and the link preview (YES or NO image and description). Leave off `--push` to change the files without putting them live.

`flip.py` refuses to set the answer the page already shows (that would restart the "Dry since" clock); to correct only the time, give `--at`. `--at` can't be in the future. `--push` runs only on `main` with no other uncommitted changes, and commits only those two files.

Editing `config.js` by hand on GitHub still works for the YES/NO (the script corrects the answer on load), but then also update `statusSince`, in the exact form `2026-12-14T05:30:00-08:00` (`-07:00` during daylight time); any other form shows "unknown". A hand edit leaves the photo in the page HTML and the link preview on the old answer, so use `flip.py` when you can.

Needs Python 3.9+; on Windows also `pip install tzdata` (installed on ARCHIBALD).

Facebook keeps a shared link's old preview until it re-reads the page. After a flip, paste the URL into https://developers.facebook.com/tools/debug/ and press Scrape Again.

## Files

- `status-dry.jpg`, `status-flooded.jpg`: page photos (web-sized copies of `fernhillisnotflooded.jpg` and `Fernhillisflooded.png`)
- `social-no.jpg`, `social-yes.jpg`: link previews, 1200x630
- `tools/make_images.py`: rebuilds all four from the originals
- `script.js`: status display, cams, share button, and the Flood Simulator

## The Flood Simulator

It can't be won by driving. Water rises about an inch a second; steering fades out after 6 inches; at 12 inches the car floats and the TURN AROUND button locks ("too late"). Logs, the ditch or the current end every run, usually in 5 to 16 seconds. The only win is TURN AROUND before 12 inches. The two quotes on the end screens are word for word from the National Weather Service's Turn Around Don't Drown page (https://www.weather.gov/safety/flood-turn-around-dont-drown), checked Dec 14, 2026.
