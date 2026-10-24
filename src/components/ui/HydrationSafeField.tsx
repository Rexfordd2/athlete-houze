"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

/**
 * A controlled field commits `value` on the client render after hydration.
 * Text typed into the server HTML is not in that state, so React clears it.
 * The field stays uncontrolled until that DOM text is copied into state.
 */
function usePreservedValue<T extends HTMLInputElement | HTMLTextAreaElement>(
  value: string,
  onValue: (next: string) => void,
) {
  const [hydrated, setHydrated] = useState(false);
  const ref = useRef<T>(null);
  const valueRef = useRef(value);
  const onValueRef = useRef(onValue);
  valueRef.current = value;
  onValueRef.current = onValue;

  useLayoutEffect(() => {
    const current = ref.current?.value ?? "";
    if (current !== valueRef.current) onValueRef.current(current);
    setHydrated(true);
  }, []);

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
  const field = usePreservedValue<HTMLTextAreaElement>(value, onValue);
  if (!field.hydrated) {
    return (
      <textarea
        {...rest}
        ref={field.ref}
        defaultValue={value}
        onChange={(event) => onValue(event.target.value)}
      />
    );
  }
  return (
    <textarea
      {...rest}
      ref={field.ref}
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
  const field = usePreservedValue<HTMLInputElement>(value, onValue);
  if (!field.hydrated) {
    return (
      <input
        {...rest}
        ref={field.ref}
        defaultValue={value}
        onChange={(event) => onValue(event.target.value)}
      />
    );
  }
  return (
    <input
      {...rest}
      ref={field.ref}
      value={value}
      onChange={(event) => onValue(event.target.value)}
    />
  );
}
