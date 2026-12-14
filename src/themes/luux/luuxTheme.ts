import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';

const family = {family: 'Pretendard', fallbacks: '"Apple SD Gothic Neo", sans-serif'};
export const colorModes = ['dark'];
export const luuxTheme = defineTheme({
  name: 'luux',
  extends: neutralTheme,
  typography: {body: family, heading: family},
  motion: {fast: 130, medium: 230, ratio: 1.6, character: 'standard'},
  radius: {base: 12, multiplier: 1.5},
  tokens: {
    '--color-accent': ['#286cdb', '#73afff'],
  },
});
