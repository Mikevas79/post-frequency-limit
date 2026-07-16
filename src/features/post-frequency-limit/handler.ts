import { reddit } from '@devvit/web/server';
import type { OnPostSubmitRequest } from '@devvit/web/shared';

import { getPostFrequencySettings } from './settings.js';
import {
  getRecentPostCount,
  markPostProcessed,
  recordPost,
  removeExpiredPosts,
  wasPostProcessed,
} from './storage.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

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

  const config = await getPostFrequencySettings();

  if (!config.enabled) {
    console.log('Post frequency feature is disabled.');
    await markPostProcessed(postId);
    return;
  }

  const post = await reddit.getPostById(postId);

  if (config.exemptModerators) {
    const moderators = await reddit
      .getModerators({
        subredditName: post.subredditName,
      })
      .all();

    const authorIsModerator = moderators.some(
      (moderator) =>
        moderator.username.toLowerCase() === authorName.toLowerCase()
    );

    if (authorIsModerator) {
      console.log(
        `Ignored ${postId}: u/${authorName} is a moderator.`
      );

      await markPostProcessed(postId);
      return;
    }
  }

  const timestampMs =
    typeof input.post?.createdAt === 'number'
      ? input.post.createdAt
      : Date.now();

  const cutoff =
    timestampMs - config.windowDays * MILLISECONDS_PER_DAY;

  await removeExpiredPosts(
    subredditId,
    authorId,
    cutoff
  );

  const recentPostCount = await getRecentPostCount(
    subredditId,
    authorId
  );

  const violation =
    recentPostCount >= config.maximumPosts;

  if (violation) {
    const reason =
      `Post frequency limit: u/${authorName} submitted more than ` +
      `${config.maximumPosts} post(s) within ${config.windowDays} days.`;

    if (
      config.action === 'report' ||
      config.action === 'report-remove'
    ) {
      await reddit.report(post, { reason });
    }

    if (
      config.action === 'remove' ||
      config.action === 'report-remove'
    ) {
      await post.remove();

      if (config.removalCommentEnabled) {
        const comment = await reddit.submitComment({
          id: postId,
          text:
            `${config.removalComment}\n\n` +
            `Current limit: ${config.maximumPosts} post(s) every ` +
            `${config.windowDays} days.`,
        });

        await comment.distinguish(true);
      }
    }

    console.log(
      `Violation ${postId}: u/${authorName}; action=${config.action}; ` +
      `limit=${config.maximumPosts}/${config.windowDays} days.`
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
    timestampMs
  );

  await markPostProcessed(postId);
}
