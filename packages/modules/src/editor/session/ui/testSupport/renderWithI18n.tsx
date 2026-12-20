// Utilidad de PRUEBA: renderiza con los textos de los módulos que usa la superficie de edición (sin depender del shell).
import type { ReactElement } from "react";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { editorEsMX, editorEn } from "../../../index";
import { unsplashEsMX } from "@vnote/modules/unsplash";
import { chartsEsMX, chartsEn } from "@vnote/modules/charts";
import { remindersEsMX } from "@vnote/modules/reminders";
import { planningEsMX } from "@vnote/modules/content";
import { assetsEsMX } from "@vnote/modules/content";
import { appEsMX } from "@vnote/shared/i18n";
import { feedbackEsMX } from "@vnote/shared/feedback";
import { tagsEsMX } from "@vnote/modules/tags";
import { workspacesEsMX } from "@vnote/modules/workspaces";
import { captureEsMX } from "@vnote/modules/capture";
import { pagesEsMX, historyEsMX, historyEn } from "@vnote/modules/content";
import { settingsEsMX } from "@vnote/modules/settings";
import { unsplashEn } from "@vnote/modules/unsplash";
import { remindersEn } from "@vnote/modules/reminders";
import { planningEn } from "@vnote/modules/content";
import { assetsEn } from "@vnote/modules/content";
import { appEn } from "@vnote/shared/i18n";
import { feedbackEn } from "@vnote/shared/feedback";
import { tagsEn } from "@vnote/modules/tags";
import { workspacesEn } from "@vnote/modules/workspaces";
import { captureEn } from "@vnote/modules/capture";
import { pagesEn } from "@vnote/modules/content";
import { settingsEn } from "@vnote/modules/settings";
import { diagramsEsMX, diagramsEn } from "@vnote/modules/diagrams";

const es = { ...chartsEsMX, ...unsplashEsMX, ...remindersEsMX, ...planningEsMX, ...assetsEsMX, ...appEsMX, ...feedbackEsMX, ...tagsEsMX, ...workspacesEsMX, ...captureEsMX, ...pagesEsMX, ...settingsEsMX, ...historyEsMX, ...diagramsEsMX, ...editorEsMX };
const en = { ...chartsEn, ...unsplashEn, ...remindersEn, ...planningEn, ...assetsEn, ...appEn, ...feedbackEn, ...tagsEn, ...workspacesEn, ...captureEn, ...pagesEn, ...settingsEn, ...historyEn, ...diagramsEn, ...editorEn };

export const renderWithI18n = (ui: ReactElement, lng?: string): ReturnType<typeof renderWithDictionaries> => renderWithDictionaries(ui, { "es-MX": es, en }, lng);
