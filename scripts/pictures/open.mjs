// The picture an iPhone shows while the app opens from the home screen: without one it is a blank
// white page. iPhones want a picture of exactly their own size, so there is one per screen size,
// light and dark. (Android draws its own from the icon and the colours in the manifest.)
// A size that is missing here falls back to the blank page. [width, height, pixels per point]
export const OPEN_SIZES = [
  [375, 667, 2], // SE
  [414, 736, 3], // 8 Plus
  [375, 812, 3], // X, XS, 11 Pro, 12 and 13 mini
  [414, 896, 2], // XR, 11
  [414, 896, 3], // XS Max, 11 Pro Max
  [390, 844, 3], // 12 to 14, 16e
  [428, 926, 3], // 12 to 14 Pro Max, 14 Plus
  [393, 852, 3], // 14 Pro, 15, 16
  [430, 932, 3], // 14 to 15 Pro Max, 15 and 16 Plus
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [420, 912, 3], // Air
  [440, 956, 3], // 16 and 17 Pro Max
];
export const openFile = ([w, h, k], dark) => `images/open/${w}x${h}@${k}${dark ? '-dark' : ''}.png`;
export const openTags = () =>
  [false, true]
    .flatMap((dark) =>
      OPEN_SIZES.map(
        (s) =>
          `<link rel="apple-touch-startup-image" media="(device-width:${s[0]}px) and (device-height:${s[1]}px) and (-webkit-device-pixel-ratio:${s[2]}) and (orientation:portrait)${dark ? ' and (prefers-color-scheme:dark)' : ''}" href="${openFile(s, dark)}" />`,
      ),
    )
    .join('');
