import { useCallback, useEffect, useRef, useState } from "react";
import { VIEWING_ZONES } from "../../shared/rooms";
import {
  buildDays,
  cityOf,
  formatTime,
  safeZone,
  slotsFor,
  type DayGroup,
} from "../../shared/time";
import type { BookResponse, RoomDetail } from "../../shared/types";
import { cancel, getRoom } from "../api";
import { BookDialog } from "../components/BookDialog";
import { HoursFilled } from "../components/HoursFilled";
import { HowThisWorks } from "../components/HowThisWorks";
import { LoadStatus } from "../components/LoadStatus";
import { Message } from "../components/Message";
import { RaceDemo } from "../components/RaceDemo";
import { describeBooking } from "../messages";
import { forget, remember, tokenFor } from "../myBookings";

type Slot = { instant: string; title: string }; // title: "2am, Sun 28 March"

export function RoomPage({ roomId }: { roomId: string }) {
  const [detail, setDetail] = useState<RoomDetail>();
  const [failed, setFailed] = useState(false);
  const [requestedZone, setRequestedZone] = useState(() => new URLSearchParams(location.search).get("tz"));
  const [choosing, setChoosing] = useState<Slot>();
  const [message, setMessage] = useState("");

  const latestLoad = useRef(0);
  const lastSlot = useRef("");

  const load = useCallback(() => {
    setFailed(false);
    // Answers can arrive out of order. Only the newest request may change the page.
    const thisLoad = ++latestLoad.current;
    getRoom(roomId).then(
      (answer) => {
        if (thisLoad === latestLoad.current) setDetail(answer);
      },
      () => {
        if (thisLoad !== latestLoad.current) return;
        setDetail(undefined);
        setFailed(true);
      },
    );
  }, [roomId]);
  useEffect(load, [load]);
  useEffect(() => {
    if (detail) document.title = `${detail.room.name} | Booking demo`;
  }, [detail]);

  function dismiss() {
    setMessage("");
    document.getElementById(lastSlot.current)?.focus();
  }

  if (!detail) {
    return (
      <main>
        <BackLink />
        <LoadStatus failed={failed} onRetry={load} />
        <Message text={message} onDismiss={dismiss} />
      </main>
    );
  }

  const { room, bookings } = detail;
  const viewingZone = safeZone(requestedZone ?? undefined, room.zone);
  const bySlot = new Map(bookings.map((booking) => [booking.slotStart, booking]));

  function chooseZone(zone: string) {
    // Kept in the address so a shared link opens in the same view.
    history.replaceState(null, "", `?${new URLSearchParams({ tz: zone })}`);
    setRequestedZone(zone);
  }

  function onBook(slot: Slot) {
    lastSlot.current = slot.instant;
    setChoosing(slot);
  }

  function onBooked(slot: Slot, everyDay: boolean, response: BookResponse) {
    remember(response.booked);
    setChoosing(undefined);
    setMessage(everyDay ? describeBooking(room, slot.instant, response, viewingZone) : `Booked ${slot.title}.`);
    load();
  }

  function onTaken(text: string) {
    setChoosing(undefined);
    setMessage(text);
    load();
  }

  async function onCancel(slot: Slot, token: string) {
    lastSlot.current = slot.instant;
    try {
      await cancel(token);
    } catch {
      setMessage(`Could not cancel ${slot.title}. Please try again.`);
      return;
    }
    forget(token);
    setMessage(`Cancelled ${slot.title}.`);
    load();
  }

  return (
    <main>
      <BackLink />
      <header>
        <h1>{room.name}</h1>
        <p>
          {room.host} · {cityOf(room.zone)} time
        </p>
        <p className="viewing">
          <label htmlFor="viewing-zone">Viewing in</label>
          <select id="viewing-zone" value={viewingZone} onChange={(event) => chooseZone(event.target.value)}>
            {zoneOptions(viewingZone).map(({ zone, label }) => (
              <option key={zone} value={zone}>
                {label}
              </option>
            ))}
          </select>
        </p>
        <HoursFilled room={room} />
      </header>
      <HowThisWorks roomId={room.id} />
      <RaceDemo
        roomId={room.id}
        freeSlot={slotsFor(room).find((instant) => !bySlot.has(instant))}
        zone={viewingZone}
        onChange={load}
      />
      {buildDays(room, viewingZone).map((day) => (
        <Day key={day.date} day={day} bySlot={bySlot} onBook={onBook} onCancel={onCancel} />
      ))}
      <Message text={message} onDismiss={dismiss} />
      {choosing && (
        <BookDialog
          roomId={room.id}
          slotStart={choosing.instant}
          title={choosing.title}
          roomTime={
            viewingZone === room.zone
              ? undefined
              : `${formatTime(choosing.instant, room.zone)} ${cityOf(room.zone)} time`
          }
          onBooked={(everyDay, response) => onBooked(choosing, everyDay, response)}
          onTaken={onTaken}
          onClose={() => setChoosing(undefined)}
        />
      )}
    </main>
  );
}

function BackLink() {
  return (
    <nav>
      <a href="/">All rooms</a>
    </nav>
  );
}

type DayProps = {
  day: DayGroup;
  bySlot: Map<string, RoomDetail["bookings"][number]>;
  onBook: (slot: Slot) => void;
  onCancel: (slot: Slot, token: string) => void;
};

function Day({ day, bySlot, onBook, onCancel }: DayProps) {
  const headingId = `day-${day.date}`;
  return (
    <section className="day" aria-labelledby={headingId}>
      <h2 id={headingId}>
        {day.heading} {day.tag && <span className="tag">{day.tag}</span>}
      </h2>
      <ul className="hours">
        {day.rows.map((row) => {
          if (row.kind === "clock-change") {
            return (
              <li key="clock-change" className="clock-change">
                {row.text}
              </li>
            );
          }
          const booking = bySlot.get(row.instant);
          const token = booking && tokenFor(booking.id);
          const slot = { instant: row.instant, title: `${row.label}, ${day.heading}` };
          return (
            <li key={row.instant} className={booking ? "taken" : "free"}>
              <span className="time">
                <span>{row.label}</span>
                {row.roomLabel && <small>{row.roomLabel}</small>}
              </span>
              <span className="who">{booking ? `${booking.firstName}${token ? " (you)" : ""}` : "free"}</span>
              {!booking && (
                <button id={row.instant} type="button" aria-label={`Book ${slot.title}`} onClick={() => onBook(slot)}>
                  Book
                </button>
              )}
              {token && (
                <button
                  id={row.instant}
                  type="button"
                  aria-label={`Cancel ${slot.title}`}
                  onClick={() => onCancel(slot, token)}
                >
                  Cancel
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function zoneOptions(viewingZone: string): { zone: string; label: string }[] {
  const options = [...VIEWING_ZONES];
  const listed = (zone: string) => options.some((option) => option.zone === zone);
  const device = safeZone(Intl.DateTimeFormat().resolvedOptions().timeZone, "");
  if (device && !listed(device)) options.push({ zone: device, label: `My device (${device})` });
  // A shared link can name any zone the browser knows.
  if (!listed(viewingZone)) options.push({ zone: viewingZone, label: cityOf(viewingZone) });
  return options;
}
