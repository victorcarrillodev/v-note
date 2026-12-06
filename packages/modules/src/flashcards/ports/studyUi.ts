import type { Flashcard } from "../domain/cards";
import type { CardState } from "../domain/schedule";

export type StudyCard = Flashcard & { pageId: string; pageTitle: string };

/** Lo que la UI de repaso necesita del espacio de trabajo; el controlador del espacio la cumple. */
export type StudyUiPort = {
  listFlashcards(): Promise<StudyCard[]>;
  saveFlashcard(pageId: string, blockId: string, state: CardState): Promise<unknown>;
};
