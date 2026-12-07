"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Truck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(mobile, password);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-yard-900 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-white">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-signal text-yard-950">
            <Truck size={28} strokeWidth={2.5} />
          </div>
          <h1 className="text-xl font-bold tracking-tight">TruckPark</h1>
          <p className="text-sm text-yard-100/60">Truck Parking Management System</p>
        </div>

        <form onSubmit={handleSubmit} className="card space-y-4 p-6">
          <Field label="Mobile Number" required>
            <Input
              type="tel"
              inputMode="numeric"
              autoFocus
              placeholder="10-digit mobile number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              required
            />
          </Field>
          <Field label="Password" required>
            <Input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>

          {error && (
            <p className="rounded bg-warn-light px-3 py-2 text-sm text-warn">{error}</p>
          )}

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Log In
          </Button>
        </form>

        <p className="mt-3 text-center text-sm text-yard-100/60">
          Need access for your parking yard?{" "}
          <Link href="/subscribe" className="font-semibold text-signal hover:text-signal-dark">
            Request a subscription
          </Link>
        </p>
      </div>
    </div>
  );
}
