import { render, screen } from "@testing-library/react";
import { Users } from "lucide-react";
import { describe, expect, it } from "vitest";
import { KpiCard } from "./KpiCard";

describe("KpiCard", () => {
  it("renders label, value and hint", () => {
    render(<KpiCard label="Total customers" value="12,000" hint="Scored portfolio" icon={Users} />);
    expect(screen.getByText("Total customers")).toBeInTheDocument();
    expect(screen.getByText("12,000")).toBeInTheDocument();
    expect(screen.getByText("Scored portfolio")).toBeInTheDocument();
  });

  it("renders a loading skeleton instead of values", () => {
    render(<KpiCard label="Total customers" value="12,000" icon={Users} loading />);
    expect(screen.queryByText("12,000")).not.toBeInTheDocument();
  });
});
