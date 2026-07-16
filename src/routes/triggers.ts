import { Hono } from 'hono';

import type {
  OnPostSubmitRequest,
  TriggerResponse,
} from '@devvit/web/shared';

import { handlePostFrequencyLimit } from '../features/post-frequency-limit/handler.js';

export const triggers = new Hono();

triggers.post('/on-post-submit', async (c) => {
  try {
    const input = await c.req.json<OnPostSubmitRequest>();

    await handlePostFrequencyLimit(input);

    return c.json<TriggerResponse>({
      status: 'ok',
    });
  } catch (error) {
    console.error('Post frequency trigger failed:', error);

    return c.json<TriggerResponse>({
      status: 'error',
    });
  }
});
