import {
  PERSONAL_SITE_URL,
  SITE_URL,
  artist,
  person,
  website,
} from "../data/site";
import type { Album } from "./catalog";
import { uniqueTags } from "./slug";

export type JsonLdNode = Record<string, unknown>;

export type PageType =
  "WebPage" | "ProfilePage" | "CollectionPage" | "AboutPage";

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface PageGraphOptions {
  pathname: string;
  title: string;
  description: string;
  pageType?: PageType;
  aboutId?: string;
  mainEntityId?: string;
  extra?: JsonLdNode[];
}

export interface CatalogSection {
  album: Album;
  slug: string;
}

const PERSON_ID = `${PERSONAL_SITE_URL}/#person`;
const PERSON_IMAGE_ID = `${PERSONAL_SITE_URL}/#person-image`;
const WEBSITE_ID = `${SITE_URL}/#website`;
export const ARTIST_ID = `${SITE_URL}/#artist`;
export const CATALOG_ID = `${SITE_URL}/#catalog`;

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const normalized = path.startsWith("/") ? path : `/${path}`;

  if (normalized === "/" || normalized === "/index.html") {
    return `${SITE_URL}/`;
  }

  return `${SITE_URL}${normalized.replace(/\/+$/, "")}`;
}

export function pagePathname(pathname: string): string {
  const path = pathname.replace(/\/+$/, "") || "/";

  if (path === "/index.html") {
    return "/";
  }

  if (path === "/license") {
    return "/license.html";
  }

  return path;
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function compactUrls(urls: Array<string | null | undefined>): string[] {
  return urls.map((url) => url?.trim() || "").filter((url) => url.length > 0);
}

function personNode(): JsonLdNode {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: person.name,
    alternateName: [...person.alternateName],
    givenName: person.givenName,
    familyName: person.familyName,
    url: `${PERSONAL_SITE_URL}/`,
    image: { "@id": PERSON_IMAGE_ID },
    email: person.email,
    jobTitle: person.jobTitle,
    description: person.description,
    homeLocation: {
      "@type": "State",
      name: person.locationName,
      containedInPlace: {
        "@type": "Country",
        name: "United States",
      },
    },
    hasOccupation: person.occupations.map((name) => ({
      "@type": "Occupation",
      name,
    })),
    knowsAbout: [...person.knowsAbout],
    sameAs: [...person.sameAs],
  };
}

function personImageNode(): JsonLdNode {
  return {
    "@type": "ImageObject",
    "@id": PERSON_IMAGE_ID,
    url: person.imageUrl,
    contentUrl: person.imageUrl,
    caption: person.name,
  };
}

function websiteNode(): JsonLdNode {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: absoluteUrl("/"),
    name: website.name,
    alternateName: website.alternateName,
    description: website.description,
    inLanguage: "en-US",
    publisher: { "@id": PERSON_ID },
    author: { "@id": PERSON_ID },
    copyrightHolder: { "@id": PERSON_ID },
  };
}

export function breadcrumbsFor(
  pathname: string,
  pageTitle: string,
): BreadcrumbItem[] {
  const path = pagePathname(pathname);
  const crumbs: BreadcrumbItem[] = [{ name: "Catalog", path: "/" }];

  if (path === "/") {
    return crumbs;
  }

  if (path === "/license.html") {
    crumbs.push({ name: "License", path: "/license.html" });
    return crumbs;
  }

  crumbs.push({ name: pageTitle, path });
  return crumbs;
}

function breadcrumbNode(pageUrl: string, crumbs: BreadcrumbItem[]): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    "@id": `${pageUrl}#breadcrumb`,
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

function webpageNode(options: {
  pageUrl: string;
  title: string;
  description: string;
  pageType: PageType;
  includeBreadcrumb: boolean;
  aboutId?: string;
  mainEntityId?: string;
}): JsonLdNode {
  const node: JsonLdNode = {
    "@type": options.pageType,
    "@id": `${options.pageUrl}#webpage`,
    url: options.pageUrl,
    name: options.title,
    description: options.description,
    inLanguage: "en-US",
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": options.aboutId ?? PERSON_ID },
    publisher: { "@id": PERSON_ID },
  };

  if (options.includeBreadcrumb) {
    node.breadcrumb = { "@id": `${options.pageUrl}#breadcrumb` };
  }

  if (options.mainEntityId) {
    node.mainEntity = { "@id": options.mainEntityId };
  }

  if (options.pageType === "ProfilePage") {
    node.mainEntity = { "@id": PERSON_ID };
  }

  return node;
}

function recordingUrl(song: Album["songs"][number], albumUrl: string): string {
  return (
    compactUrls([
      song.youtube,
      song.appleMusic,
      song.spotify,
      song.mp3,
      song.wav,
    ])[0] || albumUrl
  );
}

function musicAlbumNode(album: Album, slug: string): JsonLdNode {
  const albumUrl = `${absoluteUrl("/")}#${slug}`;
  const sameAs = compactUrls([album.youtube, album.appleMusic, album.spotify]);
  const node: JsonLdNode = {
    "@type": "MusicAlbum",
    "@id": albumUrl,
    name: album.title,
    url: albumUrl,
    datePublished: String(album.year),
    numTracks: album.songs.length,
    albumReleaseType: "https://schema.org/AlbumRelease",
    byArtist: { "@id": ARTIST_ID },
    copyrightHolder: { "@id": PERSON_ID },
    track: album.songs.map((song, index) => {
      const recording: JsonLdNode = {
        "@type": "MusicRecording",
        "@id": `${albumUrl}-track-${index + 1}`,
        name: song.title,
        url: recordingUrl(song, albumUrl),
        byArtist: { "@id": ARTIST_ID },
        inAlbum: { "@id": albumUrl },
      };

      if (song.tags.length) {
        recording.genre = song.tags;
      }

      return recording;
    }),
  };

  if (sameAs.length) {
    node.sameAs = sameAs;
  }

  return node;
}

export function catalogJsonLd(sections: CatalogSection[]): JsonLdNode[] {
  const albums = sections.map(({ album, slug }) => musicAlbumNode(album, slug));
  const genres = uniqueTags(sections.map(({ album }) => album));

  const musicGroup: JsonLdNode = {
    "@type": "MusicGroup",
    "@id": ARTIST_ID,
    name: artist.name,
    alternateName: [...artist.alternateName],
    url: absoluteUrl("/"),
    sameAs: [...artist.sameAs],
    member: { "@id": PERSON_ID },
  };

  if (genres.length) {
    musicGroup.genre = genres;
  }

  return [
    musicGroup,
    {
      "@type": "ItemList",
      "@id": CATALOG_ID,
      name: `${artist.name} catalog`,
      numberOfItems: albums.length,
      itemListOrder: "https://schema.org/ItemListOrderDescending",
      itemListElement: albums.map((album, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: { "@id": album["@id"] },
      })),
    },
    ...albums,
  ];
}

export function buildPageGraph(options: PageGraphOptions): {
  "@context": string;
  "@graph": JsonLdNode[];
} {
  const pathname = pagePathname(options.pathname);
  const pageUrl = absoluteUrl(pathname);
  const pageType = options.pageType ?? "WebPage";
  const crumbs = breadcrumbsFor(pathname, options.title);
  const includeBreadcrumb = crumbs.length > 1;
  const graph: JsonLdNode[] = [
    personImageNode(),
    personNode(),
    websiteNode(),
    webpageNode({
      pageUrl,
      title: options.title,
      description: options.description,
      pageType,
      includeBreadcrumb,
      aboutId: options.aboutId,
      mainEntityId: options.mainEntityId,
    }),
  ];

  if (includeBreadcrumb) {
    graph.push(breadcrumbNode(pageUrl, crumbs));
  }

  if (options.extra?.length) {
    graph.push(...options.extra);
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
