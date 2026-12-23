# Troubleshooting

## Themes are downloaded but do not play

1. In the user's profile, **Settings → Display**: turn on **Theme songs** (and **Theme videos**).
2. Open the anime page in KometaThemes and check that the songs show a solid **Song** button and
   appear under *Files in this folder*.
3. Run **Check again** on that anime: it also asks Jellyfin to register the files.

## "Jellyfin cannot write in …"

The user Jellyfin runs as needs write permission on the anime's folder, and a Docker volume must not
be mounted read-only (`:ro`). Nothing is downloaded until it can be saved.

## animethemes.moe is not answering

A note at the top of the page says so, with the reason and since when. Nothing is lost: the themes
you have keep playing, no file is touched, and the scheduled check starts again by itself when the
site is back. **Try again** in the note asks right away.

If the note says that KometaThemes *cannot read* animethemes.moe, the site answers but has changed:
look for an update in **Dashboard → Plugins → Catalog**. This is what happened to 2.1 and older
versions when the site's REST API was switched off; 2.2 reads the GraphQL API that replaced it.

## An anime says "Needs attention"

animethemes.moe has no entry for its IDs or title. Open it and use **Find a match**: search by the
Japanese or English title and pick the entry whose year and format match. Not every anime is on
animethemes.moe; for those, press **Add from YouTube** and paste a link. The anime then counts as ready.

KometaThemes retries such anime by itself after 1, 3, 7 and then every 30 days, and at once if
the anime's titles or IDs change in Jellyfin. **Try all again**, in the *Needs attention* filter,
does it now for all of them.

## A song is marked "yours" and is not downloaded

The folder already has a file of yours with the name KometaThemes would use. It is left alone and
counts as that song. Press the button to add the one from animethemes.moe next to it.

## A season plays the series themes

That season could not be matched with confidence: no entry of the franchise on animethemes.moe
premiered when the season did with the same number of episodes, or two entries fit equally well, or
its entry is not on animethemes.moe yet. The season tab says why. Use **Find a match** on that tab:
the entries of the same franchise are listed first.

A season without a premiere date in Jellyfin is matched by its episodes and its place in the
franchise only, which is often not enough. Refreshing the season's metadata in Jellyfin can help.

## AniList is down

Nothing to do. AniList only confirms sequels and episode counts: its last answers are kept, and the
other seasons are matched from animethemes.moe without it.

## The wrong anime was matched

Use **Change match** on the series, season or movie tab. The files of the old match are replaced at
once. **Use the automatic match** removes your choice again.

## The ♪ button is missing on item pages

- It needs the **File Transformation** plugin. Its 3.0.1 release only runs on Jellyfin 12.1 or newer.
- It shows only to administrators, and only on anime in the libraries KometaThemes manages.
- After installing File Transformation, restart Jellyfin and reload the web client (`Ctrl+Shift+R`).
- Without File Transformation, the same button can be added with the JavaScript Injector plugin by
  loading `../KometaThemes/ItemButton.js`.

## A YouTube import fails

YouTube changes often. If yt-dlp is installed it is used and usually keeps up; otherwise the bundled
extractor is updated with each KometaThemes release. Only videos up to 30 minutes and 512 MB are accepted.

## Where to look

- **Anime themes → Activity**: what happened, in plain words.
- Jellyfin's log (**Dashboard → Logs**): lines from `Jellyfin.Plugin.KometaThemes`.
