import type { Operator, Seller } from "../tariff/types";

export const operators: Operator[] = [
  { id: "tauron-dystrybucja", name: "TAURON Dystrybucja" },
  { id: "pge-dystrybucja", name: "PGE Dystrybucja" },
  { id: "enea-operator", name: "Enea Operator" },
  { id: "energa-operator", name: "Energa-Operator" },
  { id: "stoen-operator", name: "Stoen Operator" },
];

export const sellers: Seller[] = [
  { id: "tauron-sprzedaz", name: "TAURON Sprzedaż" },
  { id: "pge-obrot", name: "PGE Obrót" },
  { id: "enea", name: "Enea" },
  { id: "energa-obrot", name: "Energa Obrót" },
  { id: "eon-polska", name: "E.ON Polska" },
];

/** Sprzedawca, który zwykle działa jako sprzedawca z urzędu na obszarze operatora. */
export const defaultSellerByOperator: Record<string, string> = {
  "tauron-dystrybucja": "tauron-sprzedaz",
  "pge-dystrybucja": "pge-obrot",
  "enea-operator": "enea",
  "energa-operator": "energa-obrot",
  "stoen-operator": "eon-polska",
};
