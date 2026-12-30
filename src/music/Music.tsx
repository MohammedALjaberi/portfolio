/**
 * Fetches the controls and everything behind them when somebody asks for music.
 * That can go wrong: the connection drops, or a newer version of the site has
 * replaced the file. The page then carries on without it.
 */
import { useEffect, useState, type ComponentType } from "react";
import { toast } from "sonner";
import usePortfolioStore from "../store/usePortfolioStore";
import { TRANS } from "../constants/translations";
import { stopMusic } from "./sound";

const giveUp = () => {
  stopMusic();
  toast.error(TRANS[usePortfolioStore.getState().language].music.missing);
};

const Music = () => {
  const [Player, setPlayer] = useState<ComponentType<{ onFail: () => void }>>();

  useEffect(() => {
    let left = false;
    import("./MusicPlayer").then(
      (module) => !left && setPlayer(() => module.default),
      () => !left && giveUp(),
    );
    return () => {
      left = true;
    };
  }, []);

  return Player ? <Player onFail={giveUp} /> : null;
};

export default Music;
