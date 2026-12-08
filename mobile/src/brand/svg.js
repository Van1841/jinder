// Brand artwork as plain SVG strings. Used in the app (via react-native-svg's SvgXml) and by
// scripts/make-icons.js to render the PNG app icon, splash and store graphics from the SAME source.
// Keep this file free of TypeScript-only syntax so the script can read it directly.

const wrap = (viewBox, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" height="100%">${inner}</svg>`;

/* ------------------------------------------------------------------ */
/* App logo: a red briefcase with a check, in front of two swipe cards  */
/* ------------------------------------------------------------------ */

const LOGO_DEFS = `<defs>
  <linearGradient id="lg-red" x1="0.15" y1="0" x2="0.85" y2="1">
    <stop offset="0" stop-color="#FF6B6E"/><stop offset="0.55" stop-color="#E5383B"/><stop offset="1" stop-color="#A4161A"/>
  </linearGradient>
  <linearGradient id="lg-card1" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#4A1A22"/><stop offset="1" stop-color="#1D0C10"/>
  </linearGradient>
  <linearGradient id="lg-card2" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#33333B"/><stop offset="1" stop-color="#1A1A1F"/>
  </linearGradient>
  <linearGradient id="lg-shine" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.32"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
  </linearGradient>
</defs>`;

const LOGO_BODY = `
  <g transform="rotate(-13 214 236)"><rect x="112" y="92" width="204" height="282" rx="34" fill="url(#lg-card1)" stroke="#6B2530" stroke-width="3"/></g>
  <g transform="rotate(11 300 230)"><rect x="196" y="84" width="204" height="282" rx="34" fill="url(#lg-card2)" stroke="#4A4A55" stroke-width="3"/></g>
  <path d="M196 226 V206 a34 34 0 0 1 34 -34 h52 a34 34 0 0 1 34 34 V226" fill="none" stroke="#A4161A" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="104" y="214" width="304" height="196" rx="48" fill="url(#lg-red)"/>
  <rect x="104" y="214" width="304" height="98" rx="48" fill="url(#lg-shine)"/>
  <rect x="104" y="296" width="304" height="16" fill="#7A0F1C" opacity="0.5"/>
  <rect x="222" y="272" width="68" height="52" rx="16" fill="#FFF4F4"/>
  <path d="M238 299 l13 13 l26 -28" fill="none" stroke="#D62839" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M432 112 l7 21 l21 7 l-21 7 l-7 21 l-7 -21 l-21 -7 l21 -7 z" fill="#FFFFFF" opacity="0.95"/>
  <circle cx="86" cy="150" r="7" fill="#FF8A8D"/>
  <circle cx="452" cy="196" r="5" fill="#FFFFFF" opacity="0.7"/>`;

export const LOGO_SVG = wrap('0 0 512 512', LOGO_DEFS + LOGO_BODY);

/** Single-colour silhouette for Android's themed (monochrome) icon. Only the alpha channel is used. */
export const LOGO_MONO_SVG = wrap(
  '0 0 512 512',
  `<defs><mask id="m"><rect width="512" height="512" fill="#fff"/><path d="M238 299 l13 13 l26 -28" fill="none" stroke="#000" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></mask></defs>
  <g mask="url(#m)" fill="#fff" stroke="#fff">
    <path d="M196 226 V206 a34 34 0 0 1 34 -34 h52 a34 34 0 0 1 34 34 V226" fill="none" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="104" y="214" width="304" height="196" rx="48" stroke="none"/>
  </g>`,
);

/* ------------------------------------------------------------------ */
/* ThirdWheel mascot: a cute red ladybug riding a little third wheel*/
/* ------------------------------------------------------------------ */

const MASCOT_DEFS = `<defs>
  <radialGradient id="mg-body" cx="0.35" cy="0.28" r="0.85">
    <stop offset="0" stop-color="#FF7C7F"/><stop offset="0.5" stop-color="#E5383B"/><stop offset="1" stop-color="#A4161A"/>
  </radialGradient>
</defs>`;

/** Layers of the ladybug (viewbox 0 0 200 200), back to front: back, shell left, shell right, head, eyes. */
export const MASCOT_BACK_INNER = `
  <path d="M84 40 Q76 14 56 14" fill="none" stroke="#8A8A98" stroke-width="5" stroke-linecap="round"/>
  <path d="M116 40 Q124 14 144 14" fill="none" stroke="#8A8A98" stroke-width="5" stroke-linecap="round"/>
  <circle cx="56" cy="14" r="7" fill="#E5383B"/><circle cx="144" cy="14" r="7" fill="#E5383B"/>
  <ellipse cx="34" cy="150" rx="11" ry="6.5" fill="#1E1E26"/><ellipse cx="166" cy="150" rx="11" ry="6.5" fill="#1E1E26"/>
  <ellipse cx="44" cy="176" rx="11" ry="6.5" fill="#1E1E26"/><ellipse cx="156" cy="176" rx="11" ry="6.5" fill="#1E1E26"/>
  <ellipse cx="100" cy="132" rx="62" ry="60" fill="#1E1E26"/>`;

/** Left and right wing cases. A thin black gap between them is the seam; they swing open about the neck. */
export const MASCOT_SHELL_L_INNER = `
  <path d="M97 74 C62 74 37 102 37 134 C37 168 62 192 97 192 Z" fill="url(#mg-body)"/>
  <circle cx="64" cy="132" r="12" fill="#1E1E26"/><circle cx="76" cy="172" r="8" fill="#1E1E26"/><circle cx="62" cy="100" r="6" fill="#1E1E26"/>
  <ellipse cx="54" cy="116" rx="9" ry="4.5" fill="#FFFFFF" opacity="0.32" transform="rotate(-50 54 116)"/>`;
export const MASCOT_SHELL_R_INNER = `
  <path d="M103 74 C138 74 163 102 163 134 C163 168 138 192 103 192 Z" fill="url(#mg-body)"/>
  <circle cx="136" cy="132" r="12" fill="#1E1E26"/><circle cx="124" cy="172" r="8" fill="#1E1E26"/><circle cx="138" cy="100" r="6" fill="#1E1E26"/>`;

/** Black dome head with blush and smile. */
export const MASCOT_BODY_INNER = `
  <path d="M52 92 C52 58 74 40 100 40 C126 40 148 58 148 92 C130 100 70 100 52 92 Z" fill="#1E1E26" stroke="#34343F" stroke-width="3" stroke-linejoin="round"/>
  <ellipse cx="74" cy="52" rx="11" ry="4.5" fill="#FFFFFF" opacity="0.14" transform="rotate(-28 74 52)"/>
  <path d="M90 89 Q100 100 110 89 Q100 94 90 89 Z" fill="#FF7C86" stroke="#FF7C86" stroke-width="3" stroke-linejoin="round"/>`;

/** Happy closed eyes (^ ^). */
export const MASCOT_EYES_INNER = `<g fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"><path d="M68 74 Q79 60 90 74"/><path d="M110 74 Q121 60 132 74"/></g>`;

/** The little wheel. Viewbox 0 0 100 100, centred, so it can spin around its middle. */
export const MASCOT_WHEEL_INNER = `
  <circle cx="50" cy="50" r="45" fill="#2A2A31" stroke="#4A4A55" stroke-width="4"/>
  <circle cx="50" cy="50" r="29" fill="#1B1B20"/>
  <g stroke="#5A5A66" stroke-width="5" stroke-linecap="round"><line x1="50" y1="24" x2="50" y2="76"/><line x1="24" y1="50" x2="76" y2="50"/><line x1="32" y1="32" x2="68" y2="68"/><line x1="68" y1="32" x2="32" y2="68"/></g>
  <circle cx="50" cy="50" r="10" fill="#E5383B"/><circle cx="50" cy="50" r="4" fill="#FFB3B8"/>`;

export const MASCOT_BACK_SVG = wrap('0 0 200 200', MASCOT_BACK_INNER);
export const MASCOT_SHELL_L_SVG = wrap('0 0 200 200', MASCOT_DEFS + MASCOT_SHELL_L_INNER);
export const MASCOT_SHELL_R_SVG = wrap('0 0 200 200', MASCOT_DEFS + MASCOT_SHELL_R_INNER);
export const MASCOT_BODY_SVG = wrap('0 0 200 200', MASCOT_BODY_INNER);
export const MASCOT_EYES_SVG = wrap('0 0 200 200', MASCOT_EYES_INNER);
export const MASCOT_WHEEL_SVG = wrap('0 0 100 100', MASCOT_WHEEL_INNER);

/** The whole mascot as one still picture (for PNG export). Wheel sits behind and below the body. */
export const MASCOT_FULL_SVG = wrap(
  '0 0 200 220',
  `${MASCOT_DEFS}<g transform="translate(58 134) scale(0.84)">${MASCOT_WHEEL_INNER}</g>${MASCOT_BACK_INNER}${MASCOT_SHELL_L_INNER}${MASCOT_SHELL_R_INNER}${MASCOT_BODY_INNER}${MASCOT_EYES_INNER}`,
);
