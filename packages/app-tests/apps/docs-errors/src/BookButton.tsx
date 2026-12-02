import { useMutation } from "@pachca/app-react";
import { Button } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function BookButton({ room, slot }: { room: string; slot: string }) {
  const book = useMutation(api.bookings.book);
  // Пока бронь записывается, кнопка занята. Отказ «Это время уже занято» она покажет уведомлением
  return <Button onClick={() => book({ room, slot })}>Забронировать {slot}</Button>;
}
