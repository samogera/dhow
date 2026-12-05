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
  const [file, setFile] = useState("");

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
      setFile(f.name);
      setHas(true);
    };
    img.src = URL.createObjectURL(f);
  };

  return (
    <div>
      <div className="flex justify-end">
        <div className="inline-flex overflow-hidden rounded-xl border border-line text-sm" role="tablist" aria-label="How to sign">
          {(["draw", "upload"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setHas(false); setFile(""); onChange(""); }}
              className={cn("px-4 py-2 capitalize transition", mode === m ? "bg-navy-900 font-medium text-white" : "bg-white text-muted hover:text-ink")}>{m}</button>
          ))}
        </div>
      </div>
      {mode === "draw" ? (
        <div className="relative mt-3">
          <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
            className={cn("h-40 w-full touch-none rounded-2xl border-2 border-dashed bg-white", has ? "border-green/60" : "border-line")} aria-label="Draw your signature here" />
          {!has ? <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-faint">Sign here with your finger or mouse</p> : null}
          {has ? <button type="button" onClick={clear} className="absolute top-2.5 right-3 rounded-lg border border-line bg-white px-2.5 py-1 text-xs text-muted hover:text-ink">Clear</button> : null}
        </div>
      ) : has ? (
        <div className="mt-3 flex items-center gap-4 rounded-2xl border-2 border-dashed border-green/60 bg-mint-100/30 p-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-mint-100 text-lg text-green" aria-hidden>✓</span>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file || "Signature"}</p><p className="text-xs text-muted">Uploaded</p></div>
          <button type="button" onClick={() => { setHas(false); setFile(""); onChange(""); }} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm">Remove</button>
        </div>
      ) : (
        <label className="mt-3 flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-line bg-white px-4 py-8 text-center text-sm hover:border-navy-900/30">
          <span className="font-medium">Upload a picture of your signature</span>
          <span className="text-xs text-muted">PNG or JPG</span>
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
      )}
    </div>
  );
}

export function AgreementSign({ token, id, email, pdf }: { token: string; id: string; email: string | null; pdf: string }) {
  const router = useRouter();
  const [codeState, askCode, asking] = useActionState<SignState, FormData>(sendSignCode, undefined);
  const [state, sign, signing] = useActionState<SignState, FormData>(signAgreement, undefined);
  const [signature, setSignature] = useState("");
  useEffect(() => { if (state?.signed) router.refresh(); }, [state, router]);

  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const check = (name: string, title: string, sub: string) => (
    <label className="flex cursor-pointer items-start gap-3.5 rounded-2xl border border-line bg-white p-4 transition has-[:checked]:border-navy-900/40 sm:p-5">
      <input type="checkbox" name={name} required className="mt-0.5 size-5 shrink-0 accent-[#00395f]" />
      <span><span className="block font-medium">{title}</span><span className="mt-1 block text-sm text-muted">{sub}</span></span>
    </label>
  );

  return (
    <form action={sign} className="mt-8 space-y-6">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="signature" value={signature} />
      <div>
        <h3 className="text-lg font-semibold text-navy-900">Signature</h3>
        <div className="mt-3 rounded-2xl bg-sunken/70 p-4 sm:p-5">
          <p className="text-sm text-muted">Your details as the person signing. The date, {today}, is added automatically.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label><span className="label">Full name</span><input name="name" required autoComplete="name" className="field mt-1.5" /></label>
            <label><span className="label">Job title</span><input name="title" placeholder="e.g. Director" className="field mt-1.5" /></label>
          </div>
        </div>
      </div>
      <SignaturePad onChange={setSignature} />
      <div className="space-y-3">
        {check("agree", "I have read and agree to this agreement", "By signing, you confirm you have the authority to bind your organisation to it.")}
        {check("confirm", "The details I have given are true", "Names, documents and information shared with Dhow Partners for this work are accurate.")}
      </div>
      <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <p className="font-medium">Confirm it&apos;s you</p>
        <p className="mt-1 text-sm text-muted">We email a 6-digit code{email ? " to the address we have for you" : ""}. It works for 15 minutes.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" aria-label="Code from your email" className="field tracking-[0.3em]" />
          <button type="submit" formAction={askCode} formNoValidate disabled={asking} className="rounded-xl border border-line bg-white px-5 py-3 text-sm font-medium hover:bg-sunken disabled:opacity-60">
            {asking ? "Sending…" : codeState?.codeSent ? "Send a new code" : "Email me a code"}
          </button>
        </div>
        {codeState?.codeSent ? <p className="mt-2 text-sm text-green">Code sent to {codeState.codeSent}.</p> : null}
        {codeState?.error ? <p role="alert" className="mt-2 text-sm text-bad">{codeState.error}</p> : null}
      </div>
      {state?.error ? <p role="alert" className="rounded-2xl bg-bad/10 px-4 py-3 text-sm text-bad">{state.error}</p> : null}
      <div className="flex flex-col-reverse items-stretch gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <a href={pdf} className="text-center text-sm font-medium text-navy-700 underline underline-offset-4">Download the agreement (PDF)</a>
        <button disabled={signing} className="rounded-xl bg-navy-900 px-8 py-3.5 text-sm font-semibold text-white disabled:opacity-60">{signing ? "Signing…" : "Sign the agreement"}</button>
      </div>
    </form>
  );
}
