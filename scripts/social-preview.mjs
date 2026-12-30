// Render the project cover offline with Node.js, sharp and the Inter font.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const sharp = createRequire(process.env.SHARP_FROM || import.meta.url)('sharp')
const grooves = Array.from({ length: 24 }, (_, i) =>
  `<circle r="${205 + i * 9}" fill="none" stroke="#090909" stroke-width="4"/>`).join('')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640">
  <defs>
    <linearGradient id="vinyl" x1="0" y1="1" x2="0.75" y2="0">
      <stop stop-color="#141414"/><stop offset=".25" stop-color="#222"/>
      <stop offset=".43" stop-color="#999691"/><stop offset=".6" stop-color="#222"/>
      <stop offset=".8" stop-color="#171717"/><stop offset="1" stop-color="#383838"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="640" fill="#0a0a0a"/>
  <g transform="translate(1224 320)">
    <circle r="426" fill="url(#vinyl)" stroke="#574f49" stroke-width="2"/>
    ${grooves}
    <circle r="201" fill="#090909"/>
    <circle r="187" fill="#ff4258"/>
    <circle r="79" fill="none" stroke="#d01c38" stroke-width="3"/>
    <circle r="17" fill="#090909"/>
  </g>
  <g font-family="Inter, sans-serif" fill="#f4f2ee">
    <text x="76" y="99" font-family="monospace" font-weight="bold" font-size="32" fill="#ff4258">blood-stack</text>
    <text x="65" y="320" font-weight="bold" font-size="162" letter-spacing="-6">bspotify</text>
    <text x="75" y="418" font-size="50" letter-spacing="-2">Private Spotify history</text>
    <text x="78" y="561" font-family="monospace" font-size="33" fill="#d2cec8">Design study  ·  Blood</text>
  </g>
</svg>`

const { data, info } = await sharp(Buffer.from(svg)).png().toBuffer({ resolveWithObject: true })
if (info.width !== 1280 || info.height !== 640 || data.length >= 1_000_000)
  throw new Error('Expected a 1280 × 640 PNG under 1 MB')
writeFileSync(new URL('../assets/social-preview.png', import.meta.url), data)
