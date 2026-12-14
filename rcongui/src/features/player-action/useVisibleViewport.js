import { useLayoutEffect, useState } from "react";

// On iOS the keyboard resizes only the visual viewport. Keep both the
// editable area and the confirmation controls inside that visible region.
export function useVisibleViewport(active) {
  const [bounds, setBounds] = useState({});
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () =>
      setBounds({
        top: viewport.offsetTop,
        height: viewport.height,
        bottom: "auto",
      });
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [active]);
  return active ? bounds : {};
}
