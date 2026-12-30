/**
 * The song itself: song.mp3 or song.m4a in this folder. Without one the site has
 * no music, and no button for it either. It is only downloaded by visitors who
 * ask for it.
 */
import { gsap } from "../motion/gsap";
import usePortfolioStore from "../store/usePortfolioStore";

const files = import.meta.glob<string>("./song.{mp3,m4a}", { eager: true, query: "?url", import: "default" });

export const songFile: string | undefined = Object.values(files)[0];

/** The developer always gets the button: it says what is missing. */
export const hasMusic = songFile !== undefined || import.meta.env.DEV;

export const sound = new Audio();
let fade: gsap.core.Tween | undefined;

/** If the browser doesn't allow it, it stays paused, and the controls show that. */
export const playSound = () => void sound.play().catch(() => {});

/** To be called straight from a click, because that is when browsers allow sound. */
export function startMusic() {
  fade?.kill();
  if (songFile) {
    sound.src = songFile;
    sound.volume = 1;
    playSound();
  }
  usePortfolioStore.getState().setMusicOn(true);
}

export function stopMusic() {
  usePortfolioStore.getState().setMusicOn(false);
  fade = gsap.to(sound, {
    volume: 0,
    duration: 0.6,
    onComplete: () => {
      sound.pause();
      // Don't go on downloading what nobody is going to hear.
      sound.removeAttribute("src");
      sound.load();
    },
  });
}
