import { useState } from "react";
import { useTranslation } from "react-i18next";
import { UserPlus, X } from "lucide-react";
import { useAuthStore } from "@/store/authStore.ts";
import { requestAccessFor } from "@/features/auth/requestSignIn.ts";

/** "Not now" lasts for the browser session: the next visit asks again. */
export const INVITE_DISMISSED_KEY = "dofus-forge:forge-account-invite";

function dismissedBefore(): boolean {
  try {
    return sessionStorage.getItem(INVITE_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Under a finished forge, for visitors without an account: load the result
 * into the planner and open "Create account", so it can be saved and shared.
 * Never blocks the Forge itself. */
export function ForgeAccountInvite({ onKeep }: { onKeep: () => void }) {
  const { t } = useTranslation();
  const session = useAuthStore((s) => s.session);
  const loading = useAuthStore((s) => s.loading);
  const [dismissed, setDismissed] = useState(dismissedBefore);
  if (loading || session || dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(INVITE_DISMISSED_KEY, "1");
    } catch {
      // Private mode: it only stays hidden until the Forge closes.
    }
  }

  return (
    <aside className="fg-invite" aria-label={t("fg_invite_title")}>
      <UserPlus size={20} aria-hidden="true" />
      <div>
        <strong>{t("fg_invite_title")}</strong>
        <p>{t("fg_invite_text")}</p>
      </div>
      <div className="fg-invite-actions">
        <button
          type="button"
          className="site-primary"
          onClick={() => {
            onKeep();
            requestAnimationFrame(() => requestAccessFor("save", "signup"));
          }}
        >
          {t("fg_invite_cta")}
        </button>
        <button type="button" className="fg-invite-close" onClick={dismiss} aria-label={t("fg_invite_later")} title={t("fg_invite_later")}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
