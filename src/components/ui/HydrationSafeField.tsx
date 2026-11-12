"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

function subscribeToHydration() {
  return () => {};
}

/** False while hydrating, then true. Server-only values must not change on the first client render. */
export function useHasHydrated(): boolean {
  return useSyncExternalStore(subscribeToHydration, () => true, () => false);
}

/**
 * A controlled field commits `value` on the client render after hydration.
 * Text typed into the server HTML is not in that state, so React clears it.
 * The field stays uncontrolled until the attached DOM node copies its text.
 */
function usePreservedValue<T extends HTMLInputElement | HTMLTextAreaElement>(
  value: string,
  onValue: (next: string) => void,
) {
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const latest = useRef({ value, onValue });
  const adopted = useRef(false);

  useEffect(() => {
    latest.current = { value, onValue };
  });

  const ref = useCallback((node: T | null) => {
    if (!node || adopted.current) return;
    adopted.current = true;
    const current = node.value ?? "";
    if (current !== latest.current.value) latest.current.onValue(current);
  }, []);

  // The server snapshot stays uncontrolled through hydration. The client
  // snapshot becomes controlled only on the render after hydration, so a
  // later update such as copying a draft does not report error 418.
  return { hydrated, ref };
}

type SafeTextareaProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "defaultValue" | "onChange"
> & {
  value: string;
  onValue: (next: string) => void;
};

export function HydrationSafeTextarea({ value, onValue, ...rest }: SafeTextareaProps) {
  const { hydrated, ref } = usePreservedValue<HTMLTextAreaElement>(value, onValue);
  if (!hydrated) {
    return (
      <textarea
        {...rest}
        ref={ref}
        defaultValue={value}
        onChange={(event) => onValue(event.target.value)}
      />
    );
  }
  return (
    <textarea
      {...rest}
      ref={ref}
      value={value}
      onChange={(event) => onValue(event.target.value)}
    />
  );
}

type SafeInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange"
> & {
  value: string;
  onValue: (next: string) => void;
};

export function HydrationSafeInput({ value, onValue, ...rest }: SafeInputProps) {
  const { hydrated, ref } = usePreservedValue<HTMLInputElement>(value, onValue);
  if (!hydrated) {
    return (
      <input
        {...rest}
        ref={ref}
        defaultValue={value}
        onChange={(event) => onValue(event.target.value)}
      />
    );
  }
  return (
    <input
      {...rest}
      ref={ref}
      value={value}
      onChange={(event) => onValue(event.target.value)}
    />
  );
}
