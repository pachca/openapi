import type { ComponentType } from "react";
import { Approval } from "./Approval";
import { Booking } from "./Booking";
import { ChartKinds } from "./ChartKinds";
import { ChatScreen } from "./ChatScreen";
import { Dashboard } from "./Dashboard";
import { FilterBar } from "./FilterBar";
import { FilteredList } from "./FilteredList";
import { FormWindow } from "./FormWindow";
import { RecordScreen } from "./RecordScreen";
import { RecordSheet } from "./RecordSheet";
import { SettingsScreen } from "./SettingsScreen";
import { Shell } from "./Shell";
import { SideMenu } from "./SideMenu";
import { StageBoard } from "./StageBoard";
import { States } from "./States";
import { TableScreen } from "./TableScreen";
import { Timeline } from "./Timeline";

/** Блоки экрана по порядку страницы «Блоки экрана». `screen`: блок рисует шапку экрана сам. */
export const BLOCKS: Record<string, { title: string; block: ComponentType; screen?: true }> = {
  Shell: { title: "Каркас с разделами", block: Shell, screen: true },
  SideMenu: { title: "Разделы в боковом меню", block: SideMenu },
  FilteredList: { title: "Список с фильтром", block: FilteredList },
  FilterBar: { title: "Строка фильтров", block: FilterBar },
  TableScreen: { title: "Таблица экраном", block: TableScreen },
  StageBoard: { title: "Доска по этапам", block: StageBoard },
  RecordScreen: { title: "Запись на экране", block: RecordScreen },
  RecordSheet: { title: "Запись в панели", block: RecordSheet },
  FormWindow: { title: "Окно с формой", block: FormWindow },
  Approval: { title: "Согласование", block: Approval },
  Dashboard: { title: "Экран статистики", block: Dashboard },
  ChartKinds: { title: "Виды графиков", block: ChartKinds },
  Booking: { title: "Бронь по часам", block: Booking },
  Timeline: { title: "Кто когда", block: Timeline },
  SettingsScreen: { title: "Настройки", block: SettingsScreen },
  ChatScreen: { title: "Переписка", block: ChatScreen },
  States: { title: "Состояния экрана", block: States },
};
