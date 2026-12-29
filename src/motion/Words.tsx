import { Fragment } from "react";

const LATIN = /[A-Za-z]/;
const ARABIC = /[\u0600-\u06FF]/;

/**
 * Split text into animatable pieces. Each piece becomes its own box, and boxes
 * in a right-to-left paragraph are laid out right-to-left, so runs of Latin
 * words inside Arabic text have to stay together or they'd read backwards.
 */
function pieces(text: string) {
  const arabic = ARABIC.test(text);
  const out: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const previous = out[out.length - 1];
    if (arabic && previous && LATIN.test(word) && LATIN.test(previous)) {
      out[out.length - 1] = `${previous} ${word}`;
    } else {
      out.push(word);
    }
  }
  return out;
}

export function Words({ text }: { text: string }) {
  return pieces(text).map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="word">{word}</span>
    </Fragment>
  ));
}

/**
 * Letters for Latin text; whole words for Arabic, whose letters are joined and
 * would lose their shapes if they were pulled apart. Label the parent for
 * screen readers: this markup is hidden from them.
 *
 * `data-text` renders an invisible copy that holds each word's final size, so
 * animating the letters' weight can't re-wrap the text and move the page.
 */
export function Letters({ text }: { text: string }) {
  if (ARABIC.test(text)) {
    return (
      <span aria-hidden="true">
        <Words text={text} />
      </span>
    );
  }
  return (
    <span aria-hidden="true">
      {pieces(text).map((word, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="letters" data-text={word}>
            <span>
              {[...word].map((letter, j) => (
                <span key={j} className="letter">
                  {letter}
                </span>
              ))}
            </span>
          </span>
        </Fragment>
      ))}
    </span>
  );
}
