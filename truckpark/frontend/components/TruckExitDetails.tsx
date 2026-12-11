"use client";

import { useEffect, useState } from "react";
import { Banknote, Smartphone, Check, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { downloadBillPdf, exitPendingSession, exitSession, previewExit, sendBillLink, ExitResponse, SessionSearchItem } from "@/lib/sessions";
import { formatCurrency, formatDateTime, formatDuration, cn } from "@/lib/utils";
import { apiErrorMessage } from "@/lib/api";
import { printEscPosReceipt, WebUsb } from "@/lib/escpos";

const PAYMENT_MODES = [
  { value: "cash" as const, label: "Cash", icon: Banknote },
  { value: "upi" as const, label: "UPI", icon: Smartphone },
];

export function TruckExitDetails({
  sessionItem,
  onBack,
  onComplete,
}: {
  sessionItem: SessionSearchItem;
  onBack: () => void;
  onComplete: () => void;
}) {
  const [exitData, setExitData] = useState<ExitResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<"cash" | "upi" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [downloadingBill, setDownloadingBill] = useState(false);
  const [printingReceipt, setPrintingReceipt] = useState(false);
  const [printStatus, setPrintStatus] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await previewExit(sessionItem.id);
        if (!cancelled) setExitData(data);
      } catch (err) {
        if (!cancelled) setError(apiErrorMessage(err, "Could not calculate charges"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionItem.id]);

  async function handleMarkPaid() {
    if (!paymentMode) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await exitSession(sessionItem.id, paymentMode);
      setExitData(result);
      setDone(true);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not mark as paid"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendBillLink() {
    setSendingLink(true);
    setError(null);
    try {
      if (!done) {
        const result = await exitPendingSession(sessionItem.id);
        setExitData(result);
        setDone(true);
      }
      await sendBillLink(sessionItem.id);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not send bill link"));
    } finally {
      setSendingLink(false);
    }
  }

  async function handleExitPending() {
    setSubmitting(true);
    setError(null);
    try {
      const result = await exitPendingSession(sessionItem.id);
      setExitData(result);
      setDone(true);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not exit as pending"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadBill() {
    setDownloadingBill(true);
    setError(null);
    try {
      if (!done) {
        const result = await exitPendingSession(sessionItem.id);
        setExitData(result);
        setDone(true);
      }
      const blob = await downloadBillPdf(sessionItem.id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `truckpark_bill_${sessionItem.truck_number}_${sessionItem.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not download bill"));
    } finally {
      setDownloadingBill(false);
    }
  }

  async function handlePrintReceipt() {
    if (!exitData) return;
    const usb = (navigator as Navigator & { usb?: WebUsb }).usb;
    if (!usb) {
      if (/Android/i.test(navigator.userAgent)) {
        setError("USB printing is not available in this browser. Open Truck Parking in Chrome over HTTPS and connect the printer with a USB OTG adapter.");
        return;
      }
      window.print();
      return;
    }

    setPrintingReceipt(true);
    setError(null);
    setPrintStatus(null);
    try {
      await printEscPosReceipt(usb, exitData);
      setPrintStatus("Receipt data sent to the printer. Check the paper output.");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    } finally {
      setPrintingReceipt(false);
    }
  }

  if (done && exitData) {
    const payment = exitData.session.payment;
    const paymentStatus = payment?.payment_status ?? (paymentMode ? "paid" : "pending");
    const receiptAmount = payment?.amount ?? exitData.amount_due;

    return (
      <div className="mx-auto max-w-md">
        <div className="flex flex-col items-center rounded-lg bg-ok-light p-5 text-ok">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-ok text-white">
            <Check size={40} strokeWidth={3} />
          </div>
          <p className="mt-4 text-xl font-bold">Exit Complete</p>
          <p className="text-sm text-ok/80">{sessionItem.truck_number} has left the yard</p>
          {error && <p className="mt-3 rounded bg-warn-light px-3 py-2 text-sm text-warn">{error}</p>}
          {printStatus && <p className="mt-3 rounded bg-white px-3 py-2 text-sm text-ok">{printStatus}</p>}
          <div className="mt-4 flex w-full gap-2">
            <Button className="flex-1" loading={printingReceipt} onClick={handlePrintReceipt}>Print Receipt</Button>
            <Button className="flex-1" variant="secondary" onClick={onComplete}>Done</Button>
          </div>
        </div>

        <section className="truckpark-print-receipt mt-5 rounded-lg border border-yard-200 bg-white p-4 text-sm text-black">
          <header className="text-center">
            <p className="text-lg font-bold">TRUCK PARKING</p>
            <p className="font-semibold">{paymentStatus === "paid" ? "PAYMENT RECEIPT" : "PARKING BILL"}</p>
            <p>Session: {exitData.session.id.slice(0, 8).toUpperCase()}</p>
          </header>

          <hr className="my-2 border-dashed border-black" />

          <div className="space-y-1">
            <p><span className="font-semibold">Truck:</span> {exitData.session.truck.truck_number}</p>
            <p><span className="font-semibold">Driver:</span> {exitData.session.truck.driver_name || "—"}</p>
            <p><span className="font-semibold">Mobile:</span> {exitData.session.truck.driver_mobile}</p>
            <p><span className="font-semibold">Entry:</span> {formatDateTime(exitData.session.entry_time)}</p>
            <p><span className="font-semibold">Exit:</span> {formatDateTime(exitData.session.exit_time)}</p>
            <p><span className="font-semibold">Duration:</span> {formatDuration(exitData.duration_hours)}</p>
          </div>

          <hr className="my-2 border-dashed border-black" />

          <p className="font-semibold">PARKING CHARGES</p>
          <ul className="mt-1 space-y-1">
            {exitData.billing_breakdown.map((item, index) => (
              <li key={`${item.rule_name}-${index}`} className="flex justify-between gap-2">
                <span>{item.rule_name}{item.days ? ` (${item.days} day${item.days === 1 ? "" : "s"})` : ""}</span>
                <span>{formatCurrency(item.amount)}</span>
              </li>
            ))}
          </ul>

          <hr className="my-2 border-dashed border-black" />

          <div className="flex justify-between gap-2 text-base font-bold">
            <span>{paymentStatus === "paid" ? "TOTAL PAID" : "AMOUNT DUE"}</span>
            <span>{formatCurrency(receiptAmount)}</span>
          </div>
          <p className="mt-1"><span className="font-semibold">Payment mode:</span> {payment?.payment_mode?.toUpperCase() ?? paymentMode?.toUpperCase() ?? "—"}</p>
          <p><span className="font-semibold">Status:</span> {paymentStatus.toUpperCase()}</p>

          <hr className="my-2 border-dashed border-black" />

          <footer className="text-center">
            <p>Thank you</p>
            <p>Please keep this receipt for your records.</p>
          </footer>
        </section>

        <style jsx global>{`
          @page {
            size: 80mm auto;
            margin: 2mm;
          }

          @media print {
            body * {
              visibility: hidden !important;
            }

            .truckpark-print-receipt,
            .truckpark-print-receipt * {
              visibility: visible !important;
            }

            .truckpark-print-receipt {
              position: absolute;
              left: 0;
              top: 0;
              width: 72mm;
              margin: 0 !important;
              border: 0 !important;
              padding: 0 !important;
              font-family: "Courier New", monospace;
              font-size: 10pt;
              line-height: 1.35;
            }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div>
      <button onClick={onBack} className="mb-4 flex items-center gap-1 text-sm font-medium text-yard-700">
        <ArrowLeft size={16} /> Back to search
      </button>

      <div className="card p-4">
        <p className="plate text-2xl font-bold text-yard-900">{sessionItem.truck_number}</p>
        <p className="text-sm text-yard-500">{sessionItem.driver_mobile}</p>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-yard-500">Entry Time</p>
            <p className="font-medium text-yard-900">{formatDateTime(sessionItem.entry_time)}</p>
          </div>
          <div>
            <p className="text-yard-500">Duration</p>
            <p className="font-medium text-yard-900">
              {exitData ? formatDuration(exitData.duration_hours) : "Calculating…"}
            </p>
          </div>
        </div>

        {loading && <p className="mt-4 text-sm text-yard-500">Calculating parking charges…</p>}
        {error && <p className="mt-4 rounded bg-warn-light px-3 py-2 text-sm text-warn">{error}</p>}

        {exitData ? (
          <>
            <div className="mt-4 rounded bg-yard-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-yard-500">Amount Due</p>
              <p className="mt-1 text-3xl font-bold text-yard-900">{formatCurrency(exitData.amount_due)}</p>
              <p className="mt-2 text-xs text-yard-500">
                You can collect payment now or exit the truck as pending and send the bill later.
              </p>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-warn/10 px-3 py-2 text-sm font-semibold text-warn">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-warn" />
                Pending payment available
              </div>
              <ul className="mt-3 space-y-0.5 text-xs text-yard-500">
                {exitData.billing_breakdown.map((b, i) => (
                  <li key={i}>
                    {b.rule_name}: {formatCurrency(b.amount)}{b.days ? ` (${b.days} day${b.days > 1 ? "s" : ""})` : ""}
                  </li>
                ))}
              </ul>
            </div>

            <p className="mb-2 mt-4 text-sm font-medium text-yard-700">Payment Mode</p>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_MODES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  onClick={() => setPaymentMode(value)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-lg border-2 py-3 text-sm font-medium transition",
                    paymentMode === value
                      ? "border-signal bg-signal/10 text-signal-dark"
                      : "border-yard-100 text-yard-700"
                  )}
                >
                  <Icon size={20} />
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-5 grid gap-3">
              <Button
                size="lg"
                className="w-full"
                disabled={!paymentMode}
                loading={submitting}
                onClick={handleMarkPaid}
              >
                Collect Payment &amp; Exit
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={handleExitPending}
                loading={submitting}
              >
                Exit as Pending
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={handleSendBillLink}
                loading={sendingLink}
              >
                Send Bill Link via WhatsApp
              </Button>
              <Button
                variant="ghost"
                size="lg"
                className="w-full"
                onClick={handleDownloadBill}
                loading={downloadingBill}
              >
                Download Bill PDF
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="mt-4 rounded bg-warn/10 p-3 text-sm text-warn-900">
              <p className="font-semibold">Charge calculation unavailable</p>
              <p className="mt-1 text-yard-500">The system could not calculate parking charges right now, but you can still exit the truck as pending and collect payment later.</p>
            </div>
            <div className="mt-5 grid gap-3">
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={handleExitPending}
                loading={submitting}
              >
                Exit as Pending
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={handleSendBillLink}
                loading={sendingLink}
              >
                Exit &amp; Send Bill Link
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
