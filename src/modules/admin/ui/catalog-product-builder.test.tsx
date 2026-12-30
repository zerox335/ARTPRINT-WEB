// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CatalogProductBuilder } from "./catalog-product-builder";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("./visual-area-calibrator", () => ({ VisualAreaCalibrator: () => null }));
afterEach(cleanup);

describe("quick catalog form", () => {
  it("prefills a pending phone reference opened directly from the storefront", () => {
    render(<CatalogProductBuilder categories={[{ id: "case", name: "Carcasas" }]} reference={{ slug: "iphone-11", brand: "Apple", series: "iPhone 11", model: "iPhone 11" }}/>);
    expect((screen.getByLabelText("Tipo de producto") as HTMLSelectElement).value).toBe("CASE");
    expect((screen.getByLabelText("Nombre del producto") as HTMLInputElement).value).toBe("Carcasa iPhone 11");
    expect((screen.getByLabelText("Marca") as HTMLInputElement).value).toBe("Apple");
    expect((screen.getByLabelText("Modelo o referencia") as HTMLInputElement).value).toBe("iPhone 11");
    expect((screen.getByLabelText("Categoría") as HTMLSelectElement).value).toBe("case");
  });
  it("starts with product type and asks only for applicable phone, clothing and drinkware fields", () => {
    render(<CatalogProductBuilder categories={[{ id: "case", name: "Carcasas" }, { id: "textile", name: "Textiles" }, { id: "mugs", name: "Mugs y termos" }]}/>);
    expect(screen.queryByLabelText("Nombre del producto")).toBeNull();
    const selector = screen.getByLabelText("Tipo de producto");
    fireEvent.change(selector, {target:{value:"CASE"}});
    expect(screen.getByLabelText("Marca")).toBeTruthy();
    expect(screen.getByLabelText("Modelo o referencia")).toBeTruthy();
    expect(screen.getByLabelText("Tipo de carcasa")).toBeTruthy();
    expect((screen.getByLabelText("Categoría") as HTMLSelectElement).value).toBe("case");
    expect(screen.queryByLabelText("Talla")).toBeNull();
    fireEvent.change(selector, {target:{value:"TEXTILE"}});
    expect(screen.queryByLabelText("Marca")).toBeNull();
    expect(screen.getByLabelText("Talla")).toBeTruthy();
    fireEvent.change(selector, {target:{value:"DRINKWARE"}});
    expect(screen.queryByLabelText("Modelo o referencia")).toBeNull();
    expect(screen.getByLabelText("Capacidad")).toBeTruthy();
    expect(screen.getByText("1. Foto de referencia")).toBeTruthy();
    expect(screen.getByText("2. Mockup personalizable")).toBeTruthy();
    expect(screen.queryByText("Agregar otra vista")).toBeNull();
  });
});
