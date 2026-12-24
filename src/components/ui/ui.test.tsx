// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Banner, Button, Input, StatusChip } from "./index";

describe("Button", () => {
  it("renders a type=button by default and handles clicks", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("type", "button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is disabled and busy while loading", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Saving
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Saving" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Input", () => {
  it("links label, hint and error for assistive technology", () => {
    render(<Input label="Email" hint="We'll send the invitation here." error="Invalid email" />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("We'll send the invitation here. Invalid email");
  });
});

describe("Banner and StatusChip", () => {
  it("announces errors assertively and info politely", () => {
    render(
      <>
        <Banner tone="error" title="Couldn't save" />
        <Banner tone="info" title="Queued" />
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't save");
    expect(screen.getByRole("status")).toHaveTextContent("Queued");
  });

  it("conveys status with text, not just colour", () => {
    render(<StatusChip status="inProgress" />);
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });
});
