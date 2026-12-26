import React, { memo } from 'react';
import { SvgXml } from 'react-native-svg';
import styled from 'styled-components/native';

const Frame = styled.View`
  width: 45%;
  max-width: 174px;
  aspect-ratio: 1.44;
  align-self: flex-end;
`;

const tray = `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMaxYMax meet" viewBox="0 0 195 134">
<path fill="#16528e" d="M195 10V134H0C54 118 48 47 98 42Q153 37 195 10Z"/>
<path fill="#296b9b" d="M195 81V134H34C85 91 144 128 195 81Z"/>
<path d="M37 34h10m-5-5v10M158 21h8m-4-4v8" stroke="#ffda7b" stroke-width="1.8" stroke-linecap="round"/>
<path d="M20 49h5m-2.5-2.5v5M168 108h9m-4.5-4.5v9" stroke="#8bd5eb" stroke-width="1.5" stroke-linecap="round"/>
<circle cx="62" cy="18" r="1.6" fill="#73bded"/><circle cx="143" cy="18" r="1.7" fill="#fff"/>
<g transform="rotate(-11 99 79)">
<rect x="35" y="39" width="120" height="86" rx="13" fill="#002856" opacity=".65"/>
<rect x="34" y="33" width="120" height="86" rx="13" fill="#76abc9"/>
<rect x="34" y="29" width="120" height="86" rx="13" fill="#d3e7f0"/>
<rect x="39" y="34" width="110" height="76" rx="9" fill="#9fc6dd"/>
<rect x="39" y="36" width="110" height="74" rx="9" fill="#b6d6e9"/>
<g fill="#5689ac"><ellipse cx="91" cy="76.5" rx="34" ry="33"/><path d="M46 46h2v12h2V46h2v12h2V46h2v14q0 5-3.5 6L54 99q-3 5-6 0l1.5-33Q46 65 46 60Z"/><path d="M131 66q-5-7 0-17t8 0q5 14-2 17l1 33q-3 5-6 0l1-33Z"/></g>
<ellipse cx="91" cy="72" rx="35" ry="34" fill="#fff"/>
<circle cx="91" cy="72" r="29.5" fill="#dceaf3"/>
<circle cx="91" cy="72" r="28.5" fill="#f2f7fc"/>
<path fill="#c68a46" d="M66 76q0-16 11-21 10-7 20-1 8 6 4 20-3 9-26 15Z"/>
<path fill="#fff4d6" d="M65 74q-2-9 3-10-1-6 5-6 1-7 7-6 2-7 9-1 8-4 10 4 6 2 3 9l-3 10-17 14-13-2Z"/>
<path d="M71 69l2-2m6-8h3m8-5 2 2m-17 4 2-1m5 10 2 1m5-9-2 2m-16 14 3-2m4 5h2m-1-17 2 2" stroke="#e7c77b" stroke-width="1.5" stroke-linecap="round"/>
<path fill="#7a3326" d="M79 77Q86 64 99 63q18 4 15 18-2 10-16 15-16 4-23-5Z"/>
<g transform="rotate(-21 83 69)"><ellipse fill="#a85736" cx="83" cy="69" rx="4.5" ry="3.2"/><path d="M81 68h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(28 90 76)"><ellipse fill="#a85736" cx="90" cy="76" rx="4.5" ry="3.2"/><path d="M88 75h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(20 97 67)"><ellipse fill="#a85736" cx="97" cy="67" rx="4.5" ry="3.2"/><path d="M95 66h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(-20 106 72)"><ellipse fill="#a85736" cx="106" cy="72" rx="4.5" ry="3.2"/><path d="M104 71h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(24 105 83)"><ellipse fill="#a85736" cx="105" cy="83" rx="4.5" ry="3.2"/><path d="M103 82h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(53 95 85)"><ellipse fill="#a85736" cx="95" cy="85" rx="4.5" ry="3.2"/><path d="M93 84h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(-32 85 86)"><ellipse fill="#a85736" cx="85" cy="86" rx="4.5" ry="3.2"/><path d="M83 85h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(22 79 79)"><ellipse fill="#a85736" cx="79" cy="79" rx="4.5" ry="3.2"/><path d="M77 78h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(47 86 94)"><ellipse fill="#a85736" cx="86" cy="94" rx="4.5" ry="3.2"/><path d="M84 93h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g><g transform="rotate(-23 98 93)"><ellipse fill="#a85736" cx="98" cy="93" rx="4.5" ry="3.2"/><path d="M96 92h2" stroke="#df8d57" stroke-width="1.2" stroke-linecap="round"/></g>
<path fill="#278555" d="M105 50c7-3 11 5 9 8 7 2 6 8 2 11 4 5-1 9-7 7-3 6-11 5-12-1-10-1-10-9-4-14-3-7 4-15 12-11Z"/>
<path fill="#83c968" d="M111 56q10-6 5 7 9 2-1 6l-11 5q-6-2-8-6-9-3-2-10 0-10 8-5 4-9 9 3Z"/>
<path d="M99 70l9-14m-4 8 7-2m-9 5-3-7" stroke="#429459" fill="none" stroke-width="1.5"/>
<circle cx="107" cy="69" r="7" fill="#e64a2c"/><circle cx="107" cy="69" r="4" fill="#ff8660"/><path d="m104 67 5 4m0-5-4 6" stroke="#ffd599" stroke-width="1.3"/>
<path fill="#d98029" d="M66 82q6-7 17-11l7 12-16 10Z"/><path fill="#f4a741" d="M65 78q7-7 17-11l8 12-17 10Z"/><path d="m72 77 4 6m2-10 4 6" stroke="#bf6c33" stroke-width="2" stroke-linecap="round"/>
<g fill="#fff"><path d="M45 43h2v12h2V43h2v12h2V43h2v14q0 5-3.5 6L53 96q-3 5-6 0l1.5-33Q45 62 45 57Z"/><path d="M130 63q-5-7 0-17t8 0q5 14-2 17l1 33q-3 5-6 0l1-33Z"/></g>
</g>
<g transform="translate(164 49)"><circle r="19" cy="6" fill="#072e5d" opacity=".65"/><circle r="19" fill="#f2f8ff"/><circle r="16" fill="#ffc04b"/><path d="M-14 5 Q-11-8-3-7T14-6A15 15 0 0 0-14 5" fill="#ea7e23"/><path fill="#ffdf81" d="m-10-2 8-3 3 9-8 2zm11 6 7-2 2 6-7 2z"/><path d="M4 0 14-24l7-3" fill="none" stroke="#347fbe" stroke-width="4.8" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 0 14-24l7-3" fill="none" stroke="#b0f6f8" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"/></g>
</svg>`;
const students = `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMaxYMax meet" viewBox="0 0 158 110">
<path fill="#155087" d="M0 110q11-26 36-35t35-32Q102 6 158 9v101Z"/>
<path fill="#286c9d" d="M3 110q27-20 66-25t89-42v67Z"/>
<path fill="#f7c676" d="M16 23q0-10 10-10h35q10 0 10 10v15q0 10-10 10H47L36 58V48H26q-10 0-10-10Z"/>
<circle cx="32" cy="30" r="3.5" fill="#033468"/><circle cx="44" cy="30" r="3.5" fill="#033468"/><circle cx="56" cy="30" r="3.5" fill="#033468"/>
<path fill="#092649" d="M95 28q11-19 27-5t7 27q-1 6 3 17H95q-7-22 0-39"/>
<circle cx="122" cy="12" r="10" fill="#092649"/><path d="M115 19q6 4 10 6" stroke="#efac47" stroke-width="3"/>
<path fill="#b46746" d="M95 32q0 19 7 21v11l11 5 6-9-5-7v-9q9-7 3-10l-6 4-6-13Z"/>
<path fill="#65c5be" d="M86 110q-3-37 12-50l5-2q9 8 13-1 21 6 26 53Z"/><path d="M102 58q-12 8-9 52m26-51q-14 4-9 51" fill="none" stroke="#ffe29d" stroke-width="6"/>
<path fill="#162c4f" d="M27 110q3-28 18-28 13-14 14-3 17 3 20 31Z"/><path fill="#eea36d" d="M43 74V62l15 1v13l5 5q-15 4-20-7Z"/><circle cx="52" cy="58" r="14" fill="#eea36d"/>
<path fill="#09274b" d="M34 64q-6-18 13-20 14-1 19 9-8 7-15 5 3 15-7 19Z"/>
<path fill="#ffc765" d="M18 110q4-25 23-32 12 5 20 0 12 5 15 32Z"/><path d="M29 83q12 5 14 27" fill="none" stroke="#fff1d6" stroke-width="6"/>
<path fill="#f7faff" d="m67 83 4-3 10 15-4 5Z"/><path d="M71 92q-9-2-6 4l14 14h12l-11-12Z" fill="#b46746"/>
<path d="M138 36h10m-5-5v10M77 14h7m-3.5-3.5v7" stroke="#aeeaff" stroke-width="2" stroke-linecap="round"/>
</svg>`;

/** As ilustrações só acompanham o texto. A situação também é lida pelo leitor de tela. */
export const RestaurantArt = memo(function RestaurantArt({
  asking,
}: {
  asking: boolean;
}) {
  return (
    <Frame
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <SvgXml
        xml={asking ? students : tray}
        width="100%"
        height="100%"
        accessible={false}
      />
    </Frame>
  );
});
