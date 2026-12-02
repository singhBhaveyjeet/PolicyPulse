"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export default function MarketingNav() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); button.current?.focus(); }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <header className="marketing-nav">
      <Link href="/" className="marketing-brand" aria-label="PolicyPulse home"><img src="/policypulse-logo.png" alt="PolicyPulse" /></Link>
      <nav id="marketing-links" aria-label="Main navigation" className={`marketing-links ${open ? "open" : ""}`}>
        <a href="#platform" onClick={() => setOpen(false)}>Platform</a>
        <a href="#how-it-works" onClick={() => setOpen(false)}>How it works</a>
        <a href="#security" onClick={() => setOpen(false)}>Your data</a>
      </nav>
      <div className="marketing-nav-actions"><Link href="/login" className="marketing-login">Log in</Link><Link href="/signup" className="marketing-nav-cta">Get started</Link><button ref={button} type="button" className="marketing-menu" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="marketing-links" onClick={() => setOpen(!open)}>{open ? <X size={21} /> : <Menu size={21} />}</button></div>
    </header>
  );
}
