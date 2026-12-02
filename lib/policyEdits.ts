import type { Policy } from "./types";

/** Keep newer drawer updates when an untouched editor field still has its opening value. */
export function mergePolicyEdit(current: Policy, original: Policy, submitted: Policy): Policy {
  return {
    ...submitted,
    note: submitted.note === original.note.trim() && current.note !== original.note
      ? current.note
      : submitted.note,
    followUp: submitted.expiryDate !== original.expiryDate
      ? "pending"
      : submitted.followUp === original.followUp ? current.followUp : submitted.followUp,
  };
}
