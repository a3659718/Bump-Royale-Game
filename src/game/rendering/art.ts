/**
 * Original procedural artwork (no external assets). Every character and item is
 * an SVG string, used both by React (as <img> data URIs) and by Phaser (loaded
 * as textures), so menus and gameplay always look identical.
 *
 * Characters are drawn as round top-down "bump balls" with the animal's face.
 * Body circle: centre (64, 66), radius 44 in a 128×128 box.
 */
import { CHARACTERS } from '../../config/characters.config';
import { ITEMS } from '../../config/items.config';
import type { CharacterId, ItemType } from '../../types/game';

export const ART_BOX = 128;
export const BODY_CX = 64;
export const BODY_CY = 66;
export const BODY_R = 44;

const svg = (inner: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${inner}</svg>`;

function eyes(color = '#2b2b2b', y = 62, gap = 15, r = 5.5): string {
  return `<circle cx="${64 - gap}" cy="${y}" r="${r}" fill="${color}"/><circle cx="${64 + gap}" cy="${y}" r="${r}" fill="${color}"/>
  <circle cx="${64 - gap + 1.8}" cy="${y - 2}" r="${r * 0.38}" fill="#fff"/><circle cx="${64 + gap + 1.8}" cy="${y - 2}" r="${r * 0.38}" fill="#fff"/>`;
}

const cheeks = (color = '#ff9eb5', y = 76): string =>
  `<ellipse cx="40" cy="${y}" rx="7" ry="4.5" fill="${color}" opacity="0.75"/><ellipse cx="88" cy="${y}" rx="7" ry="4.5" fill="${color}" opacity="0.75"/>`;

const smile = (y = 78, color = '#2b2b2b'): string =>
  `<path d="M57 ${y} Q64 ${y + 6} 71 ${y}" stroke="${color}" stroke-width="3" fill="none" stroke-linecap="round"/>`;

const body = (fill: string, stroke: string): string =>
  `<circle cx="${BODY_CX}" cy="${BODY_CY}" r="${BODY_R}" fill="${fill}" stroke="${stroke}" stroke-width="4"/>`;

const shadowRing = `<ellipse cx="64" cy="112" rx="30" ry="5" fill="#000" opacity="0.12"/>`;

function characterInner(id: CharacterId, skin: number): string {
  const c = CHARACTERS[id].colors;
  const main = skin === 1 ? c.alt : c.main;
  const acc = skin === 1 ? c.altAccent : c.accent;
  switch (id) {
    case 'panda':
      return `${shadowRing}
        <circle cx="30" cy="30" r="15" fill="${acc}"/><circle cx="98" cy="30" r="15" fill="${acc}"/>
        ${body(main, acc)}
        <ellipse cx="47" cy="62" rx="11" ry="13" fill="${acc}" transform="rotate(-20 47 62)"/>
        <ellipse cx="81" cy="62" rx="11" ry="13" fill="${acc}" transform="rotate(20 81 62)"/>
        ${eyes('#fff', 62, 16, 4.5)}<circle cx="48" cy="62" r="2.6" fill="#222"/><circle cx="80" cy="62" r="2.6" fill="#222"/>
        <ellipse cx="64" cy="76" rx="6" ry="4" fill="${acc}"/>${smile(81)}`;
    case 'bunny':
      return `${shadowRing}
        <ellipse cx="44" cy="22" rx="11" ry="26" fill="${main}" stroke="${acc}" stroke-width="4" transform="rotate(-12 44 22)"/>
        <ellipse cx="84" cy="22" rx="11" ry="26" fill="${main}" stroke="${acc}" stroke-width="4" transform="rotate(12 84 22)"/>
        <ellipse cx="44" cy="24" rx="5" ry="17" fill="${acc}" opacity="0.55" transform="rotate(-12 44 24)"/>
        <ellipse cx="84" cy="24" rx="5" ry="17" fill="${acc}" opacity="0.55" transform="rotate(12 84 24)"/>
        ${body(main, acc)}${eyes()}${cheeks(acc)}
        <path d="M60 70 L68 70 L64 75 Z" fill="${acc}"/>${smile(79)}
        <rect x="60" y="80" width="8" height="7" rx="2" fill="#fff" stroke="#ccc"/>`;
    case 'turtle':
      return `${shadowRing}
        <circle cx="64" cy="66" r="47" fill="${acc}"/>
        <path d="M64 22 L80 30 L80 46 L64 54 L48 46 L48 30 Z" fill="${main}" opacity="0.55"/>
        <path d="M30 56 L44 50 L50 62 L40 74 L28 68 Z" fill="${main}" opacity="0.55"/>
        <path d="M98 56 L84 50 L78 62 L88 74 L100 68 Z" fill="${main}" opacity="0.55"/>
        <circle cx="64" cy="74" r="30" fill="${main}" stroke="${acc}" stroke-width="3"/>
        ${eyes('#2b2b2b', 70, 12, 5)}${cheeks('#ff9eb5', 82)}${smile(84)}`;
    case 'penguin':
      return `${shadowRing}
        ${body(main, '#1c2541')}
        <path d="M64 34 C 90 34 100 60 96 80 C 92 100 36 100 32 80 C 28 60 38 34 64 34 Z" fill="${acc}"/>
        ${eyes('#2b2b2b', 60, 13, 5)}
        <path d="M56 70 L72 70 L64 80 Z" fill="#ffa62b" stroke="#e07b00" stroke-width="2" stroke-linejoin="round"/>
        ${cheeks('#ffb3c6', 74)}`;
    case 'fox':
      return `${shadowRing}
        <path d="M22 50 L30 10 L54 30 Z" fill="${main}" stroke="#c45c00" stroke-width="4" stroke-linejoin="round"/>
        <path d="M106 50 L98 10 L74 30 Z" fill="${main}" stroke="#c45c00" stroke-width="4" stroke-linejoin="round"/>
        <path d="M30 40 L33 20 L46 31 Z" fill="#2b2b2b"/><path d="M98 40 L95 20 L82 31 Z" fill="#2b2b2b"/>
        ${body(main, '#c45c00')}
        <path d="M24 70 Q64 112 104 70 Q90 96 64 102 Q38 96 24 70 Z" fill="${acc}"/>
        ${eyes('#2b2b2b', 60, 16, 5)}<circle cx="64" cy="76" r="5" fill="#2b2b2b"/>${smile(84)}`;
    case 'frog':
      return `${shadowRing}
        ${body(main, acc)}
        <circle cx="42" cy="32" r="16" fill="${main}" stroke="${acc}" stroke-width="4"/>
        <circle cx="86" cy="32" r="16" fill="${main}" stroke="${acc}" stroke-width="4"/>
        <circle cx="42" cy="32" r="9" fill="#fff"/><circle cx="86" cy="32" r="9" fill="#fff"/>
        <circle cx="43" cy="33" r="5" fill="#2b2b2b"/><circle cx="87" cy="33" r="5" fill="#2b2b2b"/>
        ${cheeks('#ff9eb5', 72)}
        <path d="M44 78 Q64 94 84 78" stroke="#2b2b2b" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'robocat':
      return `${shadowRing}
        <path d="M26 48 L30 14 L54 32 Z" fill="${main}" stroke="#5c6b7a" stroke-width="4" stroke-linejoin="round"/>
        <path d="M102 48 L98 14 L74 32 Z" fill="${main}" stroke="#5c6b7a" stroke-width="4" stroke-linejoin="round"/>
        <line x1="64" y1="22" x2="64" y2="8" stroke="#5c6b7a" stroke-width="4"/><circle cx="64" cy="7" r="5" fill="${acc}"/>
        ${body(main, '#5c6b7a')}
        <rect x="34" y="50" width="60" height="26" rx="13" fill="#24303c"/>
        <rect x="42" y="57" width="14" height="10" rx="4" fill="${acc}"/><rect x="72" y="57" width="14" height="10" rx="4" fill="${acc}"/>
        <path d="M56 86 L60 90 L64 86 L68 90 L72 86" stroke="#24303c" stroke-width="3" fill="none" stroke-linejoin="round"/>
        <line x1="24" y1="80" x2="40" y2="82" stroke="#5c6b7a" stroke-width="2.5"/><line x1="104" y1="80" x2="88" y2="82" stroke="#5c6b7a" stroke-width="2.5"/>`;
    case 'ghost':
      return `${shadowRing}
        <circle cx="34" cy="30" r="13" fill="${main}" stroke="${acc}" stroke-width="4"/><circle cx="94" cy="30" r="13" fill="${main}" stroke="${acc}" stroke-width="4"/>
        <path d="M20 66 A44 44 0 0 1 108 66 L108 96 Q101 106 94 96 Q87 106 79 96 Q71 106 64 96 Q57 106 49 96 Q41 106 34 96 Q27 106 20 96 Z" fill="${main}" stroke="${acc}" stroke-width="4" stroke-linejoin="round"/>
        <ellipse cx="49" cy="62" rx="6" ry="8" fill="${acc}"/><ellipse cx="79" cy="62" rx="6" ry="8" fill="${acc}"/>
        <circle cx="51" cy="59" r="2.2" fill="#fff"/><circle cx="81" cy="59" r="2.2" fill="#fff"/>
        ${cheeks('#ffb3e6', 76)}<ellipse cx="64" cy="80" rx="5" ry="6" fill="${acc}"/>`;
  }
}

export function characterSvg(id: CharacterId, skin = 0): string {
  return svg(characterInner(id, skin));
}

/** Item icons: rounded bubble + distinct glyph shape (never colour alone). */
function itemGlyph(type: ItemType): string {
  const w = '#ffffff';
  switch (type) {
    case 'speed':
      return `<path d="M70 26 L44 68 L62 68 L56 102 L86 56 L67 56 Z" fill="${w}" stroke="#7a5d00" stroke-width="3" stroke-linejoin="round"/>`;
    case 'giant':
      return `<path d="M40 88 L40 40 L88 40 L88 88 Z" fill="none" stroke="${w}" stroke-width="7" stroke-linejoin="round"/><path d="M34 34 L52 34 M34 34 L34 52 M94 94 L76 94 M94 94 L94 76" stroke="${w}" stroke-width="7" stroke-linecap="round"/>`;
    case 'shield':
      return `<path d="M64 26 L94 38 Q94 82 64 102 Q34 82 34 38 Z" fill="${w}" stroke="#1c5f99" stroke-width="3"/><path d="M64 40 L64 88" stroke="#4dabf7" stroke-width="6"/>`;
    case 'bomb':
      return `<circle cx="60" cy="72" r="26" fill="#212529" stroke="${w}" stroke-width="4"/><path d="M76 50 Q84 36 96 34" stroke="${w}" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="98" cy="32" r="6" fill="#ffd43b"/><circle cx="52" cy="64" r="6" fill="${w}" opacity="0.6"/>`;
    case 'superDash':
      return `<path d="M30 46 L62 64 L30 82 Z M58 46 L90 64 L58 82 Z" fill="${w}" stroke="#a61e4d" stroke-width="3" stroke-linejoin="round"/><path d="M96 40 L96 88" stroke="${w}" stroke-width="6" stroke-linecap="round"/>`;
    case 'iceTrap':
      return `<g stroke="${w}" stroke-width="6" stroke-linecap="round"><path d="M64 30 L64 98"/><path d="M34 47 L94 81"/><path d="M34 81 L94 47"/></g><g stroke="${w}" stroke-width="4" stroke-linecap="round"><path d="M56 36 L64 44 L72 36"/><path d="M56 92 L64 84 L72 92"/></g>`;
    case 'magnet':
      return `<path d="M38 34 L38 66 A26 26 0 0 0 90 66 L90 34 L74 34 L74 66 A10 10 0 0 1 54 66 L54 34 Z" fill="${w}" stroke="#5f3dc4" stroke-width="3"/><rect x="38" y="30" width="16" height="12" fill="#e03131"/><rect x="74" y="30" width="16" height="12" fill="#e03131"/>`;
    case 'shrink':
      return `<path d="M34 34 L56 56 M94 34 L72 56 M34 94 L56 72 M94 94 L72 72" stroke="${w}" stroke-width="7" stroke-linecap="round"/><path d="M46 56 L56 56 L56 46 M82 56 L72 56 L72 46 M46 72 L56 72 L56 82 M82 72 L72 72 L72 82" stroke="${w}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    case 'spring':
      return `<path d="M40 96 L88 96 M44 86 L84 76 L44 66 L84 56 L44 46 L84 36" stroke="${w}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="36" y="24" width="56" height="10" rx="5" fill="${w}"/>`;
  }
}

export function itemSvg(type: ItemType): string {
  const color = ITEMS[type].color;
  return svg(
    `<circle cx="64" cy="64" r="56" fill="${color}" stroke="#ffffff" stroke-width="6"/><circle cx="64" cy="64" r="56" fill="none" stroke="#000" stroke-opacity="0.15" stroke-width="2"/>${itemGlyph(type)}`,
  );
}

export function svgDataUri(svgText: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
}

export const characterTextureKey = (id: CharacterId, skin: number): string => `char-${id}-${skin}`;
export const itemTextureKey = (type: ItemType): string => `item-${type}`;
