import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { cleanFirstName } from "../../shared/names";
import type { BookResponse } from "../../shared/types";
import { ApiFailure, book } from "../api";

type Props = {
  roomId: string;
  slotStart: string;
  title: string;
  roomTime?: string; // given when the viewer's clock differs from the room's
  onBooked: (everyDay: boolean, response: BookResponse) => void;
  onTaken: (message: string) => void;
  onClose: () => void;
};

export function BookDialog({ roomId, slotStart, title, roomTime, onBooked, onTaken, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  // If the answer is lost and the visitor presses Book again, the same key lets the server
  // recognise the request and not book twice. Changing the form makes it a new request.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const [everyDay, setEveryDay] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [problem, setProblem] = useState("");
  const [sending, setSending] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close(); // closing, not just removing, gives focus back to the Book button
  }, []);

  function changeName(value: string) {
    setName(value);
    setIdempotencyKey(crypto.randomUUID());
  }
  function changeEveryDay(value: boolean) {
    setEveryDay(value);
    setIdempotencyKey(crypto.randomUUID());
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const firstName = cleanFirstName(name);
    setNameError(!firstName);
    if (!firstName || sending) return;

    setProblem("");
    setSending(true);
    try {
      onBooked(everyDay, await book(roomId, { slotStart, firstName, idempotencyKey, everyDay }));
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 409) return onTaken(error.message);
      const answered = error instanceof ApiFailure && error.status < 500;
      setProblem(answered ? error.message : "Could not reach the prayer room. Press Book to try again.");
      setSending(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="book-title" onCancel={onClose}>
      <form onSubmit={onSubmit} noValidate>
        <h2 id="book-title">Book {title}</h2>
        <label htmlFor="first-name">First name</label>
        <input
          id="first-name"
          type="text"
          autoComplete="given-name"
          maxLength={20}
          value={name}
          onChange={(event) => changeName(event.target.value)}
          aria-invalid={nameError}
          aria-describedby={nameError ? "name-error name-hint" : "name-hint"}
        />
        {nameError && (
          <p id="name-error" className="error" role="alert">
            Please use letters only, up to 20.
          </p>
        )}
        <p id="name-hint" className="hint">
          First name only, please. This is a public demo.
        </p>
        <fieldset>
          <legend>Which hours?</legend>
          <label>
            <input type="radio" name="repeat" checked={!everyDay} onChange={() => changeEveryDay(false)} /> Just this hour
          </label>
          <label>
            <input type="radio" name="repeat" checked={everyDay} onChange={() => changeEveryDay(true)} /> This hour every
            day
          </label>
          {roomTime && <p className="hint">Every day means {roomTime}, the room’s own clock.</p>}
        </fieldset>
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={sending}>
            Book
          </button>
        </div>
      </form>
    </dialog>
  );
}
