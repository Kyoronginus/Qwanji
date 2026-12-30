import wordmarkImg from "./Qwanji.svg";
import wordmarkWhiteImg from "./Qwanji-white.svg";
import fudemaruBook from "./fudemaru/Fudemaru · Holding a book.png";
import fudemaruGlasses from "./fudemaru/Fudemaru · Wearing glasses.png";
import fudemaruCheering from "./fudemaru/Fudemaru · Cheering.png";
import fudemaruWaving from "./fudemaru/Fudemaru · Waving.png";
import fudemaruHappy from "./fudemaru/Fudemaru · Happy.png";
import fudemaruConfused from "./fudemaru/Fudemaru · Confused.png";

export const WORDMARK_SRC = wordmarkImg;
export const WORDMARK_WHITE_SRC = wordmarkWhiteImg;

export const FUDEMARU = {
  book: fudemaruBook,
  glasses: fudemaruGlasses,
  cheering: fudemaruCheering,
  waving: fudemaruWaving,
  happy: fudemaruHappy,
  confused: fudemaruConfused,
} as const;
