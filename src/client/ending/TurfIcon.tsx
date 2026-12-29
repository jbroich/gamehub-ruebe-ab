/** The same flag as on the cards of the board and on the crates of the stage. */
export function TurfIcon({ isGift = false }: { isGift?: boolean }) {
  return (
    <svg
      className={isGift ? "turf-icon gift" : "turf-icon"}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path className="pole" d="M5 2v21" />
      <path className="cloth" d="m6 3 16 4-5 4 4 5-15-1z" />
    </svg>
  );
}
