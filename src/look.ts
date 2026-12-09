// How the prompter looks. Shared by the controller's stage and every prompter window.

export type Side = 'left' | 'right' | 'top' | 'none';
export type View = 'cue' | 'scroll';
export type Theme = 'pan' | 'black';

export interface Look {
  view: View;
  /** Text size in px. */
  size: number;
  /** Text column width, % of the screen. */
  width: number;
  /** Eye line, % from the top: where the line you're reading sits. */
  eye: number;
  theme: Theme;
  mirror: boolean;
  flip: boolean;
  /** Push the text toward the camera it's meant for. */
  lean: boolean;
  /** Show directions on the prompter. */
  dirs: boolean;
  /** Full-screen flash on the clap. */
  flash: boolean;
  /** Where each camera sits around the screen. */
  sides: Record<string, Side>;
}

export const LOOK: Look = {
  view: 'cue', size: 64, width: 84, eye: 42, theme: 'pan',
  mirror: false, flip: false, lean: true, dirs: true, flash: true, sides: {},
};

/** Camera A on the left and B on the right unless set otherwise. */
export function sideOf(look: Look, cam: string, cams: readonly string[]): Side {
  const s = look.sides[cam];
  if (s) return s;
  const i = cams.indexOf(cam);
  return i === 0 ? 'left' : i === 1 ? 'right' : 'none';
}

/** Role colours, readable on both the pan and the black theme. Tomato is kept for cues. */
export const ROLE_COLORS = ['#f6efe2', '#ffb347', '#9fd8a8', '#9cc8ff', '#f5a7b8', '#e3d77a'];
export const roleColor = (i: number): string => ROLE_COLORS[i % ROLE_COLORS.length];
