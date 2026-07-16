import { settings } from '@devvit/web/server';

export type PostFrequencyAction = 'report' | 'remove' | 'report-remove';

export type PostFrequencySettings = {
  enabled: boolean;
  maximumPosts: number;
  windowDays: number;
  action: PostFrequencyAction;
  exemptModerators: boolean;
  removalCommentEnabled: boolean;
  removalComment: string;
};

function normalizeInteger(
  value: number | undefined,
  fallback: number,
  minimum: number,
  maximum: number
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(maximum, Math.max(minimum, Math.floor(value)));
}

export async function getPostFrequencySettings(): Promise<PostFrequencySettings> {
  const enabled =
    (await settings.get<boolean>('postFrequencyEnabled')) ?? true;

  const maximumPosts = normalizeInteger(
    await settings.get<number>('postFrequencyMaximumPosts'),
    1,
    1,
    100
  );

  const windowDays = normalizeInteger(
    await settings.get<number>('postFrequencyWindowDays'),
    14,
    1,
    365
  );

  const configuredAction =
    await settings.get<string>('postFrequencyAction');

  const action: PostFrequencyAction =
    configuredAction === 'remove' ||
    configuredAction === 'report-remove'
      ? configuredAction
      : 'report';

  const exemptModerators =
    (await settings.get<boolean>('postFrequencyExemptModerators')) ??
    true;

  const removalCommentEnabled =
    (await settings.get<boolean>('postFrequencyRemovalCommentEnabled')) ??
    true;

  const removalComment =
    (await settings.get<string>('postFrequencyRemovalComment'))?.trim() ||
    'Your post was removed because this community limits how frequently users may submit posts.';

  return {
    enabled,
    maximumPosts,
    windowDays,
    action,
    exemptModerators,
    removalCommentEnabled,
    removalComment,
  };
}
