import { useCallback, useEffect, useState } from "react";
import { VIEWING_ZONES } from "../../shared/rooms";
import {
  buildDays,
  cityOf,
  formatHour,
  hourInZone,
  safeZone,
  slotsFor,
  type DayGroup,
} from "../../shared/time";
import type { BookResponse, RoomDetail } from "../../shared/types";
import { ApiFailure, cancel, getRoom } from "../api";
import { BookDialog } from "../components/BookDialog";
import { HoursFilled } from "../components/HoursFilled";
import { HowThisWorks } from "../components/HowThisWorks";
import { LoadStatus } from "../components/LoadStatus";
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

  const load = useCallback(() => {
    setFailed(false);
    return getRoom(roomId).then(setDetail, () => {
      setDetail(undefined);
      setFailed(true);
    });
  }, [roomId]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (detail) document.title = `${detail.room.name} | Booking demo`;
  }, [detail]);

  if (!detail) {
    return (
      <main>
        <BackLink />
        <LoadStatus failed={failed} onRetry={load} />
      </main>
    );
  }

  const { room, bookings } = detail;
  const viewingZone = safeZone(requestedZone ?? undefined, room.zone);
  const names = new Map(bookings.map((booking) => [booking.slotStart, booking.firstName]));

  function chooseZone(zone: string) {
    // Kept in the address so a shared link opens in the same view.
    history.replaceState(null, "", `?${new URLSearchParams({ tz: zone })}`);
    setRequestedZone(zone);
  }

  function onBooked(slot: Slot, everyDay: boolean, response: BookResponse) {
    remember(room.id, response.booked);
    setChoosing(undefined);
    setMessage(everyDay ? describeBooking(room, slot.instant, response, viewingZone) : `Booked ${slot.title}.`);
    void load();
  }

  function onTaken(text: string) {
    setChoosing(undefined);
    setMessage(text);
    void load();
  }

  async function onCancel(slot: Slot, token: string) {
    try {
      await cancel(token);
    } catch (error) {
      // A 404 means the booking has already gone, for example in the daily reset.
      if (!(error instanceof ApiFailure && error.status === 404)) {
        setMessage(`Could not cancel ${slot.title}. Please try again.`);
        return;
      }
    }
    forget(token);
    setMessage(`Cancelled ${slot.title}.`);
    void load();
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
        freeSlot={slotsFor(room).find((instant) => !names.has(instant))}
        zone={viewingZone}
        onChange={load}
      />
      {buildDays(room, viewingZone).map((day) => (
        <Day key={day.date} roomId={room.id} day={day} names={names} onBook={setChoosing} onCancel={onCancel} />
      ))}
      <div className="message" role="status">
        {message && (
          <>
            <p>{message}</p>
            <button type="button" onClick={() => setMessage("")}>
              Dismiss
            </button>
          </>
        )}
      </div>
      {choosing && (
        <BookDialog
          roomId={room.id}
          slotStart={choosing.instant}
          title={choosing.title}
          roomTime={
            viewingZone === room.zone
              ? undefined
              : `${formatHour(hourInZone(choosing.instant, room.zone))} ${cityOf(room.zone)} time`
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
  roomId: string;
  day: DayGroup;
  names: Map<string, string>;
  onBook: (slot: Slot) => void;
  onCancel: (slot: Slot, token: string) => void;
};

function Day({ roomId, day, names, onBook, onCancel }: DayProps) {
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
          const name = names.get(row.instant);
          const token = name && tokenFor(roomId, row.instant);
          const slot = { instant: row.instant, title: `${row.label}, ${day.heading}` };
          return (
            <li key={row.instant} className={name ? "taken" : "free"}>
              <span className="time">
                <span>{row.label}</span>
                {row.roomLabel && <small>{row.roomLabel}</small>}
              </span>
              <span className="who">{name ? `${name}${token ? " (you)" : ""}` : "free"}</span>
              {!name && (
                <button type="button" aria-label={`Book ${slot.title}`} onClick={() => onBook(slot)}>
                  Book
                </button>
              )}
              {token && (
                <button type="button" aria-label={`Cancel ${slot.title}`} onClick={() => onCancel(slot, token)}>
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
