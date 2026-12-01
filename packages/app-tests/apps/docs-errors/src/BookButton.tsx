import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function BookButton({ room, slot }: { room: string; slot: string }) {
  const book = useMutation(api.bookings.book);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setPending(true);
    setError("");
    try {
      await book({ room, slot });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <div>
      <button disabled={pending} onClick={submit}>
        Забронировать {slot}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
