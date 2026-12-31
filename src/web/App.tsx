import { useEffect, useState, type MouseEvent } from "react";
import { findRoom } from "../shared/rooms";
import { Disclaimer } from "./components/Disclaimer";
import { RoomList } from "./pages/RoomList";
import { RoomPage } from "./pages/RoomPage";

export function App() {
  const [path, setPath] = useState(location.pathname);

  useEffect(() => {
    const onPopState = () => setPath(location.pathname);
    addEventListener("popstate", onPopState);
    return () => removeEventListener("popstate", onPopState);
  }, []);

  // Two pages do not need a router: links stay ordinary links, and plain clicks on them
  // are handled here. Modified clicks and other sites are left to the browser.
  function onClick(event: MouseEvent) {
    const link = (event.target as Element).closest("a");
    if (!link || link.origin !== location.origin) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState(null, "", link.href);
    setPath(location.pathname);
    scrollTo(0, 0);
  }

  return (
    <div className="page" onClick={onClick}>
      <Page path={path} />
      <Disclaimer />
    </div>
  );
}

function Page({ path }: { path: string }) {
  if (path === "/") return <RoomList />;
  const roomId = path.match(/^\/rooms\/([^/]+)\/?$/)?.[1];
  if (roomId && findRoom(roomId)) return <RoomPage key={roomId} roomId={roomId} />;
  return (
    <main>
      <h1>Page not found</h1>
      <p>
        <a href="/">See all rooms</a>
      </p>
    </main>
  );
}
