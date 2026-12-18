import type { APIRoute } from "astro";
import { getCatalog } from "../lib/catalog";

export const GET: APIRoute = async () => {
  const catalog = await getCatalog();
  return new Response(`${JSON.stringify(catalog, null, 2)}\n`, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
  });
};
