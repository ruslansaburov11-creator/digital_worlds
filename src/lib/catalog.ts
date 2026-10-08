// The price shown on a card comes from the SERVER catalogue (public, read-only) so it can never disagree with what is
// charged; the static price in data/products.ts is only the fallback while the answer is loading or unavailable.
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export type PriceMap = Record<string, number>;

let cache: PriceMap | null = null;
let inflight: Promise<PriceMap> | null = null;

export function loadServerPrices(): Promise<PriceMap> {
  if (cache) return Promise.resolve(cache);
  if (!supabase) return Promise.resolve({});
  inflight ??= Promise.resolve(supabase.from("products").select("slug,price").eq("active", true))
    .then(({ data }) => {
      const map: PriceMap = {};
      for (const row of (data ?? []) as Array<{ slug: string; price: number | string }>) map[row.slug] = Number(row.price);
      cache = map;
      return map;
    })
    .catch(() => ({}) as PriceMap);
  return inflight;
}

export function useServerPrices(): PriceMap {
  const [prices, setPrices] = useState<PriceMap>(cache ?? {});
  useEffect(() => {
    let alive = true;
    void loadServerPrices().then((m) => alive && setPrices(m));
    return () => { alive = false; };
  }, []);
  return prices;
}
