// The staff apps' dark mode (Partner and Admin): a soft slate (not black), plain cards, quiet green. Only the names that
// differ from the shared dark palette are set here.
import { darkColors, lightColors, type Palette } from './theme';

export const staffDarkColors: Palette = {
  ...darkColors,
  navy: '#f1f5f9',
  greenDark: '#6ad394',
  greenSoft: 'rgba(106,211,148,0.08)',
  greenTint: 'rgba(106,211,148,0.14)',
  greenBorder: 'rgba(106,211,148,0.26)',
  background: '#151c25',
  surface: '#1d2631',
  border: '#2b3541',
  track: '#3a4553',
  placeholder: '#25303c',
  text: '#e7ecf2',
  textSoft: '#c3ccd7',
  muted: '#8e9aa8',
  backdrop: 'rgba(5,8,12,0.6)',
};

export const staffPalettes = { light: lightColors, dark: staffDarkColors };
