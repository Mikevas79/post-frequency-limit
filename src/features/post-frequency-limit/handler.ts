import { reddit } from '@devvit/web/server';
import type { OnPostSubmitRequest } from '@devvit/web/shared';

import {
  getRecentPostCount,
  markPostProcessed,
  recordPost,
  removeExpiredPosts,
  wasPostProcessed,
} from './storage.js';

const WINDOW_DAYS = 14;
const MAX_POSTS = 1;

const WINDOW_MILLISECONDS =
  WINDOW_DAYS * 24 * 60 * 60 * 1000;

export async function handlePostFrequencyLimit(
  input: OnPostSubmitRequest
): Promise<void> {
  const postId = input.post?.id;
  const subredditId = input.post?.subredditId;
  const authorId = input.author?.id;
  const authorName = input.author?.name;

  if (!postId || !subredditId || !authorId || !authorName) {
    console.log(
      'Post frequency check ignored: incomplete event payload.'
    );
    return;
  }

  if (authorName === '[deleted]') {
    return;
  }

  if (await wasPostProcessed(postId)) {
    console.log(`Post ${postId} was already processed.`);
    return;
  }

  const now = Date.now();
  const cutoff = now - WINDOW_MILLISECONDS;

  await removeExpiredPosts(
    subredditId,
    authorId,
    cutoff
  );

  const recentPostCount = await getRecentPostCount(
    subredditId,
    authorId
  );

  if (recentPostCount >= MAX_POSTS) {
    const post = await reddit.getPostById(postId);

    await reddit.report(post, {
      reason:
        `Post frequency limit: u/${authorName} has submitted more than ` +
        `${MAX_POSTS} post within ${WINDOW_DAYS} days.`,
    });

    console.log(
      `Reported ${postId}: u/${authorName} exceeded the ` +
      `${MAX_POSTS}-post/${WINDOW_DAYS}-day limit.`
    );
  } else {
    console.log(
      `Allowed ${postId}: u/${authorName} has ${recentPostCount} ` +
      `previous post(s) in the current window.`
    );
  }

  await recordPost(
    subredditId,
    authorId,
    postId,
    now
  );

  await markPostProcessed(postId);
}
