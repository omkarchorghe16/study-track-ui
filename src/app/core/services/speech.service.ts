import { Injectable, signal } from '@angular/core';
import { ReadingHighlight } from '../../shared/util/reading-highlight';
import { ReadingChunk, collectReading, isStillShown } from '../../shared/util/reading-text';

/** How fast to read; 1 is the voice's own speed. */
export const READING_SPEEDS: readonly number[] = [1, 1.25, 1.5];
const SPEED_KEY = 'study-track.reading-speed';

/**
 * Reads a part of the page aloud with the browser's own text-to-speech (Web Speech API), highlighting the sentence and the
 * word being spoken: free, no server, and nothing is sent by the app. Only one thing is read at a time; starting another
 * stops the first, and so does a change of the words still to be read.
 */
@Injectable({ providedIn: 'root' })
export class SpeechService {
  /** False in browsers without speech synthesis; the listen buttons are then hidden. */
  readonly supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  private readonly sourceState = signal<Element | null>(null);
  /** The part of the page being read now, or null. */
  readonly source = this.sourceState.asReadonly();
  private readonly pausedState = signal(false);
  readonly paused = this.pausedState.asReadonly();
  private readonly speedState = signal(savedSpeed());
  /** Remembered in this browser. */
  readonly speed = this.speedState.asReadonly();

  private readonly highlight = new ReadingHighlight();
  private chunks: ReadingChunk[] = [];
  private position = 0;
  /**
   * The piece being spoken; events of any other are ignored. Holding it also stops a browser from dropping it and never
   * reporting its end.
   */
  private current: SpeechSynthesisUtterance | null = null;
  private observer?: MutationObserver;

  constructor() {
    if (this.supported) {
      // The voice outlives the page in some browsers.
      window.addEventListener('pagehide', () => this.stop());
    }
  }

  /** Reads the words shown in this element, replacing anything being read. */
  read(source: Element): void {
    this.stop();
    if (!this.supported) {
      return;
    }
    this.chunks = collectReading(source);
    if (!this.chunks.length) {
      return;
    }
    this.sourceState.set(source);
    this.observer = new MutationObserver(() => {
      if (!this.chunks.slice(this.position).every(isStillShown)) {
        this.stop();
      }
    });
    this.observer.observe(source, { childList: true, characterData: true, subtree: true });
    this.speakFrom(0);
  }

  /** Stops the voice and keeps the place. The browser's own pause does not work with every voice. */
  pause(): void {
    if (this.source()) {
      this.silence();
      this.pausedState.set(true);
    }
  }

  /** Goes on with the piece it was paused in, from its start. */
  resume(): void {
    if (this.paused()) {
      this.pausedState.set(false);
      this.speakFrom(this.position);
    }
  }

  /** While reading, the current piece starts again at the new speed. */
  setSpeed(speed: number): void {
    this.speedState.set(speed);
    try {
      localStorage.setItem(SPEED_KEY, String(speed));
    } catch {
      // Not remembered, which is all that is lost.
    }
    if (this.source() && !this.paused()) {
      this.silence();
      this.speakFrom(this.position);
    }
  }

  stop(): void {
    this.silence();
    this.pausedState.set(false);
    this.observer?.disconnect();
    this.highlight.clear();
    this.chunks = [];
    this.sourceState.set(null);
  }

  private silence(): void {
    this.current = null;
    if (this.supported) {
      window.speechSynthesis.cancel();
    }
  }

  private speakFrom(position: number): void {
    const chunk = this.chunks[position];
    if (!chunk || !isStillShown(chunk)) {
      this.stop();
      return;
    }
    this.position = position;
    this.highlight.showChunk(chunk);
    const utterance = new SpeechSynthesisUtterance(chunk.text);
    utterance.rate = this.speed();
    const whileCurrent = (then: () => void) => {
      if (this.current === utterance) {
        then();
      }
    };
    // Not every voice reports its words; the sentence stays highlighted then.
    utterance.onboundary = (event) =>
      whileCurrent(() => {
        if (event.name !== 'sentence') {
          this.highlight.showWord(chunk, event.charIndex, event.charLength);
        }
      });
    utterance.onend = () => whileCurrent(() => this.speakFrom(position + 1));
    utterance.onerror = () => whileCurrent(() => this.stop());
    this.current = utterance;
    window.speechSynthesis.speak(utterance);
  }
}

function savedSpeed(): number {
  try {
    const saved = Number(localStorage.getItem(SPEED_KEY));
    return READING_SPEEDS.includes(saved) ? saved : 1;
  } catch {
    return 1;
  }
}
