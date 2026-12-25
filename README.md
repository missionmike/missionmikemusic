# Mission Mike Music

Public catalog of music by Mission Mike, served as a static site at [music.missionmike.dev](https://music.missionmike.dev).

The site is built with [Astro](https://astro.build). Album files in [`src/content/albums`](src/content/albums) are rendered into HTML at build time. [`/catalog.json`](https://music.missionmike.dev/catalog.json) is generated from those files.

## Catalog

Each file in [`src/content/albums`](src/content/albums) is one release. A single is an album with one song. Releases are shown newest year first. Songs stay in the order you list them.

[`src/content/album.schema.json`](src/content/album.schema.json) is the JSON Schema for each album file. [`public/catalog.schema.json`](public/catalog.schema.json) is the schema for the published catalog. [`src/content.config.ts`](src/content.config.ts) checks each album file during `astro check` and `astro build`.

`src/data/site.ts` holds the artist name, person details, and site description used on the page and in Schema.org JSON-LD.

### Album

| Field        | Required | Description                                |
| ------------ | -------- | ------------------------------------------ |
| `order`      | yes      | Sort order when two releases share a year. |
| `title`      | yes      | Release name.                              |
| `year`       | yes      | Release year.                              |
| `songs`      | yes      | Tracks, in play order. At least one.       |
| `youtube`    | yes      | YouTube playlist URL, or `null`.           |
| `appleMusic` | yes      | Apple Music URL, or `null`.                |
| `spotify`    | yes      | Spotify URL, or `null`.                    |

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
  "order": 1,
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

## Audio files

Local MP3 and WAV files live in `audio/`, grouped by release folder. That folder is gitignored. `npm run sync:audio` uploads those files to the Cloudflare R2 bucket `missionmikemusic` through the R2 S3 API.

1. In the Cloudflare dashboard, open **R2 → Manage R2 API tokens**.
2. Create a token with **Object Read & Write** permission, scoped to the `missionmikemusic` bucket.
3. Copy `.env.example` to `.env` and fill in the account ID, access key ID, and secret access key.
4. Preview the upload, then sync:

```bash
npm run sync:audio -- --dry-run
npm run sync:audio
```

The script skips a remote object when its size already matches the local file. Pass `--force` to upload every file again. Pass `--delete` to remove bucket objects that are no longer in `audio/`.

The bucket is published at [https://audiocdn.missionmike.dev/](https://audiocdn.missionmike.dev/). Put each hosted file’s URL in the matching song’s `mp3` or `wav` field. Encode spaces and other reserved characters in the path.

## Add a release

1. Add the MP3, and the WAV if you want one available, under `audio/`, then run `npm run sync:audio`.
2. Add an album file under `src/content/albums`. Give it the next `order` value, or a lower value if it should appear before other releases from the same year.
3. Push to `main`. GitHub Actions builds and publishes the site.

## Preview locally

Use Node 22.23.4 or newer, or Node 24. This repository includes an `.nvmrc` for Node 24.

```bash
npm ci
npm run dev
```

Then visit the URL Astro prints, usually [http://localhost:4321](http://localhost:4321).

To preview the production build:

```bash
npm run build
npm run preview
```

Then visit [http://localhost:8787](http://localhost:8787).

## Checks

[`.github/workflows/lint.yml`](.github/workflows/lint.yml) runs ESLint, Prettier, and Astro check on pull requests into `main`, and again when commits land on `main`.

```bash
npm ci
npm run lint
npm run format:check
npm run check
```

`npm run format` rewrites files so they match Prettier.

## Hosting

Pushes to `main` build this project with [`.github/workflows/pages.yml`](.github/workflows/pages.yml). GitHub Pages serves the generated site at [music.missionmike.dev](https://music.missionmike.dev), including `catalog.json` and `catalog.schema.json`.

The custom domain is set in the repository’s Pages settings. DNS for the subdomain is one record:

| Name                    | Type    | Value                   |
| ----------------------- | ------- | ----------------------- |
| `music.missionmike.dev` | `CNAME` | `missionmike.github.io` |

To check the published catalog against the schema after a build:

```bash
npx astro build
npx ajv-cli validate -s public/catalog.schema.json -d dist/catalog.json --spec=draft2020
```

## Files

- `src/pages/` — catalog, license, and generated `catalog.json`
- `src/layouts/` — shared page shell
- `src/components/` — album, song, filter, and player pieces
- `src/scripts/catalog.ts` — tag filters, year timeline, and audio player
- `src/styles/global.css` — layout
- `src/content/albums/` — one JSON file per release
- `src/data/site.ts` — artist name, person details, and site description
- `src/lib/schema.ts` — Schema.org JSON-LD graph
- `public/` — favicon, font, schema, and custom domain
- `scripts/sync-audio-to-r2.mjs` — uploads `audio/` to the `missionmikemusic` R2 bucket
- `.github/workflows/pages.yml` — builds and publishes the site to GitHub Pages
- `.github/workflows/lint.yml` — runs ESLint, Prettier, and Astro check
