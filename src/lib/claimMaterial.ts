import type { FreeMaterial, MaterialContent } from "../data/freeMaterials";

// The one place where "getting" a free material happens. Today materials are public, so this just hands
// the content back. When an email form (see `saveLead` in ./leads) or a private Supabase Storage file with a
// signed URL is added, it plugs in HERE — the pages and the data file stay as they are.
export async function claimMaterial(material: FreeMaterial): Promise<MaterialContent> {
  return material.content;
}
