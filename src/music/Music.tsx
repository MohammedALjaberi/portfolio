/**
 * Fetches the player when somebody asks for music. That can go wrong: the
 * connection drops, or a newer version of the site has replaced the file. The
 * page then carries on without it.
 */
import { useEffect, useState, type ComponentType } from "react";
import { toast } from "sonner";
import usePortfolioStore from "../store/usePortfolioStore";
import { TRANS } from "../constants/translations";

const Music = () => {
  const [Player, setPlayer] = useState<ComponentType>();

  useEffect(() => {
    let left = false;
    import("./MusicPlayer").then(
      (module) => {
        if (!left) setPlayer(() => module.default);
      },
      () => {
        if (left) return;
        const { language, setMusicOn } = usePortfolioStore.getState();
        setMusicOn(false);
        toast.error(TRANS[language].music.missing);
      },
    );
    return () => {
      left = true;
    };
  }, []);

  return Player ? <Player /> : null;
};

export default Music;
