// A row of small buttons where one is selected, for example 7D / 30D / 90D / 365D.
// options: a list of { value, label }. value: the selected value. onChange: called with the new value.
export default function Chips({ options, value, onChange }) {
  return (
    <div className="chips">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === value ? "chip active" : "chip"}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
