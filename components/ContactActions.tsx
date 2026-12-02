"use client";

import { Mail, MessageCircle, Phone } from "lucide-react";
import type { Policy } from "@/lib/types";
import { whatsappLink } from "@/lib/analysis";
import { cleanPhone } from "@/lib/normalize";

type Props = {
  policy: Policy;
  template: string;
  agent: string;
  variant?: "icons" | "buttons";
  emailSubject?: boolean;
};

/** Contact URLs are calculated once, with the existing normalization/template rules. */
export default function ContactActions({ policy, template, agent, variant = "icons", emailSubject = true }: Props) {
  const phone = cleanPhone(policy.phone).key;
  const whatsapp = whatsappLink(policy, template, agent);
  const email = policy.email ? `mailto:${policy.email}${emailSubject ? `?subject=${encodeURIComponent(`Policy ${policy.policyNumber} renewal`)}` : ""}` : "";
  const actions = [
    { label: "Call", icon: Phone, href: phone ? `tel:${phone}` : "", unavailable: "No phone number" },
    { label: "WhatsApp", icon: MessageCircle, href: whatsapp, unavailable: "No valid mobile number" },
    { label: "Email", icon: Mail, href: email, unavailable: "No email address" },
  ];
  return <>{actions.map(({ label, icon: Icon, href, unavailable }) => {
    if (!href && variant === "buttons") return null;
    const className = variant === "buttons" ? "btn secondary" : "action-btn";
    return href ? (
      <a key={label} className={className} href={href} target={label === "WhatsApp" ? "_blank" : undefined} rel={label === "WhatsApp" ? "noreferrer" : undefined} title={`${label} ${policy.customerName}`} aria-label={`${label} ${policy.customerName}`}>
        <Icon size={15} aria-hidden="true" />{variant === "buttons" && label}
      </a>
    ) : <span key={label} className={`${className} off`} title={unavailable} aria-label={unavailable}><Icon size={15} aria-hidden="true" /></span>;
  })}</>;
}
