import { Jukebox } from './jukebox';
import { VideoPlayer } from './video';

/** One player for the whole page, so sound unlocked by the tap on the main menu carries over to the screen. */
export const jukebox = new Jukebox();

/** And one for links to YouTube, which cannot go through the first. */
export const videos = new VideoPlayer();
jukebox.onDuck = (level) => videos.duck(level);
