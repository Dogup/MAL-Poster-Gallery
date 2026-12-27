# Anime Sahne

Browse your own MyAnimeList anime list or any list you can already view as a gallery of large posters. Hover or focus a cover to see genres, year, episode progress, MAL score and the list owner’s rating. Click to open the anime in a new tab.

[Download the extension ZIP](https://github.com/Dogup/AnimeSahne/releases/latest/download/AnimeSahne.zip) · [Install the userscript](https://raw.githubusercontent.com/Dogup/AnimeSahne/main/AnimeSahne.user.js) · [Release notes](https://github.com/Dogup/AnimeSahne/releases/latest)

## Install one version

- **Chrome or Chromium** — Extract the ZIP. Open `chrome://extensions`, enable Developer mode, click **Load unpacked** and select the folder containing `manifest.json`. Keep the folder in place.
- **Firefox** — Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose the ZIP. This build is unsigned. Firefox removes it on restart.
- **Userscript manager** — With a compatible manager installed, open the userscript link above and review the install prompt. You can also paste the file into a new script. This option has not been tested separately.

Reload an open MAL anime list after installing. If a consent dialog appears, finish your choice on MAL first.

## Browse

| Action | Control |
| --- | --- |
| Show details | Hover, focus with Tab, or tap once on a touch screen |
| Find an anime | Press `/` and type a title, genre or year |
| Browse one at a time | Select the focus icon next to search, then use ← and → or swipe |
| Sort, filter or enlarge covers | Select the sliders icon |
| Change language | Under **Language**, choose English (default) or Türkçe. The page reloads. |
| Edit your list | Select **MAL** to return to the original page, then refresh after editing |

The default sort is MAL score. Choose **List order** to browse in the order returned by MAL. Status links are respected. Other MAL filters are not imported. For long lists the extension requests the remaining pages in batches. Missing or invalid entries and incomplete loads trigger a warning.

## Privacy and scope

The extension runs on MyAnimeList anime list pages. It reads the list from MAL, requests additional pages from the same site, and loads covers from MAL’s CDN. It makes no list edits, has no analytics or separate backend, and saves only the language setting in the site's local storage. It cannot unlock private lists. Manga lists are outside its scope.

This is an independent project, unaffiliated with MyAnimeList. MAL layout or endpoint changes may affect it. If you report a problem, include the browser, list style and steps to reproduce. Please omit private list data and account details.

## Development

The extension runs the same JavaScript file as the userscript. No build step is required. To run the offline browser tests, install Node.js and `playwright-core`, set `CHROME_PATH` to a Chrome for Testing executable and run `node test/galeri.cjs`. The tests use a temporary profile and synthetic list data.
