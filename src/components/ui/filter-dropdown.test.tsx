// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FilterDropdown } from "./filter-dropdown";

const options = [
  { value: "TODO", label: "To do" },
  { value: "COMPLETED", label: "Completed" },
];

describe("FilterDropdown", () => {
  it("opens a themed list and picks an option", () => {
    const onChange = vi.fn();
    render(
      <FilterDropdown label="Status" any="All" value="" onChange={onChange} options={options} />,
    );
    const button = screen.getByRole("button", { name: "Status: All" });
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole("option", { name: "All" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("option", { name: "Completed" }));
    expect(onChange).toHaveBeenCalledWith("COMPLETED");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("works from the keyboard and closes on Escape", () => {
    const onChange = vi.fn();
    render(
      <FilterDropdown
        label="Status"
        any="All"
        value="TODO"
        onChange={onChange}
        options={options}
      />,
    );
    const button = screen.getByRole("button", { name: "Status: To do" });
    fireEvent.keyDown(button, { key: "ArrowDown" });
    const list = screen.getByRole("listbox");
    fireEvent.keyDown(list, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.keyDown(button, { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("COMPLETED");
  });

  it("closes on a tap outside without changing anything", () => {
    const onChange = vi.fn();
    render(
      <FilterDropdown label="Status" any="All" value="" onChange={onChange} options={options} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Status: All" }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});
