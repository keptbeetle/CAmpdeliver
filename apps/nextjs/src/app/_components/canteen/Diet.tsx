const options = ["veg", "nonVeg"] as const;
export type Diet = (typeof options)[number];
export function FoodLabel({
  diet,
  pure = false,
}: {
  diet: Diet | null;
  pure?: boolean;
}) {
  if (diet !== "veg" && diet !== "nonVeg")
    return <span className="text-muted-foreground text-xs">Unlabelled</span>;
  return (
    <span
      className={
        diet === "veg"
          ? "inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-900"
          : "inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-1 text-xs font-semibold text-orange-950"
      }
    >
      <span
        aria-hidden
        className="inline-flex size-4 items-center justify-center rounded-sm border border-current"
      >
        {diet === "veg" ? "●" : "▲"}
      </span>
      {pure ? "Pure veg" : diet === "veg" ? "Veg" : "Non-veg"}
    </span>
  );
}
export function FoodFilters({
  value,
  onChange,
}: {
  value: Diet | null;
  onChange: (next: Diet | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          className="min-h-12 cursor-pointer rounded-full border border-zinc-600 px-3 text-white aria-pressed:border-white aria-pressed:bg-zinc-700"
          onClick={() => onChange(value === option ? null : option)}
        >
          <FoodLabel diet={option} /> {value === option ? "✓" : null}
        </button>
      ))}
    </div>
  );
}
export function FoodSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: Diet | null;
  onChange: (next: Diet) => void;
  label: string;
  disabled: boolean;
}) {
  return (
    <select
      aria-label={label}
      required
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => {
        const v = e.target.value;
        if (v === "veg" || v === "nonVeg") onChange(v);
      }}
      className="bg-background text-foreground min-h-11 rounded-md border px-2 text-sm"
    >
      <option disabled value="">
        Dish type
      </option>
      <option value="veg">● Veg</option>
      <option value="nonVeg">▲ Non-veg</option>
    </select>
  );
}
