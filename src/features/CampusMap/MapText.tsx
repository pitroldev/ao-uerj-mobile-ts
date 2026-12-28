import React from 'react';
import { Path, Text as SvgText } from 'react-native-svg';
import { useTheme } from 'styled-components/native';
import { OUTLINED_GLYPHS, type IconName } from '@components/ui';

/** Um glifo do Material Symbols centrado num ponto. */
export function MapGlyph({
  name,
  x,
  y,
  size,
  color,
}: {
  name: IconName;
  x: number;
  y: number;
  size: number;
  color: string;
}) {
  return (
    <Path
      d={OUTLINED_GLYPHS[name]}
      fill={color}
      transform={`translate(${x - size / 2} ${y + size / 2}) scale(${size / 960})`}
    />
  );
}

/** Um texto com o contorno claro que o separa do desenho. */
export function HaloText({
  x,
  y,
  size,
  color,
  halo,
  children,
}: {
  x: number;
  /** O meio da altura do texto. */
  y: number;
  size: number;
  color: string;
  halo: string;
  children: string;
}) {
  const fonts = useTheme().fonts;
  const text = {
    x,
    y: y + size * 0.36,
    fontFamily: fonts.semibold,
    fontSize: size,
    textAnchor: 'middle' as const,
  };
  return (
    <>
      <SvgText
        {...text}
        fill={halo}
        stroke={halo}
        strokeWidth={3}
        strokeLinejoin="round"
      >
        {children}
      </SvgText>
      <SvgText {...text} fill={color}>
        {children}
      </SvgText>
    </>
  );
}
