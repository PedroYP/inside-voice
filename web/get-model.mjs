// Downloads the reduced network (98 MB) from the live app, so you don't have to build it.
import { mkdirSync, writeFileSync } from "node:fs";
const from = process.env.FROM ?? "https://inside-voice-8bm.pages.dev/model/", to = "public/model/";
const get = async (name) => {
  const r = await fetch(from + name);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const data = Buffer.from(await r.arrayBuffer());
  writeFileSync(to + name, data);
  console.log(name, data.length);
  return data;
};
mkdirSync(to, { recursive: true });
for (const part of JSON.parse(await get("manifest.json")).parts) await get(part);
