import { getCollection, type CollectionEntry } from "astro:content";
import { artist } from "../data/site";

export type AlbumEntry = CollectionEntry<"albums">;
export type Album = AlbumEntry["data"] & { id: string };
export type Song = Album["songs"][number];

export async function getAlbums(): Promise<Album[]> {
  const entries = await getCollection("albums");
  return entries
    .map((entry) => ({ id: entry.id, ...entry.data }))
    .sort((a, b) => b.year - a.year || a.order - b.order);
}

export async function getCatalog() {
  const albums = await getAlbums();
  return {
    $schema: "./catalog.schema.json",
    artist: artist.name,
    albums: albums.map((album) => ({
      title: album.title,
      year: album.year,
      youtube: album.youtube,
      appleMusic: album.appleMusic,
      spotify: album.spotify,
      songs: album.songs,
    })),
  };
}

export function catalogStats(albums: Album[]) {
  return {
    collections: albums.length,
    tracks: albums.reduce((total, album) => total + album.songs.length, 0),
  };
}
