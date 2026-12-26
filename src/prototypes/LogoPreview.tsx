const marks = [
  [
    "01",
    "Pulso",
    "M10 17H22L36 32 22 47H10L24 32ZM29 17H41L55 32 41 47H29L43 32Z",
    false,
  ],
  ["01S", "Pulso soft", "M16 20L28 32 16 44M36 20L48 32 36 44", true],
  [
    "06",
    "Impulso",
    "M9 22H20L29 32 20 42H9L18 32ZM25 15H39L55 32 39 49H25L41 32Z",
    false,
  ],
  ["06S", "Impulso soft", "M14 25L21 32 14 39M35 18L49 32 35 46", true],
  [
    "06S+",
    "Impulso soft · closer",
    "M18 25L25 32 18 39M31 18L45 32 31 46",
    true,
  ],
] as const;
export type LogoId = (typeof marks)[number][0];

export function LogoPreview({ id, size = 18 }: { id?: LogoId; size?: number }) {
  const [code, , d, soft] = marks.find((m) => m[0] === id) ?? marks[0];
  return (
    <svg
      aria-hidden="true"
      data-logo={code}
      width={size}
      height={size}
      viewBox="0 0 64 64"
    >
      <rect width="64" height="64" rx="19" fill="#ab96ff" />
      {soft ? (
        <path
          d={d}
          fill="none"
          stroke="#19172a"
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path d={d} fill="#19172a" />
      )}
    </svg>
  );
}

export function LogoPicker({
  value,
  change,
}: {
  value?: LogoId;
  change: (id: LogoId) => void;
}) {
  return (
    <>
      <h3>Header logo</h3>
      <div role="group" aria-label="Header logo" className="logo-picker">
        {marks.map(([id, name]) => (
          <button
            key={id}
            title={name}
            aria-label={name}
            aria-pressed={(value ?? "01") === id}
            onClick={() => change(id)}
          >
            <LogoPreview id={id} size={34} />
            {id}
          </button>
        ))}
      </div>
    </>
  );
}
