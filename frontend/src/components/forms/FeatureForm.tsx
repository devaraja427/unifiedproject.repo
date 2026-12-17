export interface FeatureValues {
  credit_score: number;
  geography: string;
  gender: string;
  age: number;
  tenure: number;
  balance: number;
  num_products: number;
  has_credit_card: boolean;
  is_active_member: boolean;
  estimated_salary: number;
}

export const defaultFeatures: FeatureValues = {
  credit_score: 640,
  geography: "France",
  gender: "Female",
  age: 38,
  tenure: 4,
  balance: 82000,
  num_products: 2,
  has_credit_card: true,
  is_active_member: true,
  estimated_salary: 68000,
};

export function FeatureForm({
  value,
  onChange,
  disabled,
}: {
  value: FeatureValues;
  onChange: (next: FeatureValues) => void;
  disabled?: boolean;
}) {
  const set = <K extends keyof FeatureValues>(key: K, next: FeatureValues[K]) =>
    onChange({ ...value, [key]: next });

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="credit_score">Credit score</label>
        <input id="credit_score" type="number" min={300} max={900} className="input" value={value.credit_score} onChange={(event) => set("credit_score", Number(event.target.value))} disabled={disabled} />
        <p className="mt-1 text-[10px] text-slate-600">300–900, higher is better</p>
      </div>
      <div>
        <label className="label" htmlFor="age">Age</label>
        <input id="age" type="number" min={18} max={100} className="input" value={value.age} onChange={(event) => set("age", Number(event.target.value))} disabled={disabled} />
        <p className="mt-1 text-[10px] text-slate-600">18–100</p>
      </div>
      <div>
        <label className="label" htmlFor="geography">Geography</label>
        <select id="geography" className="input" value={value.geography} onChange={(event) => set("geography", event.target.value)} disabled={disabled}>
          <option>France</option>
          <option>Germany</option>
          <option>Spain</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="gender">Gender</label>
        <select id="gender" className="input" value={value.gender} onChange={(event) => set("gender", event.target.value)} disabled={disabled}>
          <option>Female</option>
          <option>Male</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="tenure">Tenure (years)</label>
        <input id="tenure" type="number" min={0} max={10} className="input" value={value.tenure} onChange={(event) => set("tenure", Number(event.target.value))} disabled={disabled} />
      </div>
      <div>
        <label className="label" htmlFor="balance">Account balance (EUR)</label>
        <input id="balance" type="number" min={0} step={1000} className="input" value={value.balance} onChange={(event) => set("balance", Number(event.target.value))} disabled={disabled} />
      </div>
      <div>
        <label className="label" htmlFor="num_products">Number of products</label>
        <select id="num_products" className="input" value={value.num_products} onChange={(event) => set("num_products", Number(event.target.value))} disabled={disabled}>
          {[1, 2, 3, 4].map((count) => (
            <option key={count} value={count}>{count}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="estimated_salary">Estimated salary (EUR)</label>
        <input id="estimated_salary" type="number" min={0} step={1000} className="input" value={value.estimated_salary} onChange={(event) => set("estimated_salary", Number(event.target.value))} disabled={disabled} />
      </div>
      <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-navy-950/70 px-3 py-2.5 text-xs text-slate-300">
        <input type="checkbox" checked={value.has_credit_card} onChange={(event) => set("has_credit_card", event.target.checked)} disabled={disabled} className="h-3.5 w-3.5 accent-aqua-400" />
        Holds a credit card
      </label>
      <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-navy-950/70 px-3 py-2.5 text-xs text-slate-300">
        <input type="checkbox" checked={value.is_active_member} onChange={(event) => set("is_active_member", event.target.checked)} disabled={disabled} className="h-3.5 w-3.5 accent-aqua-400" />
        Active membership
      </label>
    </div>
  );
}
