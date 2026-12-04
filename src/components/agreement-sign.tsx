"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sendSignCode, signAgreement, type SignState } from "@/actions/agreement-sign";
import { cn } from "@/lib/format";

/** Draw with a finger or mouse, or upload a picture of a signature. Produces a PNG/JPEG data URL. */
function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const [mode, setMode] = useState<"draw" | "upload">("draw");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [has, setHas] = useState(false);

  useEffect(() => {
    const c = canvas.current;
    if (!c || mode !== "draw") return;
    const r = c.getBoundingClientRect();
    c.width = r.width * 2; c.height = r.height * 2;
    const ctx = c.getContext("2d")!;
    ctx.scale(2, 2); ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0d1c29";
  }, [mode]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const ctx = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const ctx = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); };
  const up = () => { if (!drawing.current) return; drawing.current = false; setHas(true); onChange(canvas.current!.toDataURL("image/png")); };
  const clear = () => { const c = canvas.current; if (!c) return; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setHas(false); onChange(""); };

  const upload = (f: File | undefined) => {
    if (!f || !/^image\/(png|jpeg)$/.test(f.type)) return;
    const img = new Image();
    img.onload = () => {
      // Shrink to a sensible size so the signature stays small.
      const scale = Math.min(1, 600 / img.width, 200 / img.height);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      onChange(c.toDataURL("image/png"));
      setHas(true);
    };
    img.src = URL.createObjectURL(f);
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="label">Signature</span>
        <div className="inline-flex rounded-full bg-sunken p-0.5 text-xs">
          {(["draw", "upload"] as const).map((m) => (
            <button key={m} type="button" onClick={() => { setMode(m); setHas(false); onChange(""); }} className={cn("rounded-full px-3 py-1 capitalize", mode === m ? "bg-white font-medium shadow-sm" : "text-muted")}>{m}</button>
          ))}
        </div>
      </div>
      {mode === "draw" ? (
        <div className="relative mt-2">
          <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
            className="h-36 w-full touch-none rounded-2xl border border-dashed border-line bg-white" aria-label="Draw your signature here" />
          {!has ? <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-faint">Sign here with your finger or mouse</p> : null}
          {has ? <button type="button" onClick={clear} className="absolute top-2 right-3 text-xs text-muted underline">Clear</button> : null}
        </div>
      ) : (
        <input type="file" accept="image/png,image/jpeg" onChange={(e) => upload(e.target.files?.[0])}
          className="mt-2 block w-full rounded-2xl border border-dashed border-line bg-white p-4 text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-navy-900 file:px-4 file:py-2 file:text-xs file:font-medium file:text-white" />
      )}
    </div>
  );
}

export function AgreementSign({ token, id, email }: { token: string; id: string; email: string | null }) {
  const router = useRouter();
  const [codeState, askCode, asking] = useActionState<SignState, FormData>(sendSignCode, undefined);
  const [state, sign, signing] = useActionState<SignState, FormData>(signAgreement, undefined);
  const [signature, setSignature] = useState("");
  useEffect(() => { if (state?.signed) router.refresh(); }, [state, router]);

  return (
    <div className="mt-6 rounded-3xl border border-line bg-white p-5 sm:p-7">
      <h3 className="text-lg font-semibold text-navy-900">Sign the agreement</h3>
      <p className="mt-1 text-sm text-muted">Type your name, sign, and confirm with a code we email{email ? " to you" : ""}. The date is added automatically.</p>
      <form action={sign} className="mt-5 space-y-4">
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="signature" value={signature} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className="label">Full name</span><input name="name" required autoComplete="name" className="field mt-1.5" /></label>
          <label><span className="label">Title <span className="font-normal">(optional)</span></span><input name="title" placeholder="e.g. Director" className="field mt-1.5" /></label>
        </div>
        <SignaturePad onChange={setSignature} />
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="agree" className="mt-0.5 size-4 accent-[#00395f]" />
          <span>I have read the agreement above, I agree to it, and I am authorised to sign it. Date: {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.</span>
        </label>
        <div className="grid gap-3 rounded-2xl bg-sunken/70 p-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label><span className="label">Code from your email</span><input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6 digits" className="field mt-1.5 tracking-[0.3em]" /></label>
          <button type="submit" formAction={askCode} formNoValidate disabled={asking} className="rounded-full border border-line bg-white px-5 py-3 text-sm font-medium disabled:opacity-60">
            {asking ? "Sending…" : codeState?.codeSent ? "Send a new code" : "Email me a code"}
          </button>
        </div>
        {codeState?.codeSent ? <p className="text-sm text-green">Code sent to {codeState.codeSent}. It works for 15 minutes.</p> : null}
        {codeState?.error ? <p role="alert" className="text-sm text-bad">{codeState.error}</p> : null}
        {state?.error ? <p role="alert" className="rounded-2xl bg-bad/10 px-4 py-3 text-sm text-bad">{state.error}</p> : null}
        <button disabled={signing} className="w-full rounded-full bg-navy-900 px-6 py-3.5 text-sm font-semibold text-white disabled:opacity-60">{signing ? "Signing…" : "Sign the agreement"}</button>
      </form>
    </div>
  );
}
