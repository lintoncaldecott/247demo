import { useCallback, useEffect, useState } from "react";
import { VIEWING_ZONES } from "../../shared/rooms";
import { buildDays, cityOf, safeZone, type DayGroup } from "../../shared/time";
import type { RoomDetail } from "../../shared/types";
import { getRoom } from "../api";
import { HoursFilled } from "../components/HoursFilled";
import { HowThisWorks } from "../components/HowThisWorks";
import { LoadStatus } from "../components/LoadStatus";

export function RoomPage({ roomId }: { roomId: string }) {
  const [detail, setDetail] = useState<RoomDetail>();
  const [failed, setFailed] = useState(false);
  const [requestedZone, setRequestedZone] = useState(() => new URLSearchParams(location.search).get("tz"));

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
      {buildDays(room, viewingZone).map((day) => (
        <Day key={day.date} day={day} names={names} />
      ))}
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

function Day({ day, names }: { day: DayGroup; names: Map<string, string> }) {
  const headingId = `day-${day.date}`;
  return (
    <section aria-labelledby={headingId}>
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
          return (
            <li key={row.instant} className={name ? "taken" : "free"}>
              <span className="time">
                <span>{row.label}</span>
                {row.roomLabel && <small>{row.roomLabel}</small>}
              </span>
              <span className="who">{name ?? "free"}</span>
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
