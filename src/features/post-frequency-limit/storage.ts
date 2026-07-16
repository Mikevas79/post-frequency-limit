import { redis } from '@devvit/web/server';

const SECONDS_PER_DAY = 24 * 60 * 60;
const HISTORY_TTL_SECONDS = 15 * SECONDS_PER_DAY;
const PROCESSED_TTL_SECONDS = 15 * SECONDS_PER_DAY;

function historyKey(subredditId: string, authorId: string): string {
  return `post-frequency:history:${subredditId}:${authorId}`;
}

function processedKey(postId: string): string {
  return `post-frequency:processed:${postId}`;
}

export async function wasPostProcessed(postId: string): Promise<boolean> {
  const result = await redis.get(processedKey(postId));
  return result === '1';
}

export async function markPostProcessed(postId: string): Promise<void> {
  const key = processedKey(postId);

  await redis.set(key, '1');
  await redis.expire(key, PROCESSED_TTL_SECONDS);
}

export async function removeExpiredPosts(
  subredditId: string,
  authorId: string,
  cutoffTimestampMs: number
): Promise<void> {
  await redis.zRemRangeByScore(
    historyKey(subredditId, authorId),
    0,
    cutoffTimestampMs
  );
}

export async function getRecentPostCount(
  subredditId: string,
  authorId: string
): Promise<number> {
  return await redis.zCard(historyKey(subredditId, authorId));
}

export async function recordPost(
  subredditId: string,
  authorId: string,
  postId: string,
  timestampMs: number
): Promise<void> {
  const key = historyKey(subredditId, authorId);

  await redis.zAdd(key, {
    member: postId,
    score: timestampMs,
  });

  await redis.expire(key, HISTORY_TTL_SECONDS);
}
