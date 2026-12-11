import { formatDateTime, formatDuration } from "./utils";
import type { ExitResponse } from "./sessions";

const LINE_WIDTH = 48;

interface UsbEndpoint {
  direction: "in" | "out";
  type: string;
  endpointNumber: number;
}

interface UsbAlternate {
  endpoints: UsbEndpoint[];
}

interface UsbInterface {
  interfaceNumber: number;
  alternate: UsbAlternate;
}

interface UsbConfiguration {
  interfaces: UsbInterface[];
}

interface UsbTransferResult {
  status: string;
}

interface UsbDevice {
  configuration: UsbConfiguration | null;
  configurations: { configurationValue: number }[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  transferOut(endpointNumber: number, data: Uint8Array): Promise<UsbTransferResult>;
}

export interface WebUsb {
  getDevices(): Promise<UsbDevice[]>;
  requestDevice(options: { filters: never[] }): Promise<UsbDevice>;
}

function toAscii(value: string): string {
  return value.normalize("NFKD").replace(/[^\x20-\x7e]/g, "?");
}

function wrapLine(value: string, indent = ""): string[] {
  const text = toAscii(value);
  const width = Math.max(1, LINE_WIDTH - indent.length);
  const lines: string[] = [];

  for (let remaining = text; remaining.length > width; remaining = remaining.slice(width)) {
    lines.push(`${indent}${remaining.slice(0, width)}`);
  }
  lines.push(`${indent}${text}`);
  return lines;
}

function formatAmount(value: string | number): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    throw new Error("Receipt has an invalid payment amount.");
  }
  return `INR ${amount.toFixed(2)}`;
}

function receiptLines(exitData: ExitResponse): string[] {
  const { session } = exitData;
  if (!session.exit_time || !session.payment) {
    throw new Error("Receipt details are incomplete. Refresh the session and try again.");
  }

  const payment = session.payment;
  const paid = payment.payment_status === "paid";
  const lines = [
    "TRUCK PARKING",
    paid ? "PAYMENT RECEIPT" : "PARKING BILL",
    `Receipt: ${session.id.slice(0, 8).toUpperCase()}`,
    "-".repeat(LINE_WIDTH),
    ...wrapLine(`Truck: ${session.truck.truck_number}`),
    ...wrapLine(`Driver: ${session.truck.driver_name || "-"}`, "  "),
    ...wrapLine(`Mobile: ${session.truck.driver_mobile}`),
    ...wrapLine(`Entry: ${formatDateTime(session.entry_time)}`),
    ...wrapLine(`Exit: ${formatDateTime(session.exit_time)}`),
    ...wrapLine(`Duration: ${formatDuration(exitData.duration_hours)}`),
    "-".repeat(LINE_WIDTH),
    "PARKING CHARGES",
  ];

  for (const item of exitData.billing_breakdown) {
    const days = item.days ? ` (${item.days} day${item.days === 1 ? "" : "s"})` : "";
    lines.push(...wrapLine(`${item.rule_name}${days}: ${formatAmount(item.amount)}`, "  "));
  }

  lines.push(
    "-".repeat(LINE_WIDTH),
    ...wrapLine(`${paid ? "TOTAL PAID" : "AMOUNT DUE"}: ${formatAmount(payment.amount)}`),
    ...wrapLine(`Payment mode: ${payment.payment_mode?.toUpperCase() || "-"}`),
    `Status: ${payment.payment_status.toUpperCase()}`,
    "-".repeat(LINE_WIDTH),
    "Thank you"
  );
  return lines;
}

export function buildEscPosReceipt(exitData: ExitResponse): Uint8Array {
  const [title, subtitle, receiptNumber, ...details] = receiptLines(exitData);
  const ESC = "\x1b";
  const GS = "\x1d";
  const text = [
    `${ESC}@`,
    `${ESC}a\x01`,
    `${GS}!\x11${title}${GS}!\x00`,
    subtitle,
    receiptNumber,
    `${ESC}a\x00`,
    ...details,
    "",
    "",
    "",
    `${GS}V\x42\x00`,
  ].join("\n");
  return new TextEncoder().encode(text);
}

export async function printEscPosReceipt(usb: WebUsb, exitData: ExitResponse): Promise<void> {
  const savedDevices = await usb.getDevices();
  const device = savedDevices.length === 1
    ? savedDevices[0]
    : await usb.requestDevice({ filters: [] });

  await device.open();
  try {
    if (!device.configuration) {
      const configurationValue = device.configurations[0]?.configurationValue;
      if (configurationValue === undefined) {
        throw new Error("The USB printer has no available configuration.");
      }
      await device.selectConfiguration(configurationValue);
    }

    const outputInterface = device.configuration?.interfaces.find((iface) =>
      iface.alternate.endpoints.some((endpoint) => endpoint.direction === "out" && endpoint.type === "bulk")
    );
    if (!outputInterface) {
      throw new Error("No USB bulk output was found. Check the OTG cable and printer USB mode.");
    }

    const outputEndpoint = outputInterface.alternate.endpoints.find(
      (endpoint) => endpoint.direction === "out" && endpoint.type === "bulk"
    );
    if (!outputEndpoint) {
      throw new Error("The USB printer has no bulk output endpoint.");
    }

    await device.claimInterface(outputInterface.interfaceNumber);
    try {
      const data = buildEscPosReceipt(exitData);
      const chunkSize = 1024;
      for (let offset = 0; offset < data.length; offset += chunkSize) {
        const result = await device.transferOut(
          outputEndpoint.endpointNumber,
          data.subarray(offset, Math.min(offset + chunkSize, data.length))
        );
        if (result.status !== "ok") {
          throw new Error(`USB printer transfer failed: ${result.status}`);
        }
      }
    } finally {
      await device.releaseInterface(outputInterface.interfaceNumber);
    }
  } finally {
    await device.close();
  }
}
