import { getCollection, getEntry } from 'astro:content';

/** Typed, pre-sorted access to every collection. Pages and BaseLayout use these, never raw getCollection. */

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

export async function getProfile() {
  const entry = await getEntry('profile', 'me');
  if (!entry) throw new Error('src/content/profile.yaml must have an entry with id "me"');
  return entry.data;
}

export async function getBrand() {
  const entry = await getEntry('brand', 'aquilox');
  if (!entry) throw new Error('src/content/brand.yaml must have an entry with id "aquilox"');
  return entry.data;
}

export async function getProjects() {
  const all = (await getCollection('projects')).map((e) => e.data).sort(byOrder);
  return {
    flagship: all.filter((p) => p.tier === 'flagship'),
    showcase: all.filter((p) => p.tier === 'showcase'),
    compact: all.filter((p) => p.tier === 'compact'),
  };
}
