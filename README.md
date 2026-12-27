# <img src="icons/mask-48.png" width="36" height="36" alt=""> MAL Poster Gallery

**A browser extension that turns MyAnimeList anime lists into a wall of posters.** Open your own list or a friend’s, then hover over a cover to see their rating, the MAL average and how far they’ve watched.

**[Download the extension](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip)** · [Install the userscript](https://raw.githubusercontent.com/Dogup/MAL-Poster-Gallery/main/MAL-Poster-Gallery.user.js) · [Setup instructions](#installation) · [Report a problem](https://github.com/Dogup/MAL-Poster-Gallery/issues)

![Gallery of ten anime covers. Hovering over Aldnoah.Zero shows a MAL score of 7.38, the viewer’s 9/10 and progress of 8 out of 12 episodes.](docs/gallery.jpg)

Want to see which shows a friend liked more than the MAL average? Open **Sort and filter** and choose **List owner’s score**. Hover over a poster to compare the scores, or press **Tab** to browse with the keyboard. Click a cover to open its anime page in a new tab.

## A shelf for your favorites

Select the **heart** on a poster to save it. Browse other lists and keep adding titles to the same shelf. The heart in the top bar opens your collection, where you can flip through a stack of covers or search by title, year or genre. **Back to list** restores your previous filters.

![Seven saved anime with Overlord at the front of a stack of covers.](docs/favorites.jpg)

## Focus view

Select the rectangular icon next to search, then use **←** and **→** to flip through the list one cover at a time. You can also click a neighboring poster or swipe on a touch screen.

![Focus view with Overlord centered between Kaiju No. 8 and Hellsing Ultimate, adjacent posters on either side, and its rating, genres and episode count below.](docs/focus.jpg)

## Explore a list

Open the **bar chart** to see the episode count, average ratings and most common genres in the current results. Choose a genre bar to narrow the list. Press **R** or click the dice to pick a random title from those results. For example, select **Plan to watch**, filter by **Movie**, then roll the dice.

![The stats panel for seven favorites, with selectable genre bars.](docs/stats.jpg)

*Screenshots show the running extension with a demo profile and sample watch history. Cover art is displayed from MyAnimeList and belongs to its respective rights holders.*

## Installation

Choose **one** method. After installing, open or refresh an anime list on [MyAnimeList](https://myanimelist.net/). If MAL asks for a cookie preference, complete that step first.

**Your MAL profile** — Click the mask icon in your browser’s extensions menu or pin it to your toolbar. It opens your own MAL profile in a new tab, even when you’re browsing another person’s list. If you’re signed out, MAL asks you to sign in. This shortcut is available in the browser extension only.

### Chrome and Chromium

1. [Download MAL-Poster-Gallery.zip](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip) and extract it into a folder you’ll keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.

### Firefox

1. [Download the ZIP](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip) and leave it zipped.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and choose the ZIP.

This build is unsigned. Firefox removes the temporary installation when it restarts. Temporary extension data may be cleared when the add-on is removed.

### Userscript managers

If you already use a userscript manager, [open the userscript](https://raw.githubusercontent.com/Dogup/MAL-Poster-Gallery/main/MAL-Poster-Gallery.user.js) and review the installation prompt. If the browser shows plain text, copy it into a new script in your manager. This installation method has not been tested separately.

## Quick controls

| To do this | Use |
| --- | --- |
| Find an anime by title, genre or year | Press **/** and start typing. |
| See details on a touch screen | Tap once for details, twice to open the anime page. |
| Change sorting, filter by genre or format, or enlarge posters | Open the sliders icon in the top right. |
| Switch between English and Turkish | Open **Language** in the sliders menu. Changing the language reloads the page. |
| Edit or update your list | Click **MAL** to return to the original page. Refresh after editing. |
| Close a panel or leave focus view | Press **Esc**. |

English is the default. Titles use the English name when available, with the original name searchable too. The gallery sorts by MAL score by default. Choose **List order** to follow the order returned by MAL. Links to a specific watch status open with that status selected. Other MAL filters are not imported.

## Privacy and compatibility

The gallery runs on MAL anime list pages. It starts as the page is being parsed, requests additional entries from MAL for long lists and loads covers from MAL’s CDN. The toolbar shortcut opens a dedicated MAL homepage URL and follows the account link in the site header. It does not request cookie access or save the account name.

Favorites belong to the browser profile, across lists and MAL logins. The extension saves anime metadata and the time you added each favorite in local extension storage. It does not save the list owner’s identity, score or watch progress. The userscript instead stores favorites in the site’s local storage, which is accessible to scripts on that origin. The language preference uses site storage in both versions. The two versions do not share favorites. There is no separate backend, analytics or cloud sync.

It never edits your list or grants access to private lists. Manga lists are outside its scope. If an entry is unreadable or a page fails to load, the gallery shows a warning. If a custom layout causes trouble, [open an issue](https://github.com/Dogup/MAL-Poster-Gallery/issues) with your browser, list style and steps to reproduce. Please leave out personal account details.

## Development

The extension uses the same gallery code as the userscript, plus a toolbar handler and profile shortcut. There’s no build step. To run the offline tests, install Node.js and `playwright-core`, set `CHROME_PATH` to a Chrome for Testing executable and run `node test/galeri.cjs`. Tests use synthetic lists in a temporary profile.

MAL Poster Gallery is an independent project unaffiliated with MyAnimeList.
