import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RiskBadge, SeverityBadge } from "./Badge";

describe("RiskBadge", () => {
  it("shows the high risk label and score", () => {
    render(<RiskBadge level="high" score={88} />);
    expect(screen.getByTestId("risk-badge")).toHaveTextContent("High risk");
    expect(screen.getByTestId("risk-badge")).toHaveTextContent("88");
  });

  it("shows unscored when no level is available", () => {
    render(<RiskBadge level={null} />);
    expect(screen.getByText("Unscored")).toBeInTheDocument();
  });
});

describe("SeverityBadge", () => {
  it("renders a readable severity label", () => {
    render(<SeverityBadge severity="critical" />);
    expect(screen.getByText("Critical")).toBeInTheDocument();
  });
});
