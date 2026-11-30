"use client";

import { ThemeProvider as NextThemes } from "next-themes";
import type { ComponentProps } from "react";

/** Wraps the app so the theme can follow the system setting or a fixed choice. */
export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemes>) {
  return <NextThemes {...props}>{children}</NextThemes>;
}
