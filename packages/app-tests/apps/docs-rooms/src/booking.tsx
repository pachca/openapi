import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, today } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { blank, NewBooking, type BookingValues } from "./BookingForm";
import { FreeRooms } from "./FreeRooms";

type Places = NonNullable<(typeof api.offices.list)["_return"]>;

interface Booking {
  places: Places | undefined;
  office: Places["offices"][number] | undefined;
  pickOffice: (id: string) => void;
  date: string;
  setDate: (date: string) => void;
  /** Открыть форму брони: без черновика с первой переговоркой офиса на выбранный день */
  book: (draft?: BookingValues) => void;
  /** Открыть поиск свободной переговорки */
  find: () => void;
}

const Context = createContext<Booking | null>(null);

/** Офис, день и окна брони общие для разделов: кнопки «Найти свободную» и «Забронировать» стоят в шапке приложения. */
export function BookingProvider({ children }: { children: ReactNode }) {
  const placesResult = useQuery(api.offices.list);
  const [officeId, setOfficeId] = useState("");
  const [date, setDate] = useState(today());
  const [draft, setDraft] = useState<BookingValues>();
  const [finding, setFinding] = useState(false);
  // Пока не выбрали, первый офис
  if (placesResult && placesResult.isErr()) return <ErrorScreen error={placesResult.error} />;
  const places = placesResult?.value;
  const office = places?.offices.find((o) => String(o._id) === officeId) ?? places?.offices[0];
  const book = (next?: BookingValues) => {
    const room = office?.rooms[0];
    if (next) setDraft(next);
    else if (room) setDraft(blank({ room: String(room._id), date: date < today() ? today() : date }));
  };
  return (
    <Context.Provider value={{ places, office, pickOffice: setOfficeId, date, setDate, book, find: () => setFinding(true) }}>
      {children}
      {draft && office && (
        <NewBooking
          initial={draft}
          rooms={office.rooms}
          onClose={(added) => {
            setDraft(undefined);
            // Календарь переходит к дню новой брони
            if (added) setDate(added.date);
          }}
        />
      )}
      {finding && office && (
        <FreeRooms
          office={office._id}
          onPick={(picked) => {
            setFinding(false);
            setDraft(picked);
          }}
          onClose={() => setFinding(false)}
        />
      )}
    </Context.Provider>
  );
}

export function useBooking(): Booking {
  const value = useContext(Context);
  if (!value) throw new Error("useBooking вне BookingProvider");
  return value;
}
