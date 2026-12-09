// The app's script files, in the order the build joins them into one script (after Leaflet and
// the data). They share one scope, exactly as one file would. Used by build.mjs and lint.mjs.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FEATURE_FILES = [
  'src/budget.js',
  'src/theme.js',
  'src/share.js',
  'src/story.js',
  'src/social.js',
  'src/backend.js',
  'src/account.js',
  'src/log.js',
  'src/triplog.js',
  'src/tlphotos.js',
  'src/tlcatch.js',
  'src/tlstory.js',
  'src/tlsync.js',
  'src/tlgroup.js',
  'src/viewers.js',
  'src/plan.js',
  'src/groupease.js',
  'src/trips.js',
  'src/edit.js',
  'src/wrapup.js',
  'src/choose.js',
  'src/motion.js',
  'src/skyline.js',
  'src/guide.js',
  'src/ready.js',
  'src/planstart.js',
  'src/tripfit.js',
  'src/say.js',
  'src/help.js',
  'src/safe.js',
  'src/entry.js',
  'src/food.js',
  'src/money.js',
  'src/arrive.js',
  'src/around.js',
  'src/offline.js',
  'src/wherestay.js',
  'src/nownear.js',
  'src/pack.js',
  'src/jetlag.js',
  'src/crowd.js',
  'src/leave.js',
  'src/moveday.js',
  'src/fly.js',
  'src/saved.js',
  'src/compare.js',
  'src/ideas.js',
];
// Hosted build: these feature files are not needed to draw the home page, so they go in a second
// script (late.<hash>.js) that loads with the rest of the data (loadMore in src/app/01-core.js).
// Pages that use them wait for it. The single file keeps them all inline, in the order above.
export const LATE_FILES = [
  'src/story.js',
  'src/social.js',
  'src/account.js',
  'src/log.js',
  'src/triplog.js',
  'src/tlphotos.js',
  'src/tlcatch.js',
  'src/tlstory.js',
  'src/tlsync.js',
  'src/tlgroup.js',
  'src/viewers.js',
  'src/plan.js',
  'src/groupease.js',
  'src/edit.js',
  'src/wrapup.js',
  'src/guide.js',
  'src/ready.js',
  'src/planstart.js',
  'src/tripfit.js',
  'src/say.js',
  'src/help.js',
  'src/safe.js',
  'src/entry.js',
  'src/food.js',
  'src/money.js',
  'src/arrive.js',
  'src/around.js',
  'src/wherestay.js',
  'src/nownear.js',
  'src/pack.js',
  'src/jetlag.js',
  'src/crowd.js',
  'src/leave.js',
  'src/moveday.js',
  'src/fly.js',
  'src/saved.js',
  'src/compare.js',
];
// src/app/ holds the core of the app as numbered parts, joined in name order after the rest.
export const APP_FILES = readdirSync(path.join(root, 'src/app'))
  .filter((f) => f.endsWith('.js'))
  .sort()
  .map((f) => 'src/app/' + f);
export const SCRIPT_FILES = [...FEATURE_FILES, ...APP_FILES];
