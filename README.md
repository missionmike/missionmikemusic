# Mission Mike Music

Public catalog of music by Mission Mike, served as a static site at [music.missionmike.dev](https://music.missionmike.dev).

The page reads [`catalog.json`](catalog.json) and lists each album with its tracks, download links, and pages on YouTube, Apple Music, and Spotify.

## Catalog

[`catalog.json`](catalog.json) is the catalog. [`catalog.schema.json`](catalog.schema.json) is the JSON Schema for that file. Editors that understand `$schema` will check the file as you edit it.

Each item in `albums` is one release. A single is an album with one song. Releases are shown newest year first. Songs stay in the order you list them.

### Album

| Field        | Required | Description                          |
| ------------ | -------- | ------------------------------------ |
| `title`      | yes      | Release name.                        |
| `year`       | yes      | Release year.                        |
| `songs`      | yes      | Tracks, in play order. At least one. |
| `youtube`    | yes      | YouTube playlist URL, or `null`.     |
| `appleMusic` | yes      | Apple Music URL, or `null`.          |
| `spotify`    | yes      | Spotify URL, or `null`.              |

`title` is part of the catalog so each release has a name on the page.

### Song

| Field        | Required | Description                                                                          |
| ------------ | -------- | ------------------------------------------------------------------------------------ |
| `title`      | yes      | Track title.                                                                         |
| `youtube`    | yes      | Direct YouTube video URL, or `null`.                                                 |
| `appleMusic` | yes      | Direct Apple Music track URL, or `null`.                                             |
| `spotify`    | yes      | Direct Spotify track URL, or `null`.                                                 |
| `mp3`        | yes      | Direct URL of a downloadable MP3, or `null` when the file is not hosted yet.         |
| `wav`        | no       | Direct URL of a WAV file. Omit the field, or set it to `null`, when there is no WAV. |
| `tags`       | yes      | List of strings. Use `[]` when a song has no tags.                                   |

Each track shows an icon for every one of those service links that is set.

Links may be absolute (`https://…`) or relative to the site (`/audio/song.mp3`). Tags are matched exactly, including case, and become filters on the page. Use one spelling per tag.

### Example

```json
{
  "title": "Example Release",
  "year": 2026,
  "youtube": "https://www.youtube.com/playlist?list=EXAMPLE",
  "appleMusic": "https://music.apple.com/album/example",
  "spotify": "https://open.spotify.com/album/example",
  "songs": [
    {
      "title": "First Song",
      "youtube": "https://www.youtube.com/watch?v=EXAMPLE",
      "appleMusic": "https://music.apple.com/album/example?i=1",
      "spotify": "https://open.spotify.com/track/example",
      "mp3": "https://cdn.example.com/first-song.mp3",
      "wav": "https://cdn.example.com/first-song.wav",
      "tags": ["vocal"]
    },
    {
      "title": "Second Song",
      "youtube": null,
      "appleMusic": null,
      "spotify": null,
      "mp3": "https://cdn.example.com/second-song.mp3",
      "tags": ["instrumental"]
    }
  ]
}
```

Set a streaming field to `null` when that release is not on the service:

```json
"youtube": null,
"appleMusic": null,
"spotify": "https://open.spotify.com/album/example"
```

## Add a release

1. Upload the MP3, and the WAV if you want one available, to a host that can serve a public file URL.
2. Append an album object to the `albums` array in `catalog.json`.
3. Push to `main`. GitHub Actions publishes the site.

## Preview locally

The page loads `catalog.json` with `fetch`, so open it through a local server:

```bash
python3 -m http.server 8080
```

Then visit [http://localhost:8080](http://localhost:8080).

## Checks

[`.github/workflows/lint.yml`](.github/workflows/lint.yml) runs ESLint and Prettier on pull requests into `main`, and again when commits land on `main`.

```bash
npm ci
npm run lint
npm run format:check
```

`npm run format` rewrites files so they match Prettier.

## Hosting

Pushes to `main` publish this directory with [`.github/workflows/pages.yml`](.github/workflows/pages.yml). GitHub Pages serves `index.html` for `/` and `catalog.json` as a file at [music.missionmike.dev](https://music.missionmike.dev).

The custom domain is set in the repository’s Pages settings. Actions ignores a `CNAME` file. DNS for the subdomain is one record:

| Name                    | Type    | Value                   |
| ----------------------- | ------- | ----------------------- |
| `music.missionmike.dev` | `CNAME` | `missionmike.github.io` |

To check the catalog against the schema:

```bash
npx ajv-cli validate -s catalog.schema.json -d catalog.json --spec=draft2020
```

## Files

- `index.html` — the page
- `styles.css` — layout
- `main.js` — loads and renders the catalog
- `catalog.json` — the releases
- `catalog.schema.json` — schema for the catalog
- `favicon.svg` — tab icon
- `.github/workflows/pages.yml` — publishes the site to GitHub Pages
- `.github/workflows/lint.yml` — runs ESLint and Prettier
