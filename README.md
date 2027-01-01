# <img src="icons/mask-48.png" width="36" height="36" alt=""> MAL Poster Gallery

**Turn MyAnimeList into a poster gallery.** Pick a show for tonight, see how your ratings compare with a friend’s, and browse any anime list you can access. Available as a browser extension or userscript. English by default, with Turkish in settings.

**[Install with automatic updates](#automatic-updates-from-github)** · [Brave / Chrome ZIP](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip) · [Firefox ZIP](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery-Firefox.zip) · [Suggestions & feature requests](https://forms.gle/kfT164peFMyXTfeh8) · [Report a problem](https://github.com/Dogup/MAL-Poster-Gallery/issues)

## Choose your opening

The first gallery view in a tab opens with **Ember Seal**. Watch the runes resolve into MyAnimeList or click anywhere to skip. You can also press Esc. On a cold start, the loading mark stays up briefly while the browser prepares the selected artwork. You can skip this step and the animation together. The animation lasts 2.4 seconds and stays out of the way on subsequent pages.

Open **Customize** or the list’s sliders menu and look for **Opening animation**. Pick Ember Seal, Vermilion Sky, Azure Sight, Moon Sever or Astral Tide, or choose **Off**. Select **Random** for a new scene on each visit or reload. Random skips the previous opening, including across tabs. Browsing between MAL pages stays uninterrupted. Previewing scenes leaves the automatic rotation alone. The selection stays in this browser. Automatic playback follows your motion settings. All five scenes are drawn locally without media downloads. The animation and its individual layers scale to your screen.

## Background motion

In **Customize** (or **Sort and filter** on lists), click the picture or name under **Background motion**. Choose **Fixed** to try any of the 13 effects without closing the menu. Choose **Random** to rotate through all 13. To make a smaller set, click **Clear**, then select at least two effects. Your previous set stays saved until you pick the second effect. Each new page or refresh skips the last background. Switching back to **Fixed** restores your last fixed effect and keeps the random set for next time. The switch pauses or resumes your selection. Choose **Adjust motion** for brightness, amount, drift and speed. **Opening animation** has its own picker and preview.

**Stars** adds a faint band of stardust with occasional meteors. **Constellations** draws moving links that part around the pointer. **Ethereal flow** bends strands of light, and **Astral clock** turns two sets of orbit rings. Runes, Sky lanterns and Paper butterflies are still available. The background stays behind posters and pauses when the tab is hidden.

## Find by genre

On Home, choose a genre and use **+ Add genre** to narrow the results. **Fantasy + Adventure** only shows titles tagged with **both** genres. Remove individual tags with **×** or choose **Clear** to start again.

**Unwatched** combines your plans with every available page of a matching MAL genre catalog. The first picks appear while the remaining pages load. You can pause, resume or retry a failed page without losing the results. **Watched** uses your own history, including partially watched shows. Both filters require a readable MAL list. **Previous** and **More picks** page through matches. If you are browsing a row when the order changes, **Update picks** brings you back to the latest ranking.

Ranking runs locally. It weighs your ratings relative to your usual scores, favorites, companion genres, format and MAL ratings. Dropped shows and low ratings reduce the weight of similar tags. A small audience lowers confidence in a rating. The top picks favor variety across series. New discoveries skip unaired titles and obvious numbered sequels, though title matching cannot identify every sequel.

The gallery requests one genre page at a time from MAL and checks the other selected genres in your browser. To avoid repeated downloads, it reuses public catalog metadata for up to 12 hours in IndexedDB on the MAL site. That cache excludes personal scores, watch history and whole HTML pages. You can clear it through the browser’s MAL site data controls, which can also reset other site settings.

## Find a show by title, year or genre

Press **/** in the gallery header and start typing. Matching posters appear as you type. Press **Enter** for the full [anime search](https://myanimelist.net/anime.php), or choose **Anime search & filters** to browse without a title. In an anime list, **/** still filters the list locally. Choose **Search MAL** there to carry the title into the catalog.

![Fate search results with action and score filters](docs/search.jpg)

Combine a genre, start year, minimum MAL score and format. **Show more** keeps your filters. The counter shows loaded matches, with **+** when another page is available. With no filters or title, search shows highly rated titles. A show can finish after the selected year. Missing dates may exclude it from year results. [See poster suggestions](docs/suggestions.jpg)

## MAL Classic

Prefer the old blue and white layout? Open **Customize → Theme Workshop → MAL Classic → Apply**. On a list, open the sliders first. Your current theme stays in place until you apply a new one.

![MAL Classic with large posters and sample progress](docs/classic-posters.jpg)

- Large posters are the default. See episode progress and the MAL average below each cover. Hover for details, linger for the glass effect or add a favorite to see the gold frame. Motion settings still apply.
- Choose **List view** for [compact rows](docs/classic.jpg) with both scores side by side. **Posters** brings the covers back. Your browser remembers this choice.
- Select **Anime title**, **Score** (list owner) or **MAL** (community) to sort in either view. A dash means there’s no score.
- Profiles, search, anime pages, the homepage and forums keep classic navigation and section headings. Quick previews, favorites, comparisons and the focus dial are still available.
- Share a Classic code with someone using version 3.2 or later. Older themes and codes still work.

[Preview a card](docs/classic-hover.jpg) · [See an anime page](docs/classic-anime.jpg)

## Theme Workshop

Open **Customize → Theme Workshop** or use the sliders on an anime list. Nine original designs ship with the gallery. The covers in each thumbnail come from the page you have open.

![The nine Workshop themes](docs/workshop.jpg)

**Preview** shows the design on the current page. **Back** or **Esc** returns to the gallery. **Apply** keeps the look. Open the Workshop again for **Undo theme**. **Remix** opens an editable copy. Use the heart to like a design locally or **Save** to keep it in your collection.

| Ashen Crown · gold engraving and drifting embers | Sakura Dreams · petals and a soft asymmetric frame |
| --- | --- |
| ![Ashen Crown](docs/crown.jpg) | ![Sakura Dreams](docs/sakura.jpg) |
| **Neo Tokyo** · neon skyline, clipped corners and rain | **Frostbound** · mountains, cut glass and snow |
| ![Neo Tokyo](docs/tokyo.jpg) | ![Frostbound](docs/frost.jpg) |
| **Eclipse** · red moon and arched posters | **Grimoire** · seals, sepia and book spines |
| ![Eclipse](docs/eclipse.jpg) | ![Grimoire](docs/grimoire.jpg) |
| **Monochrome** · manga speed lines and ink | **Deep Ocean** · light shafts and bubbles |
| ![Monochrome](docs/manga.jpg) | ![Deep Ocean](docs/ocean.jpg) |

### Create a look

In **Theme studio**, use **Pick element** to select a poster, heading, rating or backdrop on the page. It opens the corresponding controls. The style is shared across the gallery. Choose an illustration or a MAL anime poster for the background, tune the particle effects, shape the frames, style the favorite reveal, adjust type and glass, or set the score threshold. Your motion preferences take priority. Some effects, including glass fracture and favorite rituals, are specific to anime lists.

![Scene controls and background posters](docs/studio.jpg)

### Share a theme with a friend

[See the theme code panel](docs/codes.jpg)

1. Open **Theme Workshop → Theme codes**. Select **Copy code** to share your current look. For a different design, choose **Remix** on its thumbnail first.
2. Send the entire `MPG1-` or `MPG2-` code in a message. The code includes the theme settings and any custom font names or cover URL. Check those before sharing.
3. Paste the code into **Theme codes** to see it on your own MAL page. Choose **Apply** to keep it, or give it a name and **Save** it for later.

The nine themes are bundled. Likes, collections and named designs stay in your browser. Keep a copy of your codes before clearing site data. There’s no Workshop account or public store.

## Make it yours

Open **Customize → Theme studio**, or use the sliders on an anime list. Start with Ember, Tide, Sakura or Graphite. Pick separate colors for the background, glow, panels, fields, text, titles, details, borders, buttons, links, scores, favorites, progress and runes. Changes preview immediately. **Apply** saves them on this device. **Esc** discards the preview.

Open **My themes & codes** to save a named design in this browser. Select a saved palette to preview it. **Copy code** shares the current preview, including all 14 colors and the font family. It leaves out the theme name and account data. Paste an `MPG1-` or `MPG2-` code to preview the colors and see the font name, then **Apply** to load the font and use the theme. **Esc** cancels the preview. Saving a named copy is independent of applying it.

[See the original palette and code controls](docs/theme.jpg)

Enter a Google Fonts family name in any letter case. The gallery matches names against a bundled list, so typing a font name stays local. **Apply** loads the selected family. Clear the field and apply to use the system font. Some fonts have limited character or weight support.

## Peek at a show wherever you find it

Hover an anime poster on a list, a profile, the home page, [Season](https://myanimelist.net/anime/season), the charts or a related series. Try a cover in MAL search too. A single preview follows the active poster. Move away or press **Esc** to close it.

![Quick view on a season poster](docs/season.gif)

- **Synopsis & more** fetches missing details from MAL on demand. The preview reuses them for that title until you leave the page. Hovering alone reads the page you already have.
- **My list** edits your own entry when the gallery recognizes your account. The heart saves a local favorite. On list posters the progress bar belongs to the named list owner.
- Open **Reviews**, **Discuss** or **Trailer** when available. With the keyboard, focus a poster and use **Alt + ↓** to enter the panel. On touch, tap **•••** on a catalog card or hold a regular poster link briefly. Swipeable carousels keep their drag gestures.

[Full-size season preview](docs/season.jpg) · [Video](https://github.com/Dogup/MAL-Poster-Gallery/releases/download/v2.3.0/Season-preview.mp4)

## Vote in a discussion or start one

Open an [episode discussion](https://myanimelist.net/forum/?topicid=504255). **View results** shows the distribution without voting. Go back to the options, choose one and press **Cast vote** when signed in. If a vote cannot be confirmed, check the thread before trying again.

![An episode poll with percentages and vote counts above the conversation](docs/poll.jpg)

Choose **New topic** from an anime’s discussion tab or a board that offers the editor. The themed panel loads MAL’s own form, including any poll controls MAL offers. MAL decides who can post and handles publication. Unsubmitted title and message text stay in this tab until navigation or reload. [Poll options](docs/vote.jpg)

## Reply or write a review

In a supported MAL forum timeline, choose **Post a reply**, **Reply** or **Quote**. Quotes use a plain-text excerpt without nested quotes or hidden spoilers. You can remove the excerpt, format the message and preview basic BBCode. Closing the editor keeps unsent text in this tab until you leave or refresh the page.

![Reply with a removable quotation and a separate draft](docs/quote.jpg)

Choose **Post reply** to publish your reply. The gallery rechecks the account, topic and reply target first. If MAL does not confirm the result, check the topic before trying again. The gallery never resends a message on its own.

From an anime or its reviews tab, choose **Write a review**. MAL’s own review form opens inside a themed panel so its rating, spoiler, eligibility and publishing rules still apply. Sign in first. If MAL blocks embedding or does not provide the editor, follow the link to MAL.

## Update your list without leaving the anime

Open an anime while signed in and choose your list status or **Add to list**. On your own poster grid, use the pencil. Change your status, enter an episode count or tap **+**, and pick a score from 1 to 10. **Clear** removes your score. Reached the final episode? Choose **Mark completed** to change the status too.

![Changing the episode count and score in the gallery](docs/editor.gif)

Only **Save to MAL** or **Add to my list** sends an update. **Esc** cancels before saving. The editor checks the signed-in account and entry again before submitting and reads the entry back. If the result is uncertain, reopen the editor to check it. Other open tabs and the original MAL view may need a refresh. The heart still saves a local favorite.

[Editor screenshot](docs/editor.jpg) · [Video](https://github.com/Dogup/MAL-Poster-Gallery/releases/download/v2.2.0/Editor-preview.mp4)

## Read the conversation

Open **Forums** or **Reviews** from the header. From an anime, go straight to its own discussions or filter reviews by verdict. The colored bar counts only reviews on the current page. Use **Customize** to adjust reading size.

![Review filters and scores for one anime](docs/reviews.jpg)

Choose **Discuss** beside an episode to open its thread when MAL provides one. Find a post on the current page, open tagged spoilers individually and follow the page links. Unmarked spoilers may still appear. Use **Original page** for unsupported boards, attachments and full formatting.

![An episode thread with a closed spoiler](docs/discussion.jpg)

The editor and reading previews use sample account details and example text. Navigation was tested on public MAL pages. List changes, forum posts and review submissions were tested with simulated responses only.

## From poster to cast

Open [Hunter x Hunter (2011)](https://myanimelist.net/anime/11061) to try the new anime view. Hover a portrait to see who voices the character, then choose it to jump to the cast. **Full cast & dubs** lets you switch language and search by name. Choose **All languages** to include characters with no voice actor listed.

![The cast panels expand on hover, followed by voice actors and similar anime](docs/anime.gif)

- **Watch trailer** opens a player on the page. Use **More trailers** for other promos or open the video on YouTube. Closing the player stops playback.
- **Similar** shows recommendations from MAL members. The die picks one without opening a new page. **Related** separates sequels, other versions and adaptations from recommendations.
- **Browse episodes** keeps titles hidden until you choose **Reveal titles**. The episode number opens the original MAL episode page.
- Choose the heart to save a local favorite. Use the list editor to change your MAL entry.
- Choose **Customize** to move or hide sections, change poster size, switch off effects or start on the original page. **Esc** closes the player or menus before returning to MAL.

![Anime overview showing the poster, score, synopsis, trailer control and cast](docs/anime.jpg)

### Where have I heard that voice?

Open a character to browse their anime appearances and voice actors. Follow a voice actor to explore their other roles. When MAL provides the referring character, select the matching roles beside the actor’s name to narrow the filmography. For example, Mariya Ise voices Killua in the 2011 series and two movies.

![A character page with voice actors and appearances](docs/character.jpg)

![The voice actor page filtered to three Killua roles](docs/roles.jpg)

### Explore the charts

Choose **Season** or **Top anime** in the header. Filter the current page by title and format, or by genre on seasonal lists. Rankings keep MAL’s order and numbers. Switch seasons and follow the page links for more results. [Watch the anime view in motion](https://github.com/Dogup/MAL-Poster-Gallery/releases/download/v2.1.0/Anime-preview.mp4).

![MAL rankings displayed as a poster grid](docs/charts.jpg)

## Make MAL home yours

Open [MyAnimeList](https://myanimelist.net/) to browse seasonal anime, rankings, episode updates, recommendations and news. The homepage follows the sections MAL supplies. Examples below use demo accounts and sample lists.

![Wide showcase with a next episode, a pick from Plan to Watch and seasonal covers](docs/home.jpg)

- Choose **Wide**, **Compact** or **Reel** in **Customize**. Drag the posters, choose a neighbor or use the arrow buttons. Pick a category to change the selection.
- Move a section up or down, hide it, resize covers, or turn the floating runes and motion effects on or off. Discussions and the local favorites shelf start hidden. **Reset layout** restores the defaults for that page.
- With a signed-in account, **What to watch tonight** uses your watchlist. Choose a show in progress, a series with one to three episodes left, a planned film, or a planned series of up to 13 episodes. Only groups with candidates appear. The die cycles through the pool before repeating. Genres you often rate 8 or higher get extra weight.
- Press **/** to see matching posters. Submit to search MAL, or choose **MAL username** to open a profile. On small screens the menu beside the mask holds navigation shortcuts.

![Switch from the wide showcase to the poster reel, select a title and save it locally](docs/home.gif)

Use **Original home** for native widgets and account controls. Turn off **Open poster home by default** to start in the regular MAL layout. [Watch the home preview in full resolution](https://github.com/Dogup/MAL-Poster-Gallery/releases/download/v2.1.0/Home-preview.mp4).

## Browse an anime list

![Watch progress fills, then the cover cracks beneath the pointer, separates into shards and comes back together.](docs/hover.gif)

Move across a cover to catch the light. Hold still for a little over a second and the glass cracks under your pointer. The cover gives a small shake, splits along the cracks and pulls itself back together, a few pieces at a time. The pieces return in a different order each time. It plays once per visit to a poster. Move off the cover to stop it or come back to play it again. [Watch the full gallery in motion (MP4)](https://github.com/Dogup/MAL-Poster-Gallery/releases/download/v2.1.0/Hover-preview.mp4)

**Prefer just the reflection?** Turn off **Glass shatter on hover** in the sliders menu. You can also turn off **Background motion** separately. If your system requests reduced motion, choose **Enable gallery effects** to opt in for this gallery.

![Gallery of ten anime covers. Hovering over Aldnoah.Zero shows a MAL score of 7.38, the viewer’s 9/10 and progress of 8 out of 12 episodes.](docs/gallery.jpg)

Want to see which shows a friend liked more than the MAL average? Open **Sort and filter** and choose **List owner’s score**. Hover over a poster to compare the scores, or press **Tab** to browse with the keyboard. Click a cover to open its anime page in a new tab.

## Compare right on a profile

Visit a friend’s profile. If MAL identifies you in its account menu, you’ll see **Taste match** without opening either list. Otherwise, enter your MAL username. The extension never asks for your password. Turn off **Compare profiles automatically** in **Customize** to start comparisons manually.

![Two demo accounts with five shared favorites and five of seven ratings within one point](docs/profile.jpg)

Select **Both watched**, **Score gaps**, **Both loved**, **New to you** or **Both planned**. Shared plans are titles neither person has started. On the demo profile, five of seven common ratings are within one point, so the match is 71%. Below five shared ratings the percentage stays blank.

**Shared favorites** compares the selections shown on both MAL profiles, including anime, manga, characters, people and studios when available. The heart button saves a separate, local collection. A private list can block the score comparison while shared profile favorites still work.

Choose a genre or a rating in **Anime taste** to see the actual shows behind it. Anime and manga stats, recent updates, the About excerpt, friends, badges and community links depend on what MAL displays. Select a watch status to jump to that part of the list.

![Interactive genre counts, score distribution and community sections](docs/taste.jpg)

**Original profile** or **Esc** returns to custom bios, messages and account controls. The corner button reopens the gallery. Profile subpages and links with a query or anchor keep the original view.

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

Tap the heart on a poster or below the reel. Once saved, the poster slowly burns away. A circle of runes brings it back from the center. Gold lines meet along the edges as seven faint runes drift up the cover. Remove the heart and the frame breaks into tiny gold flakes as the runes fade. The heart and counter change immediately. **Undo** brings the poster back. **Favorite transitions** controls both effects. **Background motion** controls the drifting marks. Reduced motion disables the reveal and momentum by default.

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

Choose **one** installation. After installing or updating, refresh your [MyAnimeList](https://myanimelist.net/) tabs. Open **Customize** or the list’s sliders menu to check the running version, **3.4.1**.

### Automatic updates from GitHub

A userscript manager is a browser extension that installs and updates small scripts for specific websites. Choose one manager for the script version. The extension ZIP works on its own.

1. If you use the ZIP, go to **Sort and filter → Favorites backup → Save file** before disabling the extension. Keep the file private.
2. Install a userscript manager such as [Violentmonkey for Firefox](https://addons.mozilla.org/firefox/addon/violentmonkey/) or [Tampermonkey](https://www.tampermonkey.net/).
3. **[Install MAL Poster Gallery](https://raw.githubusercontent.com/Dogup/MAL-Poster-Gallery/main/MAL-Poster-Gallery.user.js)** and confirm in the manager. If the browser shows text, use the manager’s option to install from that URL.
4. Leave automatic updates on. Your manager checks the version on GitHub and downloads new versions on its own schedule. To check now, use the script manager’s update command and refresh the list. Restarting the browser does not guarantee an immediate check. If you’re switching from the ZIP, refresh the list and choose **Restore file** to bring your favorites over.

This version stores favorites in MAL site storage and has no toolbar shortcut. Clearing site data can erase them. Back up your shelf before you clear it.

### Extension ZIP with profile shortcut

The ZIP needs manual updates. Reloading the unpacked extension only reads the files in the selected folder. Back up your favorites first. On Brave or Chrome, extract the new ZIP over the same folder and click **Reload** on the extension. On Firefox, load the new ZIP as a temporary add-on. Refresh every open list afterward. If a favorite fails to save just after an extension update, select **Reload list** or refresh the page, then click the heart again. Keep your existing installation and data.

**Your MAL profile** — Click the mask icon in your browser’s extensions menu or pin it to your toolbar. It opens your own MAL profile in a new tab, even when you’re browsing another person’s list. If you’re signed out, MAL asks you to sign in. This shortcut is available in the browser extension only.

#### Brave, Chrome and Chromium

1. [Download MAL-Poster-Gallery.zip](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery.zip) and extract it into a folder you’ll keep.
2. Open `brave://extensions` or `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.

#### Firefox

1. [Download MAL-Poster-Gallery-Firefox.zip](https://github.com/Dogup/MAL-Poster-Gallery/releases/latest/download/MAL-Poster-Gallery-Firefox.zip) and leave it zipped.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and choose the ZIP.

This build is unsigned. Firefox removes the temporary installation when it restarts. Temporary extension data may be cleared when the add-on is removed. Save a favorites backup before you restart.

For local builds, run `python package.py` in the project folder. It writes both ZIPs to the parent folder. The source manifest targets Chromium. Firefox needs the Firefox ZIP for the profile shortcut.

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
| Edit or update your list | Click the pencil on your own poster or the list button on an anime page. |
| Close a panel or leave focus view | Press **Esc**. |

English is the default. Titles use the English name when available, with the original name searchable too. The gallery starts with MAL score unless you have an active custom order. Choose **List order** to follow the order returned by MAL. Links to a specific watch status open with that status selected. Other MAL filters are not imported.

## Privacy and compatibility

[Suggestions & requests](https://forms.gle/kfT164peFMyXTfeh8) opens Google Forms in a separate tab from **Customize** or the list’s settings menu. The gallery doesn’t prefill your MAL details or send feedback automatically. Please leave out passwords and private account information.

The gallery runs on the MAL homepage, profile roots, anime lists, anime titles, seasons, top anime, characters, supported voice actor pages, forums and anime reviews. On other MAL paths, the script can attach a preview to recognizable anime image links while leaving the original layout in place. It skips login and account forms. It loads images from MAL’s CDN. The toolbar shortcut opens a dedicated MAL URL and follows the account link in the site header. No cookie permission is needed.

The gallery reads MAL’s existing page and uses structured metadata when available. It requests the additional cast, episode or video page only when you ask. Playing a trailer embeds YouTube’s privacy-enhanced player, which connects to YouTube. No player is loaded before that. The gallery may keep a scroll position and numeric filter indexes in the current history entry. Local list filters are not written there. Anime suggestions send the title to MAL as you type. Full searches send the query and filters to MAL and put them in the page URL. Choosing a Google font requests its stylesheet and font files from Google Fonts on application and future gallery visits. No gallery font requests go to Google while using the system font. See [Google Fonts privacy](https://developers.google.com/fonts/faq/privacy).

Unexpected pages, unsupported subpages, login screens and forms stay in the original layout. Some sections may be unavailable if MAL changes its markup. Use **Original page** for full biographies, advanced edits, moderation and other site features.

Home and profile pages use MAL’s account menu to identify the signed-in user. **Use my MAL watchlist** lets home and your own profile read your anime list. Automatic comparison on another profile requests both lists and your MAL profile for shared favorites. You can turn these features off independently. On an anime list, the extra lookup runs when you choose **Compare**. Gallery data requests stay on MAL and use your existing access. Lists load in pages and comparisons run in memory. Missing or incomplete data does not produce a match percentage.

Favorites belong to the browser profile, across lists and MAL logins. The extension saves anime metadata and the time you added each favorite in local extension storage. It does not save the list owner’s identity, score or watch progress. The userscript instead stores favorites in the site’s local storage, which is accessible to scripts on that origin. Both versions keep language, layout, motion and automatic loading preferences in site storage. Similarity matching runs on the loaded list without an extra service. Use a backup file to move favorites manually between the two versions. There is no separate backend, analytics or cloud sync.

When you arrange posters, the gallery saves the ordered anime IDs and whether the order is active. It uses a hash of the list username as the local key. The extension uses extension storage and the userscript uses MAL site storage. These arrangements are local and are separate from the favorites backup.

Forum drafts stay in page memory. A confirmed forum reply sends your message, topic and reply identifiers, reply count and MAL’s anti-forgery token to MAL. The review and topic panels use same-origin MAL frames with their own forms. Voting sends the option ID and anti-forgery token to MAL after checking the current account, thread and available options. Public pages were tested live. Publishing and voting were tested with simulated accounts and responses. Posting may make your content public.

When you confirm a list edit, the gallery sends the anime ID, status, watched episode count, score and MAL’s anti-forgery token directly to MAL using your current session. It does not store the token or request a password. A failed confirmation never triggers an automatic repeat write. The editor uses MAL’s web controls and may stop working if they change. It does not grant extra access to private lists. Manga lists are outside its scope. If an entry is unreadable or a page fails to load, the gallery shows a warning. If a custom layout causes trouble, [open an issue](https://github.com/Dogup/MAL-Poster-Gallery/issues) with your browser, list style and steps to reproduce. Please leave out personal account details.

## Development

The extension uses the same gallery code as the userscript, plus an early loading screen, toolbar handler and profile shortcut. There’s no build step. To run the offline tests, install Node.js and `playwright-core`, set `CHROME_PATH` to a Chrome for Testing executable and run `node test/galeri.cjs`, `node test/portal.cjs`, `node test/anime.cjs`, `node test/community.cjs`, `node test/writing.cjs`, `node test/discovery.cjs`, `node test/search.cjs`, `node test/themes.cjs`, `node test/workshop.cjs`, `node test/intro.cjs` and `node test/home.cjs`. Tests use synthetic lists in a temporary profile. For each release, match the manifest version, the displayed version and the userscript version. Copy the userscript header into `MAL-Poster-Gallery.meta.js` before testing.

MAL Poster Gallery is an independent project unaffiliated with MyAnimeList.
