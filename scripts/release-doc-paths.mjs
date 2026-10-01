import { join } from 'node:path';

export const releaseNotesRelativeDir = 'docs/history/releases';
export const releaseStageReviewsRelativeDir = 'docs/evidence/release-stage-reviews';
export const releaseFinalReviewsRelativeDir = 'docs/evidence/release-final-reviews';

function withOptionalDotSlash(path, options) {
  return options.dotSlash ? `./${path}` : path;
}

export function releaseNotesRelativePath(version, options = {}) {
  return withOptionalDotSlash(`${releaseNotesRelativeDir}/${version}.md`, options);
}

export function releaseStageReviewRelativePath(date, walletName, options = {}) {
  return withOptionalDotSlash(
    `${releaseStageReviewsRelativeDir}/${date}-${walletName}-rc.md`,
    options
  );
}

export function releaseFinalReviewRelativePath(stamp, options = {}) {
  return withOptionalDotSlash(
    `${releaseFinalReviewsRelativeDir}/${stamp}-release.md`,
    options
  );
}

export function resolveReleaseNotesPath(workspaceRoot, version) {
  return join(workspaceRoot, releaseNotesRelativeDir, `${version}.md`);
}

export function resolveReleaseStageReviewsDir(workspaceRoot) {
  return join(workspaceRoot, releaseStageReviewsRelativeDir);
}

export function resolveReleaseFinalReviewsDir(workspaceRoot) {
  return join(workspaceRoot, releaseFinalReviewsRelativeDir);
}
