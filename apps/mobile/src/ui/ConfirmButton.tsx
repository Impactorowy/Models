import { useEffect, useState } from "react";
import { Button } from "./components";

/**
 * Przycisk wymagający drugiego naciśnięcia (działa tak samo na telefonie i w przeglądarce,
 * w odróżnieniu od Alert). Po 4 s wraca do stanu początkowego.
 */
export function ConfirmButton({ label, confirmLabel, onConfirm }: { label: string; confirmLabel: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      label={armed ? confirmLabel : label}
      variant="danger"
      onPress={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    />
  );
}
