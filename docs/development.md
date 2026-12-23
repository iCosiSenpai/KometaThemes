# Development and releases

## Layout

| Folder | What |
|---|---|
| `Jellyfin.Plugin.KometaThemes/AnimeThemes`, `AniList`, `Http` | Remote APIs: client, retries without Polly, shared request budgets. |
| `Resolving` | Matching: manual matches, external IDs, titles (`TitleMatcher`, pure), seasons against the franchise (`SeasonMatcher`, pure). |
| `Themes` | Which songs a folder should hold (`ThemeCatalog`, `ThemePlanner`, both pure), file names, the per-folder state file, the installer (download, ffmpeg, rename, prune). |
| `Library` | Managed libraries, folders of an item, the library summary, library events, Jellyfin refresh. |
| `Sync` | One-anime processing, the full check, problems with backoff, activity. |
| `Api` | The plugin's HTTP API and its DTOs. |
| `Web` | The page (`kometa.js`, `kometa.css`), the ♪ button (`item-button.js`), the File Transformation hook. |
| `Configuration` | Settings, migration from 1.x, the page shell. |

animethemes.moe is read through its GraphQL API, `https://graphql.animethemes.moe/`.
`AnimeThemesSchema.cs` holds the fields asked for and turns the answers into the models the rest of
the plugin uses; those keep the names of the old REST API, which are also the ones in caches and state
files. Two rules matter there:

- An answer with `errors` is a failure, even with data next to it. "Not found" removes files, so it
  must only ever come from a complete answer.
- Every outcome goes to `SourceHealth`. It is what the page shows, and what stops a check early.

The frontend is plain JavaScript without a build step. Jellyfin loads `kometa.js` as an ES module
through `data-controller="__plugin/KometaThemesJs"`. It reads Jellyfin 12's `--jf-palette-*` CSS
variables, so it follows the user's theme.

## Build and test

Requires the .NET SDK of `global.json` (10.0.405 or a later 10.0.4xx), Node 20 and ffmpeg (for the
installer tests). CI installs the same SDK: a different one has different analyzers, and they are errors.

```bash
dotnet build -c Release
dotnet test -c Release
npm ci && npx playwright install chromium
npm run test:browser          # page, ♪ button, axe WCAG 2.1 AA in Dark and Light
```

Build against a newer server API with `-p:JellyfinVersion=12.4.0`. Releases are always built
against 12.0.0, the oldest supported server.

`tests/browser/server.js` serves the page in a shell that imitates Jellyfin's dashboard, with a
mock API fed by real animethemes.moe data from `Jellyfin.Plugin.KometaThemes.Tests/Fixtures`.
Run it with `node tests/browser/server.js` and open `http://127.0.0.1:4173/web/host.html`.
`/__reset?down=1` puts the mock in an outage, `&needsUpdate=1` makes it one that needs an update, and
`/__reset?setup=1` starts from a new install.

`LiveSourceTests` ask the real animethemes.moe with the plugin's own client, and are skipped unless
`KT_LIVE=1` is set:

```bash
KT_LIVE=1 dotnet test -c Release --filter "Category=Live"
```

The `animethemes.moe` workflow runs them every Monday, and can be started by hand from the Actions tab.
When it fails, GitHub e-mails whoever last changed its schedule. GitHub pauses scheduled workflows
after 60 days without activity in the repository; it says so by e-mail, and the Actions tab turns
them back on.

The `graphql-*.json` fixtures are answers of the live API to the client's own queries. The other
fixtures were saved from the REST API: tests compare the two, so that a file on disk still refers to
the same theme.

## Releases

See `AGENTS.md`: version in `Directory.Build.props`, `configPage.html`, `kometa.js`,
`package.json`, `package-lock.json` and `build.yaml` (`python3 tools/check_versions.py` checks them,
and the target ABI); the zip holds `Jellyfin.Plugin.KometaThemes.dll`, `YoutubeExplode.dll` and
`meta.json`; every release goes to GitHub and to the catalog.
