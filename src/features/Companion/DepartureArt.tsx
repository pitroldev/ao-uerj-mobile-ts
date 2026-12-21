import React from 'react';
import { SvgXml } from 'react-native-svg';

function nightScene() {
  const stars = [
    [90, 23],
    [161, 16],
    [182, 36],
    [201, 20],
    [226, 11],
    [285, 14],
    [308, 31],
    [267, 26],
    [131, 66],
    [117, 14],
    [330, 18],
    [76, 12],
  ];
  const starsD = stars
    .map(
      ([x, y], i) =>
        `<circle cx="${x}" cy="${y}" r="${i % 3 === 0 ? 1.15 : 0.7}" fill="#B9E5FF"/>`,
    )
    .join('');
  return `<svg viewBox="0 0 348 121" preserveAspectRatio="xMaxYMax meet" xmlns="http://www.w3.org/2000/svg">
  <path fill="#092F5C" d="M0 0H348V121H0z"/>
  <path fill="#104376" d="M75 95Q110 61 136 71T189 53Q221 21 255 48L286 52Q309 25 348 31V121H75Z"/>
  <path fill="#175689" d="M77 97L158 78 207 52 244 59 290 40 322 54 350 32 350 121 77 121Z"/>
  ${starsD}
  <path d="M241 11a13 13 0 1 0 16 16 14 14 0 0 1-16-16Z" fill="#FFE4A2"/>
  <path d="m215 34 1 3 3 1-3 1-1 3-1-3-3-1 3-1zM272 13l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z" fill="#FFE7B4"/>
  <path fill="#0F345B" d="M129 100V77h10V64h10V51h18V69h7V49h14V70h18V59h13v39h88V62h41v59H129Z"/>
  <path d="M154 56h7m-7 6h7m18-7h6m-6 4h6m-6 4h6m13 13h5m9-10h4m-69 8h6" stroke="#78A9CE" stroke-width="2" stroke-dasharray="2 2"/>
  <path d="M121 93l227-8v36H93z" fill="#092746"/>
  <path d="M135 97l213-7v31H161Z" fill="#184D79"/>
  <path d="m222 62 54-23 72 7v8l-72-6-54 21z" fill="#7CA6C1"/>
  <path d="m218 61 58-24 72 7v3l-72-7-58 24z" fill="#CCE2E9"/>
  <path d="m222 68 54-22 72 6v4l-72-6-54 21Z" fill="#032344"/>
  <path d="M235 65v26m40-41v38m61-35v34" stroke="#082944" stroke-width="4"/>
  <path d="m236 66 40-15 63 5" fill="none" stroke="#F7C768" stroke-width="1.5"/>
  <g>
    <path d="m281 59 67 1v25l-79 2v-9z" fill="#97BDD4"/>
    <path d="m283 57 65 1v20l-77 1 5-15z" fill="#CCE4EE"/>
    <path d="M269 78q2-9 7-17 2-4 7-4h13c5 0 6 2 6 7v19l-33 3Z" fill="#EFF5F2"/>
    <path d="M273 73l5-11h18v11Z" fill="#174E7E"/>
    <path d="M282 61l-4 12m14-12-6 12" stroke="#3880A2" stroke-width="1.5"/>
    <path d="m269 78 79-2v5l-79 2Z" fill="#F2A93A"/>
    <path d="M305 62h8v10h-8Zm12 0h9v10h-9Zm13 0h8v10h-8Zm12 0h6v10h-6Z" fill="#21759A"/>
    <path d="M304 60v17m33-17v17" stroke="#548CA4" stroke-width=".7"/>
    <circle cx="274" cy="77" r="1.8" fill="#FFECAF"/><circle cx="294" cy="77" r="1.8" fill="#FFECAF"/>
    <path fill="#092746" d="m261 86 87-3v5l-87 2Z"/>
  </g>
  <g stroke="#071E3A" stroke-width="2.7"><path d="M171 79v26m13-27v25m13-26v25m13-26v24m13-25v24m13-25v24m13-25v24m13-25v24M152 80l110-8M151 92l113-8"/></g>
  <path d="M166 95V44l12-4h4" fill="none" stroke="#051C34" stroke-width="3" stroke-linejoin="round"/>
  <path d="m174 44 10-3 5 2-13 5Z" fill="#FBD483"/>
  <path d="m175 47 13-4 25 48-42 4Z" fill="#FFE89B" opacity=".095"/>
  <path d="M116 105l232-15v31H70Z" fill="#34739C"/>
  <path d="M113 108l235-16v1.8L125 112Z" fill="#94C6D9"/>
  <path d="M140 122l82-21 16-2-56 23Zm127-2 54-23 22-2-34 25Z" fill="#4583AA"/>
  <path d="m271 99 37-2m-93 15 42-5" stroke="#85BDD5" stroke-width="1.1"/>
  <ellipse cx="229" cy="113" rx="39" ry="3.2" fill="#0C3157" opacity=".72"/>
  <g transform="translate(212 49)">
    <path d="M7 36l-2 10-7 16H3l10-15 4-10 5 11 2 13 5 1V46l-6-16Z" fill="#061D36"/>
    <path d="M-2 61l5-.2 2 3h-8zm26-1 6 .5 4 2.5H24z" fill="#E6F4F8"/>
    <path d="m12 13 1-5 7-1-1 7Z" fill="#C1764D"/>
    <path d="M9 6c0-8 14-9 14 .5-.2 4-3 6.5-7 6-4 0-7-2.5-7-6.5Z" fill="#D98E60"/>
    <path d="M10 11C6 6 5-3 14-3c6-2 9 3 10 6l-4 1c-1 4-5 7-10 7Z" fill="#091A31"/>
    <path d="M7 15q6-5 14-1l5 20-20 4Z" fill="#F3AC46"/>
    <path d="m21 16 5 3 2 11 7 8-3 3-10-9-3-10Z" fill="#FFD079"/>
    <path d="M32 38q5-1 5 3t-5 0z" fill="#CB724E"/>
    <path d="M6 16C0 16-3 21-2 31l1 5 15-1-1-14q-1-5-7-5Z" fill="#126390"/>
    <path d="M1 23q5-3 11-1m2 2q1-10-3-11" fill="none" stroke="#A6DBE9" stroke-width="1.5"/>
  </g>
  <g transform="translate(191 56)">
    <path d="M7 28 3 44l2 12h5l.5-11 3-9 7 9 6 10 4-2-6-13-4-11Z" fill="#0B2240"/>
    <path d="M4 55h6l4 3H4Zm22-1 4-2 5 3-8 2z" fill="#EEF9FF"/>
    <path d="M9 7C8 2 12 0 15 0s6 3 5 7l-1 4-4 2 1 4H8Z" fill="#B96D4D"/>
    <path d="M8 13q8-3 11 2l5 14-21 4Z" fill="#89CACE"/>
    <path d="m18 15 4 4 3 9 4 5-3 2-5-4-6-11" fill="#ADE4DD"/>
    <path d="M17 2c-4-7-13-4-13 4-1 8-9 9-6 18 2 3 11 3 15-1l2-12Z" fill="#0B1C37"/>
    <path d="M5 19q4-3 8 1l3 11-14 1v-8q0-3 3-5" fill="#E37E64"/>
    <path d="M4 26h10" stroke="#FFBC92" stroke-width="1.5"/>
  </g>
  <path d="m0 86 107 6 57 29H0Z" fill="#092F5C"/>
  </svg>`;
}

const scene = nightScene();

export function DepartureArt() {
  return <SvgXml xml={scene} width="100%" height="100%" accessible={false} />;
}
