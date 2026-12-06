// Official Counter-Strike news from Steam's public feed. It is free and needs no key.

const NEWS_URL =
  "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=730&feeds=steam_community_announcements&count=";

// Ask Steam for news at most once every 30 minutes.
const REFRESH_SECONDS = 30 * 60;

// Wait at most this long, so a slow Steam does not hold up the Home page.
const TIMEOUT_MS = 4000;

// The longest preview text under a title.
const PREVIEW_LENGTH = 140;

// Turn a story's raw Steam markup into a short line of plain text.
function previewText(contents) {
  let text = contents;
  text = text.replace(/\{STEAM_CLAN_IMAGE\}\S*/g, " ");
  text = text.replace(/\\\[[^\]]*\]/g, " ");     // section names, such as \[ MAPS ]
  text = text.replace(/\[[^\]]*\]/g, " ");        // formatting tags, such as [p]
  text = text.replace(/<[^>]*>/g, " ");           // HTML tags
  text = text.replace(/\\/g, " ");
  text = text.replace(/&quot;/g, '"');
  text = text.replace(/&amp;/g, "&");
  text = text.replace(/\s+/g, " ").trim();

  if (text.length > PREVIEW_LENGTH) {
    return text.slice(0, PREVIEW_LENGTH).trim() + "…";
  }
  return text;
}

// Get the latest official stories, newest first. Returns an empty list if Steam does not answer.
export async function getNews(count) {
  try {
    const response = await fetch(NEWS_URL + count, {
      next: { revalidate: REFRESH_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      return [];
    }

    const answer = await response.json();
    const stories = [];
    for (const story of answer.appnews.newsitems) {
      stories.push({
        id: story.gid,
        title: story.title,
        url: story.url,
        preview: previewText(story.contents),
        date: new Date(story.date * 1000),
      });
    }
    return stories;
  } catch (error) {
    return [];
  }
}
