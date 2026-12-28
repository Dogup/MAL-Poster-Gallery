# <img src="icons/mask-48.png" width="36" height="36" alt=""> MAL Poster Gallery

**A browser extension for browsing MyAnimeList profiles and anime lists as poster galleries.** Open your own list or a friend’s, then hover over a cover to see their rating, the MAL average and how far they’ve watched.

**[Install with automatic updates](#automatic-updates-from-github)** · [Download the extension ZIP](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip) · [Report a problem](https://github.com/Dogup/MAL-Poster-Gallery/issues)

![Watch progress fills, then the cover cracks beneath the pointer, separates into shards and comes back together.](docs/hover.gif)

Move across a cover to catch the light. Hold still for a little over a second and the glass cracks under your pointer. The cover gives a small shake, splits along the cracks and pulls itself back together, a few pieces at a time. The pieces return in a different order each time. It plays once per visit to a poster. Move off the cover to stop it or come back to play it again. [Watch the full gallery in motion (MP4)](https://github.com/Dogup/MAL-Poster-Gallery/releases/download/v1.9.0/Hover-preview.mp4)

**Prefer just the reflection?** Turn off **Glass shatter on hover** in the sliders menu. You can also turn off **Floating runes** separately. If your system requests reduced motion, choose **Enable gallery effects** to opt in for this gallery.

![Gallery of ten anime covers. Hovering over Aldnoah.Zero shows a MAL score of 7.38, the viewer’s 9/10 and progress of 8 out of 12 episodes.](docs/gallery.jpg)

Want to see which shows a friend liked more than the MAL average? Open **Sort and filter** and choose **List owner’s score**. Hover over a poster to compare the scores, or press **Tab** to browse with the keyboard. Click a cover to open its anime page in a new tab.

## Open a profile

Visit a profile to see the user’s anime and manga stats, recent updates and favorite covers. Choose a watch status to jump straight into that part of their list. Use the arrows or swipe to browse their favorites. The available sections depend on what MAL displays.

![A demo profile with anime statistics, favorite covers and recent updates](docs/profile.jpg)

The favorites on a profile belong to that MAL user. The hearts in your gallery are your own local collection. Choose **Original profile** or press **Esc** for the full bio, friends, comments, messages and profile controls. The button in the lower corner brings back the poster view. Links to profile subpages, comments or URLs with query parameters open on the original site.

## Compare with a friend

Open a friend’s anime list and select **Compare** (two overlapping circles). If MAL can’t identify your account, enter your MAL username. No password is needed. The gallery compares both full lists, even if you opened a specific watch status.

![Demo comparison showing a 63% match across eight ratings, scores under each cover and four ways to browse](docs/compare.jpg)

**Taste match** shows how often your ratings agree within one point. In the example, 5 of 8 ratings are that close, so the result rounds to 63%. This is a gallery calculation. It uses personal ratings from 1 to 10, skips missing ratings and waits for at least five titles you both watched and scored.

- **Both watched** includes shows where each of you logged an episode, finished the show or marked a rewatch.
- **Score gaps** starts with your biggest disagreements. Your score is on the left, the gap in the middle and your friend’s score on the right.
- **Both loved** collects the shows you both rated 8 or higher.
- **New to you** shows their 8+ picks that are missing from your list or still untouched in Plan to watch. You can tell which ones you already planned to see.

Try a genre, search, spin the focus reel or roll the dice within any group. The match percentage and tab counts always use the full lists. **Back to list** restores your previous view.

## Spin the reel and summon a favorite

In **Focus view**, drag the covers slowly to browse one by one. Flick to coast through several titles. The reel slows down and settles on the nearest cover. Grab it again to stop it. Short lists have end stops. Lists of seven or more wrap around. Switch on **Dial clicks in focus view** for a quiet mechanical tick at each step. Sound is off by default.

![A poster returns through a ring of runes. Removing it from favorites scatters the gold frame and fades the runes.](docs/summon.gif)

Tap the heart on a poster or below the reel. Once saved, the poster slowly burns away. A circle of runes brings it back from the center. Gold lines meet along the edges as seven faint runes drift up the cover. Remove the heart and the frame breaks into tiny gold flakes as the runes fade. The heart and counter change immediately. **Undo** brings the poster back. **Favorite transitions** controls both effects. **Floating runes** controls the drifting marks. Reduced motion disables the reveal and momentum by default.

## Arrange your posters

Drag a poster onto another spot in the grid. The number on the small cover shows where it will land. Hold it near the top or bottom to scroll. Press **Esc** to cancel a drag, or **U** to undo a move while the message is on screen. With the keyboard, focus a poster and press **Shift + an arrow key**.

![Dragging Kaiju No. 8 to position three, with the target outlined in amber](docs/order.jpg)

Each list remembers its own arrangement. Your favorites have a separate one. When you move posters with a filter on, the hidden titles keep their places. New titles appear at the end. You can sort by score or title and go back to **My order** at any time. **Clear my order** removes the arrangement for the current list or shelf. Wait for the full list to load before moving posters. Matches keep their own ranking.

## Read a cover

The ring around the star fills to the MAL community score. Higher scores give the reflection a warmer glint. Unrated shows have no ring. The gallery reads the score from the open MAL list, so it needs no extra request for each title. On the shelf, a matching entry on the open list supplies the latest available score. Other favorites show their saved score.

A copper frame catches the light on favorites. On completed shows, a gold check appears inside a laurel as the progress bar fills. To find a finale to watch, choose **Sort and filter → Episodes → One episode left**. This looks for Watching and On hold entries with a known total and one episode remaining.

## Find the surprises in a list

In **Sort and filter → Discover**, try **Hidden gems** for titles rated at least 7.50 on MAL and ranked outside its 1,500 most popular anime. **Rated higher here** and **Rated lower here** show titles the list owner rated at least 1.5 points above or below MAL’s average. The poster shows the exact difference.

These filters use the open list. Entries missing the required ratings or popularity rank are skipped. Combine a filter with a genre, or press **R** to pick from the results.

## Find shows like a favorite

Say you saved *Overlord* and want to find something like it on a friend's list. Open that list, click the heart in the top bar, bring *Overlord* to the front and choose **Find similar**. It works even if *Overlord* isn't on their list.

![Shows that share genres with Overlord, with the shared genres listed under each poster](docs/matches.jpg)

You can also use the stacked cards beside the heart on any poster, or press **S** while pointing at it. Each result shares at least one genre with the selected anime. **Closest match** puts more shared genres first, then fewer unrelated genres, the same format and a higher MAL score. No personal ratings or watch history go into the ranking.

Try **Plan to watch** and **1–13 episodes** to narrow those results. Press **R** to draw from the matches. Repeated rolls shuffle through the selection without repeats until the next round. **Back** takes you to the poster, search and filters you came from.

## A shelf for your favorites

Select the **heart** on a poster to save it. Browse other lists and keep adding titles to the same shelf. The heart in the top bar opens your collection, where you can flip through a stack of covers or search by title, year or genre. Swipe the featured cover or use the arrows to browse. If you remove a favorite by accident, choose **Undo** or press **U** while the message is visible.

To move or keep your collection, open **Sort and filter** and scroll to **Favorites backup**. **Save file** downloads your entire shelf as JSON. On the other installation, **Restore file** adds missing titles and keeps existing ones. Use a backup made by the gallery, up to 8 MB. The file contains your favorite titles, their public anime details and save times. Keep it private.

![Seven saved anime with Overlord at the front of a stack of covers.](docs/favorites.jpg)

## Focus view

Select the rectangular icon next to search, then use **←** and **→** to flip through the list one cover at a time. You can also click a neighboring poster or swipe on a touch screen.

![Focus view with Overlord centered between Kaiju No. 8 and Hellsing Ultimate, adjacent posters on either side, and its rating, genres and episode count below.](docs/focus.jpg)

## Explore a list

Open the **bar chart** to see the episode count, average ratings and most common genres in the current results. Choose a genre bar to narrow the list. Press **R** or click the dice to pick a random title from those results. For example, select **Plan to watch**, filter by **Movie**, then roll the dice.

![The stats panel for seven favorites, with selectable genre bars.](docs/stats.jpg)

*Screenshots show the running extension with a demo profile and sample watch history. Cover art is displayed from MyAnimeList and belongs to its respective rights holders.*

## Installation

Choose **one** installation. After installing or updating, refresh a [MyAnimeList](https://myanimelist.net/) anime list. Open the sliders menu to check the running version, **1.9.0**.

### Automatic updates from GitHub

A userscript manager is a browser extension that installs and updates small scripts for specific websites. Choose one manager for the script version. The extension ZIP works on its own.

1. If you use the ZIP, go to **Sort and filter → Favorites backup → Save file** before disabling the extension. Keep the file private.
2. Install a userscript manager such as [Violentmonkey for Firefox](https://addons.mozilla.org/firefox/addon/violentmonkey/) or [Tampermonkey](https://www.tampermonkey.net/).
3. **[Install MAL Poster Gallery](https://raw.githubusercontent.com/Dogup/MAL-Poster-Gallery/main/MAL-Poster-Gallery.user.js)** and confirm in the manager. If the browser shows text, use the manager’s option to install from that URL.
4. Leave automatic updates on. Your manager checks the version on GitHub and downloads new versions on its own schedule. To check now, use the script manager’s update command and refresh the list. Restarting the browser does not guarantee an immediate check. If you’re switching from the ZIP, refresh the list and choose **Restore file** to bring your favorites over.

This version stores favorites in MAL site storage and has no toolbar shortcut. Clearing site data can erase them. Back up your shelf before you clear it.

### Extension ZIP with profile shortcut

The ZIP needs manual updates. Reloading the unpacked extension only reads the files in the selected folder. Back up your favorites first. On Chrome, extract the new ZIP over the same folder and click **Reload** on the extension. On Firefox, load the new ZIP as a temporary add-on. Refresh every open list afterward. If a favorite fails to save just after an extension update, select **Reload list** or refresh the page, then click the heart again. Keep your existing installation and data.

**Your MAL profile** — Click the mask icon in your browser’s extensions menu or pin it to your toolbar. It opens your own MAL profile in a new tab, even when you’re browsing another person’s list. If you’re signed out, MAL asks you to sign in. This shortcut is available in the browser extension only.

#### Chrome and Chromium

1. [Download MAL-Poster-Gallery.zip](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip) and extract it into a folder you’ll keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.

#### Firefox

1. [Download the ZIP](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip) and leave it zipped.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and choose the ZIP.

This build is unsigned. Firefox removes the temporary installation when it restarts. Temporary extension data may be cleared when the add-on is removed. Save a favorites backup before you restart.

## Quick controls

| To do this | Use |
| --- | --- |
| Find an anime by title, genre or year | Press **/** and start typing. |
| See details on a touch screen | Tap once for details, twice to open the anime page. |
| Move between covers | Focus a cover with **Tab**, then use the arrow keys. |
| See one anime up close | Press **F** on a cover. Press **F** again to return. |
| Find similar anime on the current list | Press **S** on a cover or use **Find similar** in focus view or favorites. |
| Filter by genre, format or episode count | Open the sliders in the top right. Remove individual filters above the results. |
| Find shows you can finish soon | Choose **1–3 episodes left** for titles marked Watching or On hold with a known episode count. |
| Enlarge covers or turn off tilt, reflections and edge glints | Use **Larger covers** or **Poster effects** in the sliders menu. Reduced motion disables animations by default. |
| Switch between English and Turkish | Open **Language** in the sliders menu. Changing the language reloads the page. |
| Edit or update your list | Click **MAL** to return to the original page. Refresh after editing. |
| Close a panel or leave focus view | Press **Esc**. |

English is the default. Titles use the English name when available, with the original name searchable too. The gallery starts with MAL score unless you have an active custom order. Choose **List order** to follow the order returned by MAL. Links to a specific watch status open with that status selected. Other MAL filters are not imported.

## Privacy and compatibility

The gallery runs on MAL anime lists and the main page of a MAL profile. The profile view reads the information already on the page and loads images from MAL’s CDN. It starts as the page is being parsed, requests additional entries from MAL for long lists and loads covers from MAL’s CDN. The toolbar shortcut opens a dedicated MAL homepage URL and follows the account link in the site header. It does not request cookie access or save the account name.

Only when you choose **Compare** does the gallery look up your session in the MAL homepage header and request your list from MAL. It compares the entries in memory and does not store the comparison or send it to an external service. A blocked, empty or incomplete comparison list produces a prompt instead of guesses.

Favorites belong to the browser profile, across lists and MAL logins. The extension saves anime metadata and the time you added each favorite in local extension storage. It does not save the list owner’s identity, score or watch progress. The userscript instead stores favorites in the site’s local storage, which is accessible to scripts on that origin. Both versions keep language and motion preferences in site storage. Similarity matching runs on the loaded list without an extra service. Use a backup file to move favorites manually between the two versions. There is no separate backend, analytics or cloud sync.

When you arrange posters, the gallery saves the ordered anime IDs and whether the order is active. It uses a hash of the list username as the local key. The extension uses extension storage and the userscript uses MAL site storage. These arrangements are local and are separate from the favorites backup.

It never edits your list or grants access to private lists. Manga lists are outside its scope. If an entry is unreadable or a page fails to load, the gallery shows a warning. If a custom layout causes trouble, [open an issue](https://github.com/Dogup/MAL-Poster-Gallery/issues) with your browser, list style and steps to reproduce. Please leave out personal account details.

## Development

The extension uses the same gallery code as the userscript, plus a toolbar handler and profile shortcut. There’s no build step. To run the offline tests, install Node.js and `playwright-core`, set `CHROME_PATH` to a Chrome for Testing executable and run `node test/galeri.cjs`. Tests use synthetic lists in a temporary profile. For each release, match the manifest version, the displayed version and the userscript version. Copy the userscript header into `MAL-Poster-Gallery.meta.js` before testing.

MAL Poster Gallery is an independent project unaffiliated with MyAnimeList.
