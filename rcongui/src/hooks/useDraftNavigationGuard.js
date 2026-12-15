import { useEffect } from "react";
import { useBlocker } from "react-router-dom";
import { useTranslation } from "react-i18next";

// Same-page POSTs and filter changes must still reach the router.
export default function useDraftNavigationGuard(dirty) {
  const { t } = useTranslation();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      Boolean(dirty) && currentLocation.pathname !== nextLocation.pathname
  );
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(t("mobileLive.discardDraft"))) blocker.proceed();
    else blocker.reset();
  }, [blocker, t]);
}
