export function LoadStatus({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (!failed) return <p role="status">Opening the prayer room…</p>;
  return (
    <div role="alert">
      <p>Could not reach the prayer room.</p>
      <button type="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
