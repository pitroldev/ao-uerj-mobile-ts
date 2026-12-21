import React from 'react';
import { SvgXml } from 'react-native-svg';
import styled from 'styled-components/native';

const Frame = styled.View`
  width: 100%;
  max-width: 520px;
  aspect-ratio: 2.75;
  align-self: center;
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  overflow: hidden;
`;

// Os dois caminhos apontam para o mesmo portão, sem antecipar a resposta.
const campus = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 352 128">
  <defs>
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#092F5C"/>
      <stop offset=".78" stop-color="#2879A6"/>
      <stop offset="1" stop-color="#81C9D7"/>
    </linearGradient>
    <linearGradient id="path" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4B8AB4"/>
      <stop offset="1" stop-color="#194973"/>
    </linearGradient>
  </defs>
  <rect width="352" height="128" fill="url(#night)"/>
  <g fill="#D5F2FF">
    <path d="M25 24l1 3 3 1-3 1-1 3-1-3-3-1 3-1zm113-11 1.3 3.6 3.7 1.4-3.7 1.3L138 22l-1.3-3.7L133 18l3.7-1.4zm107 9 1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
    <circle cx="53" cy="12" r=".9"/><circle cx="101" cy="20" r="1"/>
    <circle cx="152" cy="37" r=".8"/><circle cx="189" cy="10" r=".8"/>
    <circle cx="219" cy="15" r="1.2"/><circle cx="266" cy="11" r=".7"/>
    <circle cx="316" cy="29" r=".8"/><circle cx="339" cy="14" r="1"/>
  </g>
  <path d="M294 15a13 13 0 1 0 15 18 15 15 0 0 1-15-18Z" fill="#FFE4A0"/>
  <path d="m0 59 29-14 42 14 43-6 22 7 23-5 24 2 39-12 14 1 10-5 32 3 17 10 35-13 22 6v48H0Z" fill="#205D8D"/>
  <path d="m176 67 21-8 20-2 18-11 15 2 17 13 28-6 27 7 30-8v43H0V75l37-7 50 6 35-11 42 6Z" fill="#174971"/>
  <g fill="#1A3E64">
    <path d="M191 88V69h10V57h10v12h9v-8h7v-9h8v15h9V57h14v17h17V61h15v-8h8v7h12V48h11v17h7v-5h24v31Z"/>
    <path fill="#98CADD" d="M204 60h4v2h-4zm0 5h4v2h-4zm26-10h2v4h-2zm18 7h6v2h-6zm45-6h3v2h-3zm20-5h3v2h-3zm5 9h2v3h-2z"/>
    <path fill="#FCCB79" d="M204 70h4v2h-4zm18-5h3v3h-3zm8-4h2v2h-2zm18 5h6v2h-6zm35-2h4v2h-4zm30-9h3v2h-3z"/>
  </g>
  <g transform="matrix(1 -.13 0 1 0 20)">
    <path d="M0 14h39v-4h37v5h30v72H0Z" fill="#092A4D"/>
    <path d="M0 15h106v4H0zm0 65h106v4H0Z" fill="#90C3D6"/>
    <path d="M0 23h106M0 31h106M0 39h106M0 47h106M0 55h106M0 63h106M0 71h106" stroke="#3E789E" stroke-width="3"/>
    <path d="M3 21h13m7 8h16m37 0h18M3 37h7m55 0h11M20 45h16m18 0h14M4 53h12m19 0h9m41 0h9m-69 8h12m29 0h9M9 69h24" stroke="#FFD583" stroke-width="2"/>
    <path d="M19 17v58m25-58v58m34-58v58m17-58v58" stroke="#153B5D" stroke-width="3"/>
    <path d="M44 11h15v70H44z" fill="#1F517B"/>
    <path d="M43 10h4v71h-4z" fill="#659FC2"/>
    <path d="M0 71h96L14 51h82L14 31h82" fill="none" stroke="#90BBD2" stroke-width="2.4" stroke-linejoin="round"/>
  </g>
  <path d="M106 21l17 9v54l-17 1Z" fill="#0B3157"/>
  <path d="m106 22 17 9" stroke="#4777A0" stroke-width="2"/>
  <path d="M0 90q-3-23 25-18 13-9 23 1 14-16 27-1 17-6 21 7 3-9 15-8 3-9 14-5 10-2 14 9l11 9h55q5-13 22-11 8-14 29-6 14-10 32 1 5-10 16-8 13-13 29 2 14-3 19 5v32H0Z" fill="#0B3554"/>
  <path d="M0 86q12-18 36-3 20-9 39-2 23-9 37 3l129-1q13-14 28-7 8-8 19-1 23-10 32 0 19-8 32 5v31H0Z" fill="#082943"/>
  <path d="M0 98h352v30H0Z" fill="#113759"/>
  <path d="M146 91h60l146 25v12H0v-12Z" fill="url(#path)"/>
  <path d="m0 114 145-23h62l145 23M0 121l115-16m237 16-115-16" fill="none" stroke="#6DABC5" stroke-width="1.4"/>
  <path d="M86 91h180m-139 4h98" stroke="#6492AB" stroke-width="2"/>
  <g fill="#061F3C">
    <path d="M0 86h140v5H0zm212 0h140v5H212zM0 97h140v3H0zm212 0h140v3H212z"/>
    <path d="M112 85v13m-13-13v13m-13-13v13m-13-13v13m-13-13v13m-13-13v13m-13-13v13m-13-13v13m-13-13v13m232-13v13m13-13v13m13-13v13m13-13v13m13-13v13m13-13v13m13-13v13m13-13v13m13-13v13" stroke="#061F3C" stroke-width="3"/>
    <path d="M126 70h14v30h-14zm86 0h14v30h-14z"/>
    <path d="M130 74h8v24h-8zm84 0h8v24h-8z" fill="#347095"/>
    <path d="M123 69h19v4h-19zm87 0h19v4h-19z" fill="#A1D5DE"/>
    <path d="M132 76h4v5h-4zm84 0h4v5h-4z" fill="#FFDA83"/>
  </g>
  <g stroke="#071E38" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M71 103V57l14-5h5m191 51V57l-14-5h-5"/>
  </g>
  <path d="m82 55 10-3 18 51H61zm188 0-10-3-18 51h49z" fill="#FFCA70" opacity=".12"/>
  <path d="m81 55 8-3h5m177 3-8-3h-5" stroke="#FFDA80" stroke-width="3" stroke-linecap="round"/>
  <path d="M20 128q39-17 92-17t64-17q11 17 64 17t92 17" stroke="#FFDA80" stroke-width="2.4" stroke-dasharray="5 7" stroke-linecap="round" fill="none"/>
  <ellipse cx="176" cy="93" rx="23" ry="4.5" fill="#FFE391" opacity=".25"/>
  <ellipse cx="176" cy="93" rx="11" ry="2.2" fill="#FFE391"/>
  <path d="M176 86c-5-6-23-24-23-39a23 23 0 1 1 46 0c0 15-18 33-23 39Z" fill="#FFBC54"/>
  <path d="M176 80c-7-8-23-22-23-34a23 23 0 1 1 46 0c0 12-16 26-23 34Z" fill="#FFE297"/>
  <circle cx="176" cy="46" r="10" fill="#123C65"/>
</svg>`;

export function MeetingArt() {
  return (
    <Frame
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <SvgXml xml={campus} width="100%" height="100%" accessible={false} />
    </Frame>
  );
}
