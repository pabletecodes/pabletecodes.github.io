import { readFile, writeFile } from 'node:fs/promises';
import { XMLParser } from 'fast-xml-parser';

export interface Post {
  title: string;
  url: string;
  date: Date;
  description: string;
}

// Last posts that loaded, committed to the repo. Substack answers 403 to
// GitHub Actions, so the deploy build reads this file instead. A local build
// (npm run dev / build) refreshes it: commit it after publishing a post.
// Relative to the project root: this module is bundled before it runs.
const snapshot = 'src/data/posts.json';

// Runs at build time. A failing feed should not break the deploy,
// so errors fall back to the snapshot, or an empty list if there is none.
export async function getLatestPosts(feedUrl: string, count: number): Promise<Post[]> {
  if (!feedUrl) return [];
  try {
    const res = await fetch(feedUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const parsed = new XMLParser().parse(xml);
    const raw = parsed?.rss?.channel?.item ?? [];
    const entries = Array.isArray(raw) ? raw : [raw];
    const posts = entries.slice(0, count).map((item) => ({
      title: String(item.title),
      url: String(item.link),
      date: new Date(item.pubDate),
      description: String(item.description ?? ''),
    }));
    await writeFile(snapshot, JSON.stringify(posts, null, 2) + '\n');
    return posts;
  } catch (err) {
    console.warn(`[substack] Could not load ${feedUrl}: ${(err as Error).message}. Using src/data/posts.json.`);
    try {
      const posts: Post[] = JSON.parse(await readFile(snapshot, 'utf8'));
      return posts.slice(0, count).map((post) => ({ ...post, date: new Date(post.date) }));
    } catch {
      return [];
    }
  }
}
