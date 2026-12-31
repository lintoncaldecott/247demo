import { useState } from "react";
import { formatDate, dateInZone, formatHour, hourInZone } from "../../shared/time";
import { ApiFailure, book, cancel } from "../api";
import { forget, remember } from "../myBookings";

type Outcome = { name: string; text: string; cancelToken?: string };
type Props = { roomId: string; freeSlot?: string; zone: string; onChange: () => void };

export function RaceDemo({ roomId, freeSlot, zone, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [raced, setRaced] = useState<{ slot: string; outcomes: Outcome[] }>();
  const [problem, setProblem] = useState("");
  const winner = raced?.outcomes.find((outcome) => outcome.cancelToken);
  const slot = raced?.slot ?? freeSlot;

  async function race(slotStart: string) {
    setBusy(true);
    setRaced(undefined);
    // Both requests leave before either is answered. Only the database decides who wins.
    const outcomes = await Promise.all([attempt(roomId, slotStart, "Ann"), attempt(roomId, slotStart, "Ben")]);
    setRaced({ slot: slotStart, outcomes });
    setBusy(false);
    onChange();
  }

  async function undo(cancelToken: string) {
    setBusy(true);
    setProblem("");
    try {
      await cancel(cancelToken).catch((error: unknown) => {
        if (!(error instanceof ApiFailure && error.status === 404)) throw error;
      });
      forget(cancelToken);
      setRaced(undefined);
      onChange();
    } catch {
      setProblem("Could not undo that. Please try again.");
    }
    setBusy(false);
  }

  return (
    <section className="race" aria-labelledby="race-title">
      <h2 id="race-title">Try to double-book</h2>
      {slot ? (
        <p>
          Ann and Ben both ask for {formatHour(hourInZone(slot, zone))}, {formatDate(dateInZone(slot, zone))}, at the
          same moment.
        </p>
      ) : (
        <p>No free hours left to try this on.</p>
      )}
      <div role="status">
        {raced && (
          <dl>
            {raced.outcomes.map(({ name, text }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {problem && <p className="error">{problem}</p>}
      {winner ? (
        <button type="button" disabled={busy} onClick={() => undo(winner.cancelToken!)}>
          Undo
        </button>
      ) : (
        <button type="button" disabled={busy || !freeSlot} onClick={() => race(freeSlot!)}>
          Send two bookings at once
        </button>
      )}
    </section>
  );
}

async function attempt(roomId: string, slotStart: string, name: string): Promise<Outcome> {
  try {
    const { booked } = await book(roomId, { slotStart, firstName: name, idempotencyKey: crypto.randomUUID() });
    remember(roomId, booked);
    return { name, text: "201: booked", cancelToken: booked[0].cancelToken };
  } catch (error) {
    if (!(error instanceof ApiFailure)) return { name, text: "No answer from the server" };
    if (error.status === 409) return { name, text: "409: someone just took that hour" };
    return { name, text: `${error.status}: ${error.message}` };
  }
}
